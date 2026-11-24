import type { Id } from '../_generated/dataModel';
import type { MutationCtx } from '../_generated/server';

/** Delete a room with its members, views, games and secret. Results stay. */
export async function deleteRoom(ctx: MutationCtx, roomId: Id<'rooms'>) {
	for (const table of ['members', 'tableViews', 'roomSecrets'] as const)
		for (const row of await ctx.db
			.query(table)
			.withIndex('by_room', (q) => q.eq('roomId', roomId))
			.collect())
			await ctx.db.delete(row._id);
	const games = await ctx.db
		.query('games')
		.withIndex('by_room', (q) => q.eq('roomId', roomId))
		.collect();
	for (const g of games) {
		for (const sv of await ctx.db
			.query('seatViews')
			.withIndex('by_game', (q) => q.eq('gameId', g._id))
			.collect())
			await ctx.db.delete(sv._id);
		await ctx.db.delete(g._id);
	}
	await ctx.db.delete(roomId);
}
