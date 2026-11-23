import { getAuthUserId } from '@convex-dev/auth/server';
import { ConvexError } from 'convex/values';
import type { Doc, Id } from '../_generated/dataModel';
import type { MutationCtx, QueryCtx } from '../_generated/server';

export const fail = (code: string): never => {
	throw new ConvexError({ code });
};

export async function requireUser(ctx: QueryCtx | MutationCtx): Promise<Id<'users'>> {
	const id = await getAuthUserId<'users'>(ctx);
	return id ?? fail('NOT_SIGNED_IN');
}

export async function optionalUser(ctx: QueryCtx | MutationCtx): Promise<Id<'users'> | null> {
	return await getAuthUserId<'users'>(ctx);
}

export function checkBuild(build: number) {
	const min = Number(process.env.MIN_CLIENT_BUILD ?? '0');
	if (build < min) fail('CLIENT_OUTDATED');
}

export async function getRoom(ctx: QueryCtx, roomId: Id<'rooms'>): Promise<Doc<'rooms'>> {
	return (await ctx.db.get(roomId)) ?? fail('ROOM_NOT_FOUND');
}

export async function getMember(ctx: QueryCtx, roomId: Id<'rooms'>, userId: Id<'users'>) {
	return await ctx.db
		.query('members')
		.withIndex('by_room_user', (q) => q.eq('roomId', roomId).eq('userId', userId))
		.unique();
}

export async function requireMember(
	ctx: QueryCtx,
	roomId: Id<'rooms'>,
	userId: Id<'users'>
): Promise<Doc<'members'>> {
	return (await getMember(ctx, roomId, userId)) ?? fail('NOT_A_MEMBER');
}

export async function membersOf(ctx: QueryCtx, roomId: Id<'rooms'>) {
	return await ctx.db
		.query('members')
		.withIndex('by_room', (q) => q.eq('roomId', roomId))
		.collect();
}
