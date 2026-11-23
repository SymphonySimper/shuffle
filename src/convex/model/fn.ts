/**
 * Builders for functions that act on behalf of the signed-in user. Each makes a
 * public function (identity from the auth token, never from an argument) and
 * an internal twin taking `asUser`, which tests and server code use. Internal
 * functions cannot be called from a browser.
 */
import { v, type ObjectType, type PropertyValidators } from 'convex/values';
import type { Id } from '../_generated/dataModel';
import {
	internalMutation,
	internalQuery,
	mutation,
	query,
	type MutationCtx,
	type QueryCtx
} from '../_generated/server';
import { optionalUser, requireUser } from './util';

export function userMutation<A extends PropertyValidators, R>(
	args: A,
	handler: (ctx: MutationCtx, userId: Id<'users'>, a: ObjectType<A>) => Promise<R>
) {
	return {
		pub: mutation({
			args,
			handler: async (ctx, a: ObjectType<A>) => handler(ctx, await requireUser(ctx), a)
		}),
		asUser: internalMutation({
			args: { ...args, asUser: v.id('users') },
			handler: async (ctx, a) => {
				const { asUser, ...rest } = a as unknown as ObjectType<A> & { asUser: Id<'users'> };
				return handler(ctx, asUser, rest as unknown as ObjectType<A>);
			}
		})
	};
}

/** Queries return null for signed-out callers instead of throwing, so pages can render. */
export function userQuery<A extends PropertyValidators, R>(
	args: A,
	handler: (ctx: QueryCtx, userId: Id<'users'>, a: ObjectType<A>) => Promise<R>
) {
	return {
		pub: query({
			args,
			handler: async (ctx, a: ObjectType<A>) => {
				const userId = await optionalUser(ctx);
				return userId ? handler(ctx, userId, a) : null;
			}
		}),
		asUser: internalQuery({
			args: { ...args, asUser: v.id('users') },
			handler: async (ctx, a) => {
				const { asUser, ...rest } = a as unknown as ObjectType<A> & { asUser: Id<'users'> };
				return handler(ctx, asUser, rest as unknown as ObjectType<A>);
			}
		})
	};
}
