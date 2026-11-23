import { internalMutation } from './_generated/server';

const ROOM_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/** Delete rooms with no activity for 7 days, with their members, views and secrets. Results stay. */
export const pruneRooms = internalMutation({
	args: {},
	handler: async (ctx) => {
		const cutoff = Date.now() - ROOM_TTL_MS;
		const rooms = await ctx.db
			.query('rooms')
			.withIndex('by_activity', (q) => q.lt('lastActivityAt', cutoff))
			.take(20);
		for (const room of rooms) {
			const byRoom = (table: 'members' | 'tableViews' | 'roomSecrets') =>
				ctx.db
					.query(table)
					.withIndex('by_room', (q) => q.eq('roomId', room._id))
					.collect();
			for (const t of ['members', 'tableViews', 'roomSecrets'] as const)
				for (const row of await byRoom(t)) await ctx.db.delete(row._id);
			const games = await ctx.db
				.query('games')
				.withIndex('by_room', (q) => q.eq('roomId', room._id))
				.collect();
			for (const g of games) {
				for (const sv of await ctx.db
					.query('seatViews')
					.withIndex('by_game', (q) => q.eq('gameId', g._id))
					.collect())
					await ctx.db.delete(sv._id);
				await ctx.db.delete(g._id);
			}
			await ctx.db.delete(room._id);
		}
	}
});
