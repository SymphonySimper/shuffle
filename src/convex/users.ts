import { vGoogleProfile } from '@convex-dev/auth/methods/google/server';
import { v } from 'convex/values';
import { internalMutation } from './_generated/server';
import { userQuery } from './model/fn';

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
		if (room) rooms.push({ roomId: room._id, code: room.code, status: room.status });
	}
	return { userId, name: user.name, avatar: user.avatar ?? null, rooms };
});
export const me = me_.pub;
