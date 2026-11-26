import { ConvexError, v } from 'convex/values';
import { internal } from './_generated/api';
import type { Doc, Id } from './_generated/dataModel';
import { internalMutation, type MutationCtx } from './_generated/server';
import { isValidCode, normalizeCode, randomCode } from '../lib/rules/joinCode';
import { gameOf, rulesFor, type AnyState, type RoomSettings } from '../lib/rules/games';
import type { Settings } from '../lib/rules/holdem/types';
import { MAX_SEATS } from '../lib/rules/holdem/settings';
import { vSettings } from './schema';
import { userMutation, userQuery } from './model/fn';
import {
	dealIfSettled,
	finishGame,
	loadGame,
	must,
	rulesOf,
	startGame,
	writeGame
} from './model/game';
import { deleteRoom } from './model/room';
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
	{
		settings: vSettings,
		locked: v.boolean(),
		leaveOthers: v.optional(v.boolean()),
		clientBuild: v.number()
	},
	async (ctx, userId, { settings, locked, leaveOthers, clientBuild }) => {
		checkBuild(clientBuild);
		const err = rulesFor(settings as RoomSettings).validate(settings as RoomSettings);
		if (err) fail(err);
		const now = Date.now();
		const user = await rateLimitJoin(ctx, userId, now);
		await leaveOtherRooms(ctx, userId, null, !!leaveOthers, now);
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
		if (existing || !(await ctx.db.get(roomId))) return;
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
	{ code: v.string(), leaveOthers: v.optional(v.boolean()), clientBuild: v.number() },
	async (ctx, userId, a) => {
		checkBuild(a.clientBuild);
		const code = normalizeCode(a.code);
		if (!isValidCode(code)) fail('INVALID_CODE');
		const room =
			(await ctx.db
				.query('rooms')
				.withIndex('by_code', (q) => q.eq('code', code))
				.first()) ?? fail('ROOM_NOT_FOUND');
		await ensureSeed(ctx, room);
		const existing = await getMember(ctx, room._id, userId);
		if (existing) return { roomId: room._id, code };
		const now = Date.now();
		const user = await rateLimitJoin(ctx, userId, now);
		if (room.locked) fail('ROOM_LOCKED');
		await leaveOtherRooms(ctx, userId, room._id, !!a.leaveOthers, now);
		// before the game, joining is sitting down: watching is the exception (SIT OUT)
		const taken = new Set((await membersOf(ctx, room._id)).map((m) => m.seat));
		const free =
			room.status === 'lobby'
				? (Array.from({ length: MAX_SEATS }, (_, i) => i).find((i) => !taken.has(i)) ?? null)
				: null;
		await ctx.db.insert('members', {
			roomId: room._id,
			userId,
			name: user.name,
			avatar: user.avatar,
			seat: free,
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
			settings: room.settings as RoomSettings,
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

const start_ = userMutation(
	{ roomId: v.id('rooms'), clientBuild: v.number() },
	async (ctx, userId, { roomId, clientBuild }) => {
		checkBuild(clientBuild);
		const room = await getRoom(ctx, roomId);
		if (room.creatorId !== userId) fail('NOT_CREATOR');
		if (room.status !== 'lobby') fail('GAME_RUNNING');
		if (!room.seedReady) fail('SEED_NOT_READY');
		const seated = (await membersOf(ctx, roomId)).filter((m) => m.seat !== null);
		if (seated.length < 2) fail('NEED_PLAYERS');
		if (seated.some((m) => !m.ready && m.userId !== userId)) fail('NOT_ALL_READY');
		await startGame(ctx, room, Date.now());
		return null;
	}
);
export const start = start_.pub;
export const startAsUser = start_.asUser;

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
			const { value, events } = must(rulesOf(state).sitDown(state, userId, me.name, seat));
			await ctx.db.patch(me._id, { seat });
			await writeGame(ctx, room, game, value, events, now);
			await ctx.scheduler.runAfter(1_500, internal.games.nextHand, {
				gameId: game._id,
				handNo: rulesOf(value).handNo(value)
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
			const { value, events } = must(rulesOf(state).leaveSeat(state, member.userId, now, kicked));
			await writeGame(ctx, room, game, value, events, now);
			await dealIfSettled(ctx, game._id, state, value, true);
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

async function removeMember(
	ctx: MutationCtx,
	room: Doc<'rooms'>,
	member: Doc<'members'>,
	now: number
) {
	await vacateSeat(ctx, room, member, false, now);
	await ctx.db.delete(member._id);
	const someoneLeft = await ctx.db
		.query('members')
		.withIndex('by_room', (q) => q.eq('roomId', room._id))
		.first();
	if (someoneLeft) {
		if (room.creatorId === member.userId)
			await ctx.db.patch(room._id, { creatorId: someoneLeft.userId });
		return;
	}
	const fresh = (await ctx.db.get(room._id))!;
	if (fresh.status === 'playing') await finishGame(ctx, fresh, now);
	await deleteRoom(ctx, room._id);
}

async function leaveOtherRooms(
	ctx: MutationCtx,
	userId: Id<'users'>,
	keep: Id<'rooms'> | null,
	confirmed: boolean,
	now: number
) {
	const memberships = await ctx.db
		.query('members')
		.withIndex('by_user', (q) => q.eq('userId', userId))
		.collect();
	const leaving: { room: Doc<'rooms'>; member: Doc<'members'> }[] = [];
	for (const member of memberships) {
		if (member.roomId === keep) continue;
		const room = await ctx.db.get(member.roomId);
		if (!room) {
			await ctx.db.delete(member._id);
			continue;
		}
		leaving.push({ room, member });
	}
	const current = leaving.at(-1);
	if (current && !confirmed)
		throw new ConvexError({
			code: 'IN_ANOTHER_TABLE',
			table: current.room.code,
			playing: current.room.status === 'playing' && current.member.seat !== null
		});
	for (const { room, member } of leaving) await removeMember(ctx, room, member, now);
}

const leaveRoom_ = userMutation(
	{ roomId: v.id('rooms'), clientBuild: v.number() },
	async (ctx, userId, { roomId, clientBuild }) => {
		checkBuild(clientBuild);
		const room = await getRoom(ctx, roomId);
		const me = await requireMember(ctx, roomId, userId);
		await removeMember(ctx, room, me, Date.now());
		return null;
	}
);
export const leaveRoom = leaveRoom_.pub;
export const leaveRoomAsUser = leaveRoom_.asUser;

const setReady_ = userMutation(
	{ roomId: v.id('rooms'), ready: v.boolean(), clientBuild: v.number() },
	async (ctx, userId, { roomId, ready, clientBuild }) => {
		checkBuild(clientBuild);
		const room = await getRoom(ctx, roomId);
		if (room.status !== 'lobby') fail('GAME_RUNNING');
		const me = await requireMember(ctx, roomId, userId);
		if (me.seat === null) fail('NOT_SEATED');
		await ctx.db.patch(me._id, { ready });
		await ctx.db.patch(roomId, { lastActivityAt: Date.now() });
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

/** The host's switch: every poker hand is shown at the end, folded or not. */
const setShowAll_ = userMutation(
	{ roomId: v.id('rooms'), showAll: v.boolean(), clientBuild: v.number() },
	async (ctx, userId, { roomId, showAll, clientBuild }) => {
		checkBuild(clientBuild);
		const room = await getRoom(ctx, roomId);
		if (room.creatorId !== userId) fail('NOT_CREATOR');
		const settings = room.settings as RoomSettings;
		if (gameOf(settings) !== 'holdem') fail('NOT_POKER');
		if (!!(settings as Settings).showAll === showAll) return showAll;
		await ctx.db.patch(roomId, { settings: { ...(settings as Settings), showAll } });
		if (room.status === 'playing') {
			const { game, state } = await loadGame(ctx, room);
			const value = { ...state, settings: { ...(state.settings as Settings), showAll } };
			await writeGame(ctx, room, game, value as AnyState, [], Date.now(), false);
		}
		return showAll;
	}
);
export const setShowAll = setShowAll_.pub;
export const setShowAllAsUser = setShowAll_.asUser;
