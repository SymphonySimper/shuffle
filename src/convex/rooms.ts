import { v } from 'convex/values';
import { internal } from './_generated/api';
import type { Doc, Id } from './_generated/dataModel';
import { internalMutation, type MutationCtx } from './_generated/server';
import { isValidCode, normalizeCode, randomCode } from '../lib/rules/joinCode';
import { leaveSeat, sitDown } from '../lib/rules/holdem/engine';
import { MAX_SEATS, validateSettings } from '../lib/rules/holdem/settings';
import type { Settings } from '../lib/rules/holdem/types';
import { vSettings } from './schema';
import { userMutation, userQuery } from './model/fn';
import { loadGame, must, startGame, writeGame } from './model/game';
import { checkBuild, fail, getMember, getRoom, membersOf, requireMember } from './model/util';

const JOIN_WINDOW_MS = 60_000;
const JOIN_LIMIT = 10;

async function rateLimitJoin(ctx: MutationCtx, userId: Id<'users'>, now: number) {
	const user = (await ctx.db.get(userId)) ?? fail('NOT_SIGNED_IN');
	const recent = user.joinAttempts.filter((t) => now - t < JOIN_WINDOW_MS);
	if (recent.length >= JOIN_LIMIT) fail('RATE_LIMITED');
	await ctx.db.patch(userId, { joinAttempts: [...recent, now] });
	return user;
}

const create_ = userMutation(
	{ settings: vSettings, locked: v.boolean(), clientBuild: v.number() },
	async (ctx, userId, { settings, locked, clientBuild }) => {
		checkBuild(clientBuild);
		const err = validateSettings(settings as Settings);
		if (err) fail(err);
		const now = Date.now();
		const user = await rateLimitJoin(ctx, userId, now);
		let code = '';
		for (let i = 0; i < 20 && !code; i++) {
			const c = randomCode((n) => Math.floor(Math.random() * n));
			const taken = await ctx.db
				.query('rooms')
				.withIndex('by_code', (q) => q.eq('code', c))
				.first();
			if (!taken) code = c;
		}
		if (!code) fail('TRY_AGAIN');
		const roomId = await ctx.db.insert('rooms', {
			code,
			creatorId: userId,
			settings,
			locked,
			status: 'lobby',
			currentGameId: null,
			gameCount: 0,
			seedReady: false,
			vote: null,
			recentVotes: [],
			lockChangedAt: 0,
			lastActivityAt: now
		});
		await ctx.db.insert('members', {
			roomId,
			userId,
			name: user.name,
			avatar: user.avatar,
			seat: 0,
			ready: false,
			kickedFromGame: null,
			lastEmoteAt: 0
		});
		await ctx.scheduler.runAfter(0, internal.seed.generate, { roomId });
		return { roomId, code };
	}
);
export const create = create_.pub;
export const createAsUser = create_.asUser;

export const storeSeed = internalMutation({
	args: { roomId: v.id('rooms'), seed: v.string() },
	handler: async (ctx, { roomId, seed }) => {
		const existing = await ctx.db
			.query('roomSecrets')
			.withIndex('by_room', (q) => q.eq('roomId', roomId))
			.unique();
		if (existing) return;
		await ctx.db.insert('roomSecrets', { roomId, seed });
		await ctx.db.patch(roomId, { seedReady: true });
	}
});

/**
 * Ask for the room's shuffle seed again if it never arrived (the action that
 * draws it can fail, for example across a backend restart). Storing a seed is
 * idempotent, so an extra request is harmless.
 */
async function ensureSeed(ctx: MutationCtx, room: Doc<'rooms'>) {
	if (!room.seedReady)
		await ctx.scheduler.runAfter(0, internal.seed.generate, { roomId: room._id });
}

const join_ = userMutation(
	{ code: v.string(), clientBuild: v.number() },
	async (ctx, userId, a) => {
		checkBuild(a.clientBuild);
		const code = normalizeCode(a.code);
		if (!isValidCode(code)) fail('INVALID_CODE');
		const room =
			(await ctx.db
				.query('rooms')
				.withIndex('by_code', (q) => q.eq('code', code))
				.first()) ?? fail('ROOM_NOT_FOUND');
		// Existing members always get back in, even when the room is locked.
		await ensureSeed(ctx, room);
		const existing = await getMember(ctx, room._id, userId);
		if (existing) return { roomId: room._id, code };
		const now = Date.now();
		const user = await rateLimitJoin(ctx, userId, now);
		if (room.locked) fail('ROOM_LOCKED');
		await ctx.db.insert('members', {
			roomId: room._id,
			userId,
			name: user.name,
			avatar: user.avatar,
			seat: null,
			ready: false,
			kickedFromGame: null,
			lastEmoteAt: 0
		});
		await ctx.db.patch(room._id, { lastActivityAt: now });
		return { roomId: room._id, code };
	}
);
export const join = join_.pub;
export const joinAsUser = join_.asUser;

const get_ = userQuery({ roomId: v.id('rooms') }, async (ctx, userId, { roomId }) => {
	const room = await ctx.db.get(roomId);
	if (!room) return { error: 'ROOM_NOT_FOUND' as const };
	const members = await membersOf(ctx, roomId);
	const me = members.find((m) => m.userId === userId);
	if (!me) return { error: 'NOT_A_MEMBER' as const };
	return {
		error: null,
		room: {
			_id: room._id,
			code: room.code,
			settings: room.settings as Settings,
			locked: room.locked,
			status: room.status,
			currentGameId: room.currentGameId,
			gameCount: room.gameCount,
			seedReady: room.seedReady,
			vote: room.vote,
			lockChangedAt: room.lockChangedAt,
			creatorId: room.creatorId
		},
		members: members.map((m) => ({
			userId: m.userId,
			name: m.name,
			avatar: m.avatar ?? null,
			seat: m.seat,
			ready: m.ready
		})),
		me: { userId, seat: me.seat, ready: me.ready, isCreator: room.creatorId === userId }
	};
});
export const get = get_.pub;
export const getAsUser = get_.asUser;

async function maybeStart(ctx: MutationCtx, room: Doc<'rooms'>, now: number) {
	const seated = (await membersOf(ctx, room._id)).filter((m) => m.seat !== null);
	if (
		room.status === 'lobby' &&
		room.seedReady &&
		seated.length >= 2 &&
		seated.every((m) => m.ready)
	)
		await startGame(ctx, room, now);
}

const takeSeat_ = userMutation(
	{ roomId: v.id('rooms'), seat: v.number(), clientBuild: v.number() },
	async (ctx, userId, { roomId, seat, clientBuild }) => {
		checkBuild(clientBuild);
		const room = await getRoom(ctx, roomId);
		const me = await requireMember(ctx, roomId, userId);
		if (!Number.isInteger(seat) || seat < 0 || seat >= MAX_SEATS) fail('BAD_SEAT');
		await ensureSeed(ctx, room);
		if (me.seat === seat) return null;
		const members = await membersOf(ctx, roomId);
		if (members.some((m) => m.seat === seat)) fail('SEAT_TAKEN');
		const now = Date.now();
		if (room.status === 'lobby') {
			await ctx.db.patch(me._id, { seat, ready: false });
		} else {
			if (me.seat !== null) fail('ALREADY_SEATED');
			if (me.kickedFromGame === room.gameCount) fail('KICKED');
			const { game, state } = await loadGame(ctx, room);
			const { value, events } = must(sitDown(state, userId, me.name, seat));
			await ctx.db.patch(me._id, { seat });
			await writeGame(ctx, room, game, value, events, now);
			await ctx.scheduler.runAfter(1_500, internal.games.nextHand, {
				gameId: game._id,
				handNo: value.handNo
			});
		}
		await ctx.db.patch(roomId, { lastActivityAt: now });
		return null;
	}
);
export const takeSeat = takeSeat_.pub;
export const takeSeatAsUser = takeSeat_.asUser;

export async function vacateSeat(
	ctx: MutationCtx,
	room: Doc<'rooms'>,
	member: Doc<'members'>,
	kicked: boolean,
	now: number
) {
	if (member.seat === null) return;
	if (room.status === 'playing') {
		const { game, state } = await loadGame(ctx, room);
		if (state.players.some((p) => p.userId === member.userId && p.seat !== null)) {
			const { value, events } = must(leaveSeat(state, member.userId, now, kicked));
			await writeGame(ctx, room, game, value, events, now);
		}
		await ctx.db.patch(member._id, {
			seat: null,
			ready: false,
			kickedFromGame: kicked ? room.gameCount : member.kickedFromGame
		});
	} else {
		await ctx.db.patch(member._id, { seat: null, ready: false });
	}
}

const leaveSeat_ = userMutation(
	{ roomId: v.id('rooms'), clientBuild: v.number() },
	async (ctx, userId, { roomId, clientBuild }) => {
		checkBuild(clientBuild);
		const room = await getRoom(ctx, roomId);
		const me = await requireMember(ctx, roomId, userId);
		await vacateSeat(ctx, room, me, false, Date.now());
		return null;
	}
);
export const standUp = leaveSeat_.pub;
export const standUpAsUser = leaveSeat_.asUser;

const leaveRoom_ = userMutation(
	{ roomId: v.id('rooms'), clientBuild: v.number() },
	async (ctx, userId, { roomId, clientBuild }) => {
		checkBuild(clientBuild);
		const room = await getRoom(ctx, roomId);
		const me = await requireMember(ctx, roomId, userId);
		await vacateSeat(ctx, room, me, false, Date.now());
		await ctx.db.delete(me._id);
		return null;
	}
);
export const leaveRoom = leaveRoom_.pub;

const setReady_ = userMutation(
	{ roomId: v.id('rooms'), ready: v.boolean(), clientBuild: v.number() },
	async (ctx, userId, { roomId, ready, clientBuild }) => {
		checkBuild(clientBuild);
		const room = await getRoom(ctx, roomId);
		if (room.status !== 'lobby') fail('GAME_RUNNING');
		const me = await requireMember(ctx, roomId, userId);
		if (me.seat === null) fail('NOT_SEATED');
		await ctx.db.patch(me._id, { ready });
		const now = Date.now();
		await ctx.db.patch(roomId, { lastActivityAt: now });
		if (ready) await maybeStart(ctx, (await ctx.db.get(roomId))!, now);
		return null;
	}
);
export const setReady = setReady_.pub;
export const setReadyAsUser = setReady_.asUser;

const setLock_ = userMutation(
	{ roomId: v.id('rooms'), locked: v.boolean(), clientBuild: v.number() },
	async (ctx, userId, { roomId, locked, clientBuild }) => {
		checkBuild(clientBuild);
		const room = await getRoom(ctx, roomId);
		if (room.creatorId !== userId) fail('NOT_CREATOR');
		if (room.status !== 'lobby') fail('USE_A_VOTE');
		if (room.locked !== locked) await ctx.db.patch(roomId, { locked, lockChangedAt: Date.now() });
		return null;
	}
);
export const setLock = setLock_.pub;
