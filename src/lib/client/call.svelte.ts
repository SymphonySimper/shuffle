import type { FunctionArgs, FunctionReference, FunctionReturnType } from 'convex/server';
import { getConvexClient } from 'convex-svelte';
import { CLIENT_BUILD } from '#lib/build.ts';
import { errorCode, errorMessage } from './errors';
import { play } from './sound.svelte';
import { toast } from './toast.svelte';

export const outdated = $state({ value: false });

/** Run a mutation with the client build number; show friendly errors. Returns null on failure. */
export async function call<M extends FunctionReference<'mutation'>>(
	fn: M,
	args: Omit<FunctionArgs<M>, 'clientBuild'>
): Promise<FunctionReturnType<M> | null> {
	try {
		return await getConvexClient().mutation(fn, {
			...args,
			clientBuild: CLIENT_BUILD
		} as FunctionArgs<M>);
	} catch (e) {
		if (errorCode(e) === 'CLIENT_OUTDATED') outdated.value = true;
		else {
			play('error', { volume: 0.4 });
			toast(errorMessage(e));
		}
		return null;
	}
}
