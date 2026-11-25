import { vGoogleProfile } from '@convex-dev/auth/methods/google/server';
import { v } from 'convex/values';
import type { Doc, Id } from './_generated/dataModel';
import { internalMutation, type MutationCtx, type QueryCtx } from './_generated/server';
import { userMutation, userQuery } from './model/fn';
import { checkBuild, fail, membersOf } from './model/util';

export const NAME_MAX = 24;

/** Tidy a typed name: no control characters, single spaces, at most NAME_MAX characters. */
export function cleanName(raw: string): string {
	const tidy = raw
		.replace(/\s+/g, ' ')
		.replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069]/gu, '')
		.trim();
	return [...tidy].slice(0, NAME_MAX).join('').trim();
}

const vGoogleMethod = v.object({ name: v.literal('google'), profile: vGoogleProfile });

const displayName = (p: { name?: string; email?: string }) =>
	cleanName(p.name ?? p.email?.split('@')[0] ?? '') || 'Player';

export const createFromGoogle = internalMutation({
	args: { method: vGoogleMethod },
	handler: async (ctx, { method }) => {
		return await ctx.db.insert('users', {
			name: displayName(method.profile),
			avatar: method.profile.picture,
			email: method.profile.email,
			needsName: true,
			lifetimeNet: 0,
			joinAttempts: []
		});
	}
});

export const onGoogleSignIn = internalMutation({
	args: { method: vGoogleMethod, userId: v.id('users') },
	handler: async (ctx, { method, userId }) => {
		await ctx.db.patch(userId, { avatar: method.profile.picture });
		return null;
	}
});

export const createForTest = internalMutation({
	args: { name: v.string() },
	handler: async (ctx, { name }) =>
		await ctx.db.insert('users', { name, lifetimeNet: 0, joinAttempts: [] })
});

async function gameSummary(ctx: QueryCtx, row: Doc<'results'>) {
	const rows = await ctx.db
		.query('results')
		.withIndex('by_game', (q) => q.eq('gameId', row.gameId))
		.collect();
	const others = rows.filter((r) => r.userId !== null && r.userId !== row.userId);
	const dealer = rows.find((r) => r.userId === null);
	const players = [];
	for (const r of others.slice(0, 4)) {
		const user = await ctx.db.get(r.userId!);
		players.push({ userId: r.userId!, name: user?.name ?? r.name, avatar: user?.avatar ?? null });
	}
	return {
		gameId: row.gameId,
		code: row.code ?? (await ctx.db.get(row.roomId))?.code ?? null,
		endedAt: row.endedAt,
		net: row.net,
		place:
			1 + others.filter((r) => r.net > row.net).length + (dealer && dealer.net > row.net ? 1 : 0),
		field: others.length + 1 + (dealer ? 1 : 0),
		players,
		others: others.length
	};
}

const me_ = userQuery({}, async (ctx, userId) => {
	const user = await ctx.db.get(userId);
	if (!user) return null;
	const memberships = await ctx.db
		.query('members')
		.withIndex('by_user', (q) => q.eq('userId', userId))
		.order('desc')
		.take(5);
	let table = null;
	for (const m of memberships) {
		const room = await ctx.db.get(m.roomId);
		if (!room) continue;
		const seated = (await membersOf(ctx, room._id)).filter((x) => x.seat !== null);
		table = {
			roomId: room._id,
			code: room.code,
			status: room.status,
			players: seated
				.slice(0, 5)
				.map((x) => ({ userId: x.userId, name: x.name, avatar: x.avatar ?? null })),
			seated: seated.length
		};
		break;
	}
	const games = await ctx.db
		.query('results')
		.withIndex('by_user', (q) => q.eq('userId', userId))
		.order('desc')
		.take(500);
	const recent = [];
	for (const g of games.slice(0, 3)) recent.push(await gameSummary(ctx, g));
	return {
		userId,
		name: user.name,
		avatar: user.avatar ?? null,
		chipsNet: games.reduce((sum, g) => sum + g.net, 0),
		gamesPlayed: games.length,
		table,
		recent
	};
});
export const me = me_.pub;
export const meAsUser = me_.asUser;

/** Who still has to pick a name: new accounts, right after they first sign in. */
const welcome_ = userQuery({}, async (ctx, userId) => {
	const user = await ctx.db.get(userId);
	if (!user?.needsName) return null;
	return { userId, name: user.name, avatar: user.avatar ?? null };
});
export const welcome = welcome_.pub;
export const welcomeAsUser = welcome_.asUser;

const history_ = userQuery({}, async (ctx, userId) => {
	const rows = await ctx.db
		.query('results')
		.withIndex('by_user', (q) => q.eq('userId', userId))
		.order('desc')
		.take(100);
	const games = [];
	for (const r of rows) games.push(await gameSummary(ctx, r));
	return games;
});
export const history = history_.pub;

const game_ = userQuery({ gameId: v.id('games') }, async (ctx, userId, { gameId }) => {
	const rows = await ctx.db
		.query('results')
		.withIndex('by_game', (q) => q.eq('gameId', gameId))
		.collect();
	const mine = rows.find((r) => r.userId === userId);
	if (!mine) return null;
	const players = [];
	for (const r of rows) {
		if (r.userId === null) continue;
		const user = await ctx.db.get(r.userId);
		players.push({
			userId: r.userId,
			name: user?.name ?? r.name,
			avatar: user?.avatar ?? null,
			stack: r.finalStack,
			debt: r.debt,
			net: r.net
		});
	}
	return {
		code: mine.code ?? (await ctx.db.get(mine.roomId))?.code ?? null,
		endedAt: mine.endedAt,
		players
	};
});
export const game = game_.pub;
export const gameAsUser = game_.asUser;

export function devLoginAllowed(): boolean {
	const url = process.env.CONVEX_CLOUD_URL ?? '';
	return (
		process.env.DEV_LOGIN === '1' && /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/?$/.test(url)
	);
}

const vDevMethod = v.object({ name: v.literal('usernamePassword'), profile: v.object({}) });

export const createDevUser = internalMutation({
	args: { method: vDevMethod },
	handler: async (ctx) => {
		if (!devLoginAllowed()) throw new Error('Dev sign-in is disabled on this deployment');
		return await ctx.db.insert('users', { name: 'Dev player', lifetimeNet: 0, joinAttempts: [] });
	}
});

export const onDevSignIn = internalMutation({
	args: { method: vDevMethod, userId: v.id('users') },
	handler: async () => {
		if (!devLoginAllowed()) throw new Error('Dev sign-in is disabled on this deployment');
		return null;
	}
});

/**
 * Change your display name. Tables you sit at pick it up at once; a game
 * already running keeps the name it was dealt until it ends.
 */
async function rename(ctx: MutationCtx, userId: Id<'users'>, raw: string) {
	const name = cleanName(raw);
	if (!name) fail('NAME_EMPTY');
	await ctx.db.patch(userId, { name, needsName: undefined });
	const seats = await ctx.db
		.query('members')
		.withIndex('by_user', (q) => q.eq('userId', userId))
		.collect();
	for (const m of seats) await ctx.db.patch(m._id, { name });
	return name;
}

const setName_ = userMutation(
	{ name: v.string(), clientBuild: v.number() },
	async (ctx, userId, { name, clientBuild }) => {
		checkBuild(clientBuild);
		return await rename(ctx, userId, name);
	}
);
export const setName = setName_.pub;
export const setNameAsUser = setName_.asUser;

const setDevName_ = userMutation({ name: v.string() }, async (ctx, userId, { name }) => {
	if (!devLoginAllowed()) fail('NOT_ALLOWED');
	await rename(ctx, userId, name);
	return null;
});
export const setDevName = setDevName_.pub;
