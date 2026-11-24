import { internalMutation } from './_generated/server';
import { deleteRoom } from './model/room';

const ROOM_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const LOBBY_TTL_MS = 2 * 60 * 60 * 1000;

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
