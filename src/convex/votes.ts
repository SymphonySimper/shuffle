import { v } from 'convex/values';
import { internal } from './_generated/api';
import type { Doc } from './_generated/dataModel';
import { internalMutation, type MutationCtx } from './_generated/server';
import { forcedSkip } from '../lib/rules/holdem/engine';
import type { HoldemState } from '../lib/rules/holdem/types';
import {
	canCall,
	castVote,
	close,
	openVote,
	outcome,
	type Vote,
	type VoteContext
} from '../lib/rules/votes';
import { userMutation } from './model/fn';
import { finishGame, loadGame, tryNextHand, writeGame } from './model/game';
import { checkBuild, fail, getRoom, membersOf, requireMember } from './model/util';
import { vacateSeat } from './rooms';

const vType = v.union(
	v.literal('kick'),
	v.literal('skip'),
	v.literal('end'),
	v.literal('lock'),
	v.literal('unlock')
);

async function context(ctx: MutationCtx, room: Doc<'rooms'>, now: number): Promise<VoteContext> {
	const members = await membersOf(ctx, room._id);
	let toAct: string | null = null;
	let turnNo = 0;
	let turnStartedAt = now;
	if (room.status === 'playing' && room.currentGameId) {
		const game = await ctx.db.get(room.currentGameId);
		const state = game?.state as HoldemState | undefined;
		if (state) ({ toAct, turnNo, turnStartedAt } = state);
	}
	return {
		roomStatus: room.status,
		locked: room.locked,
		creatorPresent: members.some((m) => m.userId === room.creatorId),
		seated: members.filter((m) => m.seat !== null).map((m) => m.userId),
		toAct,
		turnNo,
		turnStartedAt,
		activeVote: room.vote,
		recent: room.recentVotes,
		now
	};
}

async function settle(ctx: MutationCtx, room: Doc<'rooms'>, vote: Vote, now: number) {
	const result = outcome(vote, now);
	if (result === 'open') {
		await ctx.db.patch(room._id, { vote });
		return;
	}
	const closed = close(vote, result, now);
	await ctx.db.patch(room._id, {
		vote: closed,
		recentVotes: [...room.recentVotes, closed].slice(-10)
	});
	const fresh = (await ctx.db.get(room._id))!;
	if (result !== 'passed') {
		if (vote.type === 'end' && fresh.status === 'playing' && fresh.currentGameId)
			await tryNextHand(ctx, fresh.currentGameId, now);
		return;
	}
	switch (vote.type) {
		case 'lock':
		case 'unlock':
			await ctx.db.patch(room._id, { locked: vote.type === 'lock', lockChangedAt: now });
			break;
		case 'end':
			if (fresh.status === 'playing') await finishGame(ctx, fresh, now);
			break;
		case 'kick': {
			const target = (await membersOf(ctx, room._id)).find((m) => m.userId === vote.target);
			if (target) await vacateSeat(ctx, fresh, target, fresh.status === 'playing', now);
			break;
		}
		case 'skip': {
			if (fresh.status !== 'playing') break;
			const { game, state } = await loadGame(ctx, fresh);
			const r = forcedSkip(state, vote.target!, vote.turnNo!, now);
			if (r.ok) await writeGame(ctx, fresh, game, r.value, r.events, now);
			break;
		}
	}
}

const call_ = userMutation(
	{
		roomId: v.id('rooms'),
		type: vType,
		target: v.union(v.id('users'), v.null()),
		clientBuild: v.number()
	},
	async (ctx, userId, { roomId, type, target, clientBuild }) => {
		checkBuild(clientBuild);
		const room = await getRoom(ctx, roomId);
		await requireMember(ctx, roomId, userId);
		const now = Date.now();
		const vc = await context(ctx, room, now);
		const err = canCall(vc, userId, type, target);
		if (err) fail(err);
		const vote = openVote(vc, userId, type, target);
		await ctx.scheduler.runAt(vote.expiresAt, internal.votes.expire, {
			roomId,
			createdAt: vote.createdAt
		});
		await settle(ctx, room, vote, now);
		return null;
	}
);
export const call = call_.pub;
export const callAsUser = call_.asUser;

const cast_ = userMutation(
	{ roomId: v.id('rooms'), yes: v.boolean(), clientBuild: v.number() },
	async (ctx, userId, { roomId, yes, clientBuild }) => {
		checkBuild(clientBuild);
		const room = await getRoom(ctx, roomId);
		if (!room.vote || room.vote.status !== 'open') fail('VOTE_CLOSED');
		const next = castVote(room.vote!, userId, yes);
		if (typeof next === 'string') fail(next);
		await settle(ctx, room, next as Vote, Date.now());
		return null;
	}
);
export const cast = cast_.pub;
export const castAsUser = cast_.asUser;

export const expire = internalMutation({
	args: { roomId: v.id('rooms'), createdAt: v.number() },
	handler: async (ctx, { roomId, createdAt }) => {
		const room = await ctx.db.get(roomId);
		const vote = room?.vote;
		if (!room || !vote || vote.status !== 'open' || vote.createdAt !== createdAt) return;
		await settle(ctx, room, vote, Math.max(Date.now(), vote.expiresAt));
	}
});
