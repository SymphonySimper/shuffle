import { defineSchema, defineTable } from 'convex/server';
import { v } from 'convex/values';

export const vChips = v.array(v.number());
export const vHoldemSettings = v.object({
	game: v.optional(v.literal('holdem')),
	startingChips: vChips,
	ante: v.number(),
	blinds: v.union(v.null(), v.object({ small: v.number(), big: v.number() })),
	showAll: v.optional(v.boolean()),
	skipPreflop: v.optional(v.boolean())
});
export const vPileSettings = v.object({
	game: v.literal('pileup'),
	pileUps: v.boolean(),
	sevenZero: v.boolean(),
	spinVictimPicks: v.boolean(),
	outAt: v.number()
});
export const vPeekSettings = v.object({
	game: v.literal('peek'),
	/** rooms made when Peek was played for chips */
	startingChips: v.optional(vChips),
	ante: v.optional(v.number())
});
export const vSettings = v.union(vHoldemSettings, vPileSettings, vPeekSettings);
export const vVote = v.object({
	type: v.union(
		v.literal('kick'),
		v.literal('skip'),
		v.literal('end'),
		v.literal('lock'),
		v.literal('unlock')
	),
	target: v.union(v.string(), v.null()),
	caller: v.string(),
	voters: v.array(v.string()),
	yes: v.array(v.string()),
	no: v.array(v.string()),
	createdAt: v.number(),
	expiresAt: v.number(),
	turnNo: v.union(v.number(), v.null()),
	status: v.union(
		v.literal('open'),
		v.literal('passed'),
		v.literal('failed'),
		v.literal('cancelled')
	),
	closedAt: v.union(v.number(), v.null())
});
export const vCommit = v.object({ no: v.number(), at: v.number(), events: v.array(v.any()) });

export default defineSchema({
	users: defineTable({
		name: v.string(),
		avatar: v.optional(v.string()),
		email: v.optional(v.string()),
		/** a new account, not yet asked what to call them */
		needsName: v.optional(v.boolean()),
		lifetimeNet: v.number(),
		joinAttempts: v.array(v.number())
	}),

	rooms: defineTable({
		code: v.string(),
		creatorId: v.id('users'),
		settings: vSettings,
		locked: v.boolean(),
		status: v.union(v.literal('lobby'), v.literal('playing')),
		currentGameId: v.union(v.id('games'), v.null()),
		gameCount: v.number(),
		seedReady: v.boolean(),
		vote: v.union(vVote, v.null()),
		recentVotes: v.array(vVote),
		lockChangedAt: v.number(),
		lastActivityAt: v.number()
	})
		.index('by_code', ['code'])
		.index('by_activity', ['lastActivityAt'])
		.index('by_status_activity', ['status', 'lastActivityAt']),

	roomSecrets: defineTable({ roomId: v.id('rooms'), seed: v.string() }).index('by_room', [
		'roomId'
	]),

	members: defineTable({
		roomId: v.id('rooms'),
		userId: v.id('users'),
		name: v.string(),
		avatar: v.optional(v.string()),
		seat: v.union(v.number(), v.null()),
		ready: v.boolean(),
		kickedFromGame: v.union(v.number(), v.null()),
		lastEmoteAt: v.number()
	})
		.index('by_room', ['roomId'])
		.index('by_room_user', ['roomId', 'userId'])
		.index('by_user', ['userId']),

	games: defineTable({
		roomId: v.id('rooms'),
		gameNo: v.number(),
		state: v.any(),
		status: v.union(v.literal('playing'), v.literal('ended')),
		commitNo: v.number(),
		lastActionAt: v.number(),
		idleCheckAt: v.number(),
		endedAt: v.union(v.number(), v.null())
	})
		.index('by_room', ['roomId'])
		.index('by_status', ['status', 'lastActionAt']),

	tableViews: defineTable({
		roomId: v.id('rooms'),
		gameId: v.id('games'),
		view: v.any(),
		commits: v.array(vCommit)
	}).index('by_room', ['roomId']),

	seatViews: defineTable({
		roomId: v.id('rooms'),
		gameId: v.id('games'),
		userId: v.id('users'),
		view: v.any(),
		commits: v.array(vCommit)
	})
		.index('by_room_user', ['roomId', 'userId'])
		.index('by_game', ['gameId']),

	results: defineTable({
		roomId: v.id('rooms'),
		gameId: v.id('games'),
		userId: v.union(v.id('users'), v.null()),
		name: v.string(),
		finalStack: v.number(),
		debt: v.number(),
		borrowed: v.number(),
		net: v.number(),
		netStacks: v.number(),
		endedAt: v.number(),
		code: v.optional(v.string())
	})
		.index('by_user', ['userId'])
		.index('by_game', ['gameId']),

	emotes: defineTable({
		roomId: v.id('rooms'),
		userId: v.id('users'),
		emote: v.string(),
		at: v.number()
	}).index('by_room_at', ['roomId', 'at'])
});
