import { v } from 'convex/values';
import { internal } from './_generated/api';
import { internalMutation } from './_generated/server';
import type { AnyIntent, AnyState } from '../lib/rules/games';
import { IDLE_END_MS } from '../lib/rules/holdem/settings';
import { userMutation, userQuery } from './model/fn';
import { finishGame, loadGame, must, rulesOf, tryNextHand, writeGame } from './model/game';
import { checkBuild, fail, getMember, getRoom, requireMember } from './model/util';

const vColor = v.union(v.literal('red'), v.literal('gold'), v.literal('green'), v.literal('blue'));
const vIntent = v.union(
	// Pile-Up
	v.object({
		kind: v.literal('play'),
		card: v.number(),
		color: v.optional(vColor),
		target: v.optional(v.string())
	}),
	v.object({ kind: v.literal('draw') }),
	v.object({ kind: v.literal('take') }),
	v.object({ kind: v.literal('keep') }),
	v.object({ kind: v.literal('pick'), color: vColor }),
	// Peek (draw and take are Pile-Up's too)
	v.object({ kind: v.literal('knock') }),
	v.object({ kind: v.literal('place'), slot: v.number() }),
	v.object({ kind: v.literal('toss') }),
	v.object({ kind: v.literal('look'), target: v.string(), slot: v.number() }),
	v.object({
		kind: v.literal('trade'),
		slot: v.number(),
		target: v.string(),
		theirs: v.number()
	}),
	v.object({ kind: v.literal('pass') }),
	// poker
	v.object({ kind: v.literal('fold') }),
	v.object({ kind: v.literal('check') }),
	v.object({ kind: v.literal('call') }),
	v.object({ kind: v.literal('bet'), amount: v.number() }),
	v.object({ kind: v.literal('raise'), to: v.number() }),
	v.object({ kind: v.literal('allIn') }),
	v.object({ kind: v.literal('borrow'), amount: v.number() }),
	v.object({ kind: v.literal('sitOut') }),
	v.object({ kind: v.literal('return') }),
	v.object({ kind: v.literal('show') }),
	v.object({ kind: v.literal('skip') })
);

const tableView_ = userQuery({ roomId: v.id('rooms') }, async (ctx, userId, { roomId }) => {
	if (!(await getMember(ctx, roomId, userId))) return null;
	const tv = await ctx.db
		.query('tableViews')
		.withIndex('by_room', (q) => q.eq('roomId', roomId))
		.unique();
	return tv ? { gameId: tv.gameId, view: tv.view, commits: tv.commits } : null;
});
export const tableView = tableView_.pub;
export const tableViewAsUser = tableView_.asUser;

const mySeat_ = userQuery({ roomId: v.id('rooms') }, async (ctx, userId, { roomId }) => {
	const sv = await ctx.db
		.query('seatViews')
		.withIndex('by_room_user', (q) => q.eq('roomId', roomId).eq('userId', userId))
		.unique();
	return sv ? { gameId: sv.gameId, view: sv.view, commits: sv.commits } : null;
});
export const mySeat = mySeat_.pub;
export const mySeatAsUser = mySeat_.asUser;

const act_ = userMutation(
	{
		roomId: v.id('rooms'),
		turnNo: v.optional(v.number()),
		intent: vIntent,
		clientBuild: v.number()
	},
	async (ctx, userId, { roomId, turnNo, intent, clientBuild }) => {
		checkBuild(clientBuild);
		const room = await getRoom(ctx, roomId);
		await requireMember(ctx, roomId, userId);
		if (room.status !== 'playing') fail('GAME_NOT_RUNNING');
		const { game, state } = await loadGame(ctx, room);
		const rules = rulesOf(state);
		if (rules.isTurnIntent(intent.kind) && turnNo !== state.turnNo) fail('STALE_STATE');
		const now = Date.now();
		const { value, events } = must(rules.act(state, userId, intent as AnyIntent, now));
		if (value === state) return null;
		await writeGame(ctx, room, game, value, events, now);
		const vote = room.vote;
		if (vote?.status === 'open' && vote.type === 'skip' && vote.turnNo !== value.turnNo)
			await ctx.db.patch(roomId, {
				vote: { ...vote, status: 'cancelled', closedAt: now },
				recentVotes: [
					...room.recentVotes,
					{ ...vote, status: 'cancelled' as const, closedAt: now }
				].slice(-10)
			});
		// back in: a table that was short of players may deal now
		const due = intent.kind === 'return' ? rules.dealDue(value) : null;
		if (due !== null)
			await ctx.scheduler.runAfter(Math.max(1_500, due - now), internal.games.nextHand, {
				gameId: game._id,
				handNo: rules.handNo(value)
			});
		return null;
	}
);
export const act = act_.pub;
export const actAsUser = act_.asUser;

export const nextHand = internalMutation({
	args: { gameId: v.id('games'), handNo: v.number() },
	handler: async (ctx, { gameId, handNo }) => {
		const game = await ctx.db.get(gameId);
		if (!game) return;
		const state = game.state as AnyState;
		if (rulesOf(state).handNo(state) !== handNo) return;
		await tryNextHand(ctx, gameId, Date.now());
	}
});

export const idleCheck = internalMutation({
	args: { gameId: v.id('games') },
	handler: async (ctx, { gameId }) => {
		const game = await ctx.db.get(gameId);
		if (!game || game.status !== 'playing') return;
		const now = Date.now();
		const due = game.lastActionAt + IDLE_END_MS;
		if (now >= due) {
			const room = (await ctx.db.get(game.roomId))!;
			if (room.currentGameId === gameId) await finishGame(ctx, room, now);
			return;
		}
		await ctx.db.patch(gameId, { idleCheckAt: due });
		await ctx.scheduler.runAt(due, internal.games.idleCheck, { gameId });
	}
});

export const endIdleGames = internalMutation({
	args: {},
	handler: async (ctx) => {
		const now = Date.now();
		const stale = await ctx.db
			.query('games')
			.withIndex('by_status', (q) =>
				q.eq('status', 'playing').lt('lastActionAt', now - IDLE_END_MS)
			)
			.take(50);
		for (const game of stale) {
			const room = await ctx.db.get(game.roomId);
			if (room?.currentGameId === game._id) await finishGame(ctx, room, now);
			else await ctx.db.patch(game._id, { status: 'ended', endedAt: now });
		}
	}
});
