'use node';
import { randomBytes } from 'node:crypto';
import { v } from 'convex/values';
import { internal } from './_generated/api';
import { internalAction } from './_generated/server';

/** Draw a room's 32-byte shuffle seed from the operating system's CSPRNG. */
export const generate = internalAction({
	args: { roomId: v.id('rooms') },
	handler: async (ctx, { roomId }) => {
		const seed = randomBytes(32).toString('hex');
		await ctx.runMutation(internal.rooms.storeSeed, { roomId, seed });
	}
});
