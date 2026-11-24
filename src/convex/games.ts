import { v } from 'convex/values';
import { internal } from './_generated/api';
import { internalMutation } from './_generated/server';
import { act as applyIntent, everyoneSkipped } from '../lib/rules/holdem/engine';
import { IDLE_END_MS } from '../lib/rules/holdem/settings';
import type { HoldemState, Intent } from '../lib/rules/holdem/types';
import { vChips } from './schema';
import { userMutation, userQuery } from './model/fn';
import { finishGame, loadGame, must, tryNextHand, writeGame } from './model/game';
import { checkBuild, fail, getMember, getRoom, requireMember } from './model/util';

const vIntent = v.union(
	v.object({ kind: v.literal('fold') }),
	v.object({ kind: v.literal('check') }),
	v.object({ kind: v.literal('call'), chips: v.optional(vChips) }),
	v.object({ kind: v.literal('bet'), amount: v.number(), chips: v.optional(vChips) }),
	v.object({ kind: v.literal('raise'), to: v.number(), chips: v.optional(vChips) }),
	v.object({ kind: v.literal('allIn') }),
	v.object({ kind: v.literal('borrow'), amount: v.number() }),
	v.object({ kind: v.literal('sitOut') }),
	v.object({ kind: v.literal('return') }),
	v.object({ kind: v.literal('show') }),
	v.object({ kind: v.literal('skip') })
);
const BETTING = new Set(['fold', 'check', 'call', 'bet', 'raise', 'allIn']);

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
		if (BETTING.has(intent.kind) && turnNo !== state.turnNo) fail('STALE_STATE');
		const now = Date.now();
		const { value, events } = must(applyIntent(state, userId, intent as Intent, now));
		if (value === state) return null; // a repeated seat-only intent: nothing changed
		await writeGame(ctx, room, game, value, events, now);
		// A skip vote is about one turn; once the turn moves on it no longer applies.
		const vote = room.vote;
		if (vote?.status === 'open' && vote.type === 'skip' && vote.turnNo !== value.turnNo)
			await ctx.db.patch(roomId, {
				vote: { ...vote, status: 'cancelled', closedAt: now },
				recentVotes: [
					...room.recentVotes,
					{ ...vote, status: 'cancelled' as const, closedAt: now }
				].slice(-10)
			});
		// everyone has skipped the wait after a hand: deal now (a beat later, so the last tick shows)
		if (intent.kind === 'skip' && everyoneSkipped(value))
			await ctx.scheduler.runAfter(700, internal.games.nextHand, {
				gameId: game._id,
				handNo: value.handNo
			});
		if (value.phase === 'between' && (intent.kind === 'borrow' || intent.kind === 'return'))
			await ctx.scheduler.runAfter(1_500, internal.games.nextHand, {
				gameId: game._id,
				handNo: value.handNo
			});
		return null;
	}
);
export const act = act_.pub;
export const actAsUser = act_.asUser;

/** Scheduled after a hand ends (and after seat changes): deal if possible. */
export const nextHand = internalMutation({
	args: { gameId: v.id('games'), handNo: v.number() },
	handler: async (ctx, { gameId, handNo }) => {
		const game = await ctx.db.get(gameId);
		if (!game || (game.state as HoldemState).handNo !== handNo) return;
		await tryNextHand(ctx, gameId, Date.now());
	}
});

/** One self-rescheduling check per game: end it after two hours without a game action. */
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

/** Daily safety net: end playing games idle for over two hours (a lost job). */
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
