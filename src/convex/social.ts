import { v } from 'convex/values';
import { internalMutation } from './_generated/server';
import { userMutation, userQuery } from './model/fn';
import { checkBuild, fail, getMember, requireMember } from './model/util';

export const EMOTES = [
	'laugh',
	'cry',
	'angry',
	'cool',
	'thumbs',
	'money',
	'skull',
	'clap'
] as const;
const EMOTE_GAP_MS = 2_000;

const emote_ = userMutation(
	{ roomId: v.id('rooms'), emote: v.string(), clientBuild: v.number() },
	async (ctx, userId, { roomId, emote, clientBuild }) => {
		checkBuild(clientBuild);
		if (!(EMOTES as readonly string[]).includes(emote)) fail('BAD_EMOTE');
		const me = await requireMember(ctx, roomId, userId);
		const now = Date.now();
		if (now - me.lastEmoteAt < EMOTE_GAP_MS) fail('RATE_LIMITED');
		await ctx.db.patch(me._id, { lastEmoteAt: now });
		await ctx.db.insert('emotes', { roomId, userId, emote, at: now });
		return null;
	}
);
export const emote = emote_.pub;

/** The last few emotes; the client shows only ones from the last few seconds. */
const recent_ = userQuery({ roomId: v.id('rooms') }, async (ctx, userId, { roomId }) => {
	if (!(await getMember(ctx, roomId, userId))) return [];
	const rows = await ctx.db
		.query('emotes')
		.withIndex('by_room_at', (q) => q.eq('roomId', roomId))
		.order('desc')
		.take(10);
	return rows.map((r) => ({ id: r._id, userId: r.userId, emote: r.emote, at: r.at }));
});
export const recentEmotes = recent_.pub;

export const pruneEmotes = internalMutation({
	args: {},
	handler: async (ctx) => {
		const cutoff = Date.now() - 60 * 60 * 1000;
		const old = await ctx.db
			.query('emotes')
			.filter((q) => q.lt(q.field('at'), cutoff))
			.take(500);
		for (const row of old) await ctx.db.delete(row._id);
	}
});
