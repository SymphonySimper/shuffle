import type { Doc, Id } from '../_generated/dataModel';
import { internal } from '../_generated/api';
import type { MutationCtx } from '../_generated/server';
import { gameKey } from '../../lib/rules/deck';
import {
	rulesFor,
	type AnyEvent,
	type AnyState,
	type Outcome,
	type RoomSettings
} from '../../lib/rules/games';
import { results } from '../../lib/rules/holdem/engine';
import { DEALER_NAME, IDLE_END_MS } from '../../lib/rules/holdem/settings';
import type { HoldemState } from '../../lib/rules/holdem/types';
import { fail, membersOf } from './util';

/** The rules of the game a state belongs to (every state carries its settings). */
export const rulesOf = (state: AnyState) => rulesFor(state.settings as RoomSettings);

const KEEP_COMMITS = 3;

export async function loadGame(ctx: MutationCtx, room: Doc<'rooms'>) {
	if (!room.currentGameId) return fail('GAME_NOT_RUNNING');
	const game = (await ctx.db.get(room.currentGameId)) ?? fail('GAME_NOT_RUNNING');
	return { game, state: game.state as AnyState };
}

async function seedOf(ctx: MutationCtx, roomId: Id<'rooms'>): Promise<string> {
	const secret = await ctx.db
		.query('roomSecrets')
		.withIndex('by_room', (q) => q.eq('roomId', roomId))
		.unique();
	return secret?.seed ?? fail('SEED_NOT_READY');
}

export function must(r: Outcome): { value: AnyState; events: AnyEvent[] } {
	if (!r.ok) return fail(r.code);
	return r;
}

export async function writeGame(
	ctx: MutationCtx,
	room: Doc<'rooms'>,
	game: Doc<'games'>,
	state: AnyState,
	events: AnyEvent[],
	now: number,
	gameAction = true
) {
	const rules = rulesOf(state);
	state = rules.settle(state, now);
	const commitNo = game.commitNo + 1;
	await ctx.db.patch(game._id, {
		state,
		commitNo,
		lastActionAt: gameAction ? now : game.lastActionAt
	});

	const publicEvents = events.filter((e) => !e.only);
	const tv = await ctx.db
		.query('tableViews')
		.withIndex('by_room', (q) => q.eq('roomId', room._id))
		.unique();
	const prevCommits = tv && tv.gameId === game._id ? tv.commits : [];
	const commits = [...prevCommits, { no: commitNo, at: now, events: publicEvents }].slice(
		-KEEP_COMMITS
	);
	const view = rules.publicView(state);
	if (tv) await ctx.db.patch(tv._id, { gameId: game._id, view, commits });
	else await ctx.db.insert('tableViews', { roomId: room._id, gameId: game._id, view, commits });

	for (const p of state.players) {
		const userId = p.userId as Id<'users'>;
		const sv = rules.seatView(state, p.userId);
		const mine = events.filter((e) => e.only === p.userId);
		const existing = await ctx.db
			.query('seatViews')
			.withIndex('by_room_user', (q) => q.eq('roomId', room._id).eq('userId', userId))
			.unique();
		const sameGame = existing?.gameId === game._id;
		const prev = sameGame ? existing!.commits : [];
		const nextCommits =
			mine.length > 0
				? [...prev, { no: commitNo, at: now, events: mine }].slice(-KEEP_COMMITS)
				: prev;
		if (!existing) {
			await ctx.db.insert('seatViews', {
				roomId: room._id,
				gameId: game._id,
				userId,
				view: sv,
				commits: nextCommits
			});
		} else if (
			!sameGame ||
			mine.length > 0 ||
			JSON.stringify(existing.view) !== JSON.stringify(sv)
		) {
			await ctx.db.patch(existing._id, { gameId: game._id, view: sv, commits: nextCommits });
		}
	}

	const delay = rules.nextDelay(state);
	if (delay !== null && rules.handOver(events) && rules.between(state))
		await ctx.scheduler.runAfter(delay, internal.games.nextHand, {
			gameId: game._id,
			handNo: rules.handNo(state)
		});
	// the deal clock started, or everyone is ready: deal when it is due
	const due = rules.dealDue(state);
	if (due !== null && due !== rules.dealDue(game.state as AnyState))
		await ctx.scheduler.runAfter(Math.max(700, due - now), internal.games.nextHand, {
			gameId: game._id,
			handNo: rules.handNo(state)
		});
	await ctx.db.patch(room._id, { lastActivityAt: now });
}

export async function startGame(ctx: MutationCtx, room: Doc<'rooms'>, now: number) {
	const members = (await membersOf(ctx, room._id)).filter((m) => m.seat !== null);
	const gameNo = room.gameCount + 1;
	const seed = await seedOf(ctx, room._id);
	const rules = rulesFor(room.settings as RoomSettings);
	const state0 = rules.create(
		room.settings as RoomSettings,
		gameNo,
		members.map((m) => ({ userId: m.userId, name: m.name, seat: m.seat! })),
		gameKey(seed, gameNo)
	);
	const gameId = await ctx.db.insert('games', {
		roomId: room._id,
		gameNo,
		state: state0,
		status: 'playing',
		commitNo: 0,
		lastActionAt: now,
		idleCheckAt: now + IDLE_END_MS,
		endedAt: null
	});
	await ctx.db.patch(room._id, {
		status: 'playing',
		currentGameId: gameId,
		gameCount: gameNo,
		lastActivityAt: now
	});
	for (const m of members) await ctx.db.patch(m._id, { ready: false });
	await ctx.scheduler.runAt(now + IDLE_END_MS, internal.games.idleCheck, { gameId });
	const game = (await ctx.db.get(gameId))!;
	const fresh = (await ctx.db.get(room._id))!;
	const { value, events } = must(rules.start(state0, seed, now));
	await writeGame(ctx, fresh, game, value, events, now);
	return gameId;
}

export async function tryNextHand(ctx: MutationCtx, gameId: Id<'games'>, now: number) {
	const game = await ctx.db.get(gameId);
	if (!game || game.status !== 'playing') return;
	const state = game.state as AnyState;
	const rules = rulesOf(state);
	if (!rules.between(state)) return;
	const due = rules.dealDue(state);
	if (due === null || due > now) return;
	const room = (await ctx.db.get(game.roomId))!;
	if (room.vote?.status === 'open' && room.vote.type === 'end') return;
	const before = rules.beforeNext(state, now);
	if (before.wait !== null) {
		if (before.value === state) return;
		await writeGame(ctx, room, game, before.value, before.events, now);
		await ctx.scheduler.runAfter(before.wait, internal.games.nextHand, {
			gameId,
			handNo: rules.handNo(state)
		});
		return;
	}
	let value = before.value;
	let events = before.events;
	if (rules.canStart(value)) {
		const seed = await seedOf(ctx, room._id);
		const r = rules.start(value, seed, now);
		if (r.ok) [value, events] = [r.value, [...events, ...r.events]];
	}
	if (value !== state) await writeGame(ctx, room, game, value, events, now);
}

/**
 * After a change between hands: deal soon if it settled the wait (everyone skipped,
 * or the last broke player answered Telly's offer).
 */
export async function dealIfSettled(
	ctx: MutationCtx,
	gameId: Id<'games'>,
	prev: AnyState,
	next: AnyState,
	skipping: boolean
) {
	const rules = rulesOf(next);
	if (!rules.between(next)) return;
	const answered = rules.pendingOffer(prev).length > 0 && rules.pendingOffer(next).length === 0;
	if (answered || (skipping && rules.everyoneSkipped(next)))
		await ctx.scheduler.runAfter(700, internal.games.nextHand, {
			gameId,
			handNo: rules.handNo(next)
		});
}

export async function finishGame(ctx: MutationCtx, room: Doc<'rooms'>, now: number) {
	const { game, state } = await loadGame(ctx, room);
	if (game.status !== 'playing') return;
	const rules = rulesOf(state);
	const { value, events } = must(rules.endGame(state, now));
	await writeGame(ctx, room, game, value, events, now);
	if (rules.kind === 'holdem') await recordResults(ctx, room, game, value as HoldemState, now);
	await ctx.db.patch(game._id, { status: 'ended', endedAt: now });
	const members = await membersOf(ctx, room._id);
	for (const m of members) await ctx.db.patch(m._id, { ready: false, kickedFromGame: null });
	const vote =
		room.vote && room.vote.status === 'open'
			? { ...room.vote, status: 'cancelled' as const, closedAt: now }
			: room.vote;
	await ctx.db.patch(room._id, { status: 'lobby', vote, lastActivityAt: now });
}

/** Poker's chip results, for history and everyone's chips-up-overall. */
async function recordResults(
	ctx: MutationCtx,
	room: Doc<'rooms'>,
	game: Doc<'games'>,
	value: HoldemState,
	now: number
) {
	const res = results(value);
	for (const p of res.players) {
		const userId = p.userId as Id<'users'>;
		await ctx.db.insert('results', {
			roomId: room._id,
			gameId: game._id,
			userId,
			name: p.name,
			finalStack: p.finalStack,
			debt: p.debt,
			borrowed: p.borrowed,
			net: p.net,
			netStacks: p.netStacks,
			endedAt: now,
			code: room.code
		});
		const user = await ctx.db.get(userId);
		if (user) await ctx.db.patch(userId, { lifetimeNet: user.lifetimeNet + p.netStacks });
	}
	await ctx.db.insert('results', {
		roomId: room._id,
		gameId: game._id,
		userId: null,
		name: DEALER_NAME,
		finalStack: 0,
		debt: 0,
		borrowed: 0,
		net: res.dealer.net,
		netStacks: 0,
		endedAt: now,
		code: room.code
	});
}
