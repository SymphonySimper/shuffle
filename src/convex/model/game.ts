import type { Doc, Id } from '../_generated/dataModel';
import { internal } from '../_generated/api';
import type { MutationCtx } from '../_generated/server';
import { deriveDeck } from '../../lib/rules/deck';
import {
	beforeHand,
	canStartHand,
	createGame,
	endGame,
	everyoneSkipped,
	pendingOffer,
	results,
	startHand
} from '../../lib/rules/holdem/engine';
import { DEALER_NAME, IDLE_END_MS, nextHandDelay } from '../../lib/rules/holdem/settings';
import type { GameEvent, HoldemState, Result, Settings } from '../../lib/rules/holdem/types';
import { publicView, seatView } from '../../lib/rules/holdem/views';
import { fail, membersOf } from './util';

const KEEP_COMMITS = 3;

export async function loadGame(ctx: MutationCtx, room: Doc<'rooms'>) {
	if (!room.currentGameId) return fail('GAME_NOT_RUNNING');
	const game = (await ctx.db.get(room.currentGameId)) ?? fail('GAME_NOT_RUNNING');
	return { game, state: game.state as HoldemState };
}

async function seedOf(ctx: MutationCtx, roomId: Id<'rooms'>): Promise<string> {
	const secret = await ctx.db
		.query('roomSecrets')
		.withIndex('by_room', (q) => q.eq('roomId', roomId))
		.unique();
	return secret?.seed ?? fail('SEED_NOT_READY');
}

export function must<T>(r: Result<T>): { value: T; events: GameEvent[] } {
	if (!r.ok) return fail(r.code);
	return r;
}

export async function writeGame(
	ctx: MutationCtx,
	room: Doc<'rooms'>,
	game: Doc<'games'>,
	state: HoldemState,
	events: GameEvent[],
	now: number,
	gameAction = true
) {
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
	const view = publicView(state);
	if (tv) await ctx.db.patch(tv._id, { gameId: game._id, view, commits });
	else await ctx.db.insert('tableViews', { roomId: room._id, gameId: game._id, view, commits });

	for (const p of state.players) {
		const userId = p.userId as Id<'users'>;
		const sv = seatView(state, p.userId);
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

	if (events.some((e) => e.t === 'handEnd') && state.phase === 'between')
		await ctx.scheduler.runAfter(nextHandDelay(state.lastHand), internal.games.nextHand, {
			gameId: game._id,
			handNo: state.handNo
		});
	await ctx.db.patch(room._id, { lastActivityAt: now });
}

export async function startGame(ctx: MutationCtx, room: Doc<'rooms'>, now: number) {
	const members = (await membersOf(ctx, room._id)).filter((m) => m.seat !== null);
	const gameNo = room.gameCount + 1;
	const state0 = createGame(
		room.settings as Settings,
		gameNo,
		members.map((m) => ({ userId: m.userId, name: m.name, seat: m.seat! }))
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
	const seed = await seedOf(ctx, room._id);
	const { value, events } = must(startHand(state0, deriveDeck(seed, gameNo, 1), now));
	await writeGame(ctx, fresh, game, value, events, now);
	return gameId;
}

export async function tryNextHand(ctx: MutationCtx, gameId: Id<'games'>, now: number) {
	const game = await ctx.db.get(gameId);
	if (!game || game.status !== 'playing') return;
	const state = game.state as HoldemState;
	if (state.phase !== 'between') return;
	const room = (await ctx.db.get(game.roomId))!;
	if (room.vote?.status === 'open' && room.vote.type === 'end') return;
	const before = beforeHand(state, now);
	if (before.wait !== null) {
		if (before.value === state) return;
		await writeGame(ctx, room, game, before.value, before.events, now);
		await ctx.scheduler.runAfter(before.wait, internal.games.nextHand, {
			gameId,
			handNo: state.handNo
		});
		return;
	}
	let value = before.value;
	let events = before.events;
	if (canStartHand(value)) {
		const seed = await seedOf(ctx, room._id);
		const r = startHand(value, deriveDeck(seed, game.gameNo, value.handNo + 1), now);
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
	prev: HoldemState,
	next: HoldemState,
	skipping: boolean
) {
	if (next.phase !== 'between') return;
	const answered = pendingOffer(prev).length > 0 && pendingOffer(next).length === 0;
	if (answered || (skipping && everyoneSkipped(next)))
		await ctx.scheduler.runAfter(700, internal.games.nextHand, {
			gameId,
			handNo: next.handNo
		});
}

export async function finishGame(ctx: MutationCtx, room: Doc<'rooms'>, now: number) {
	const { game, state } = await loadGame(ctx, room);
	if (game.status !== 'playing') return;
	const { value, events } = must(endGame(state, now));
	await writeGame(ctx, room, game, value, events, now);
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
	await ctx.db.patch(game._id, { status: 'ended', endedAt: now });
	const members = await membersOf(ctx, room._id);
	for (const m of members) await ctx.db.patch(m._id, { ready: false, kickedFromGame: null });
	const vote =
		room.vote && room.vote.status === 'open'
			? { ...room.vote, status: 'cancelled' as const, closedAt: now }
			: room.vote;
	await ctx.db.patch(room._id, { status: 'lobby', vote, lastActivityAt: now });
}
