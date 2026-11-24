import { vGoogleProfile } from '@convex-dev/auth/methods/google/server';
import { v } from 'convex/values';
import { internalMutation } from './_generated/server';
import { userMutation, userQuery } from './model/fn';
import { fail, membersOf } from './model/util';

const vGoogleMethod = v.object({ name: v.literal('google'), profile: vGoogleProfile });

const displayName = (p: { name?: string; email?: string }) =>
	(p.name ?? p.email?.split('@')[0] ?? 'Player').slice(0, 24);

export const createFromGoogle = internalMutation({
	args: { method: vGoogleMethod },
	handler: async (ctx, { method }) => {
		return await ctx.db.insert('users', {
			name: displayName(method.profile),
			avatar: method.profile.picture,
			email: method.profile.email,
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

/** Test helper: create a user without Google. Internal only. */
export const createForTest = internalMutation({
	args: { name: v.string() },
	handler: async (ctx, { name }) =>
		await ctx.db.insert('users', { name, lifetimeNet: 0, joinAttempts: [] })
});

const me_ = userQuery({}, async (ctx, userId) => {
	const user = await ctx.db.get(userId);
	if (!user) return null;
	const memberships = await ctx.db
		.query('members')
		.withIndex('by_user', (q) => q.eq('userId', userId))
		.collect();
	const rooms = [];
	for (const m of memberships.slice(-10)) {
		const room = await ctx.db.get(m.roomId);
		if (!room) continue;
		const seated = (await membersOf(ctx, room._id)).filter((x) => x.seat !== null);
		rooms.push({
			roomId: room._id,
			code: room.code,
			status: room.status,
			/** Up to five seated players, for the avatars on the home screen. */
			players: seated
				.slice(0, 5)
				.map((x) => ({ userId: x.userId, name: x.name, avatar: x.avatar ?? null })),
			seated: seated.length
		});
	}
	const games = await ctx.db
		.query('results')
		.withIndex('by_user', (q) => q.eq('userId', userId))
		.take(500);
	return {
		userId,
		name: user.name,
		avatar: user.avatar ?? null,
		/** Chips won or lost over every finished game (plain chips, for people). */
		chipsNet: games.reduce((sum, g) => sum + g.net, 0),
		gamesPlayed: games.length,
		rooms
	};
});
export const me = me_.pub;

/** Dev sign-in works only on a local backend (loopback URL) with DEV_LOGIN=1. */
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

/** Dev sign-in has no profile, so the client sets the display name right after. */
const setDevName_ = userMutation({ name: v.string() }, async (ctx, userId, { name }) => {
	if (!devLoginAllowed()) fail('NOT_ALLOWED');
	await ctx.db.patch(userId, { name: name.slice(0, 24) });
	return null;
});
export const setDevName = setDevName_.pub;
