import { internalMutation } from './_generated/server';
import { deleteRoom } from './model/room';

const ROOM_TTL_MS = 7 * 24 * 60 * 60 * 1000;
/** A lobby nobody has joined, sat in or readied up in for this long closes. */
export const LOBBY_TTL_MS = 2 * 60 * 60 * 1000;

/** Close lobbies that have sat quiet for two hours. Results stay. */
export const closeIdleLobbies = internalMutation({
	args: {},
	handler: async (ctx) => {
		const rooms = await ctx.db
			.query('rooms')
			.withIndex('by_status_activity', (q) =>
				q.eq('status', 'lobby').lt('lastActivityAt', Date.now() - LOBBY_TTL_MS)
			)
			.take(20);
		for (const room of rooms) await deleteRoom(ctx, room._id);
	}
});

/** Safety net: delete any room with no activity for 7 days. Results stay. */
export const pruneRooms = internalMutation({
	args: {},
	handler: async (ctx) => {
		const rooms = await ctx.db
			.query('rooms')
			.withIndex('by_activity', (q) => q.lt('lastActivityAt', Date.now() - ROOM_TTL_MS))
			.take(20);
		for (const room of rooms) await deleteRoom(ctx, room._id);
	}
});
