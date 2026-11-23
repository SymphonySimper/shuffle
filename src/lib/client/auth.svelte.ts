/**
 * Convex Auth 2.x in a static Svelte app: an AuthClient in SPA mode holds the
 * tokens in localStorage and hands Convex an access token. Google sign-in goes
 * to Google and comes back to the page it started on with a one-time code.
 */
import { AuthClient, defaultStorage } from '@convex-dev/auth/browser';
import type { ConvexClient } from 'convex/browser';
import { api } from '#convex/_generated/api.js';

const CODE_PARAM = 'convexAuthCode';
const ERROR_PARAM = 'convexAuthError';
const STATE_KEY = 'shuffle:oauthState';

export function createAuth(convex: ConvexClient, url: string) {
	const state = $state({ isLoading: true, isAuthenticated: false, error: null as string | null });
	const client = new AuthClient({
		mode: 'spa',
		storage: defaultStorage(),
		storageNamespace: url,
		authApi: {
			refreshSession: (refreshToken) => convex.mutation(api.auth.refreshSession, { refreshToken }),
			signOut: async (refreshToken) => {
				await convex.mutation(api.auth.signOut, { refreshToken });
			}
		}
	});
	const sync = () => {
		const snap = client.getSnapshot();
		state.isLoading = snap.isLoading;
		state.isAuthenticated = snap.isAuthenticated;
	};
	client.subscribe(sync);

	async function redeemCallback() {
		const params = new URL(location.href).searchParams;
		const code = params.get(CODE_PARAM);
		const error = params.get(ERROR_PARAM);
		if (!code && !error) return;
		const clean = new URL(location.href);
		clean.searchParams.delete(CODE_PARAM);
		clean.searchParams.delete(ERROR_PARAM);
		history.replaceState(history.state, '', clean);
		const flowState = sessionStorage.getItem(STATE_KEY);
		sessionStorage.removeItem(STATE_KEY);
		if (error || !code || !flowState) {
			state.error =
				error === 'access_denied' ? 'Sign-in was cancelled.' : 'Sign-in failed. Try again.';
			return;
		}
		await client.withSignInPending(async () => {
			const result = await convex.mutation(api.auth.completeSignInWithGoogle, {
				code,
				state: flowState
			});
			if (result.status === 'complete' && result.tokens) await client.setSession(result.tokens);
			else state.error = 'That sign-in link expired. Try again.';
		});
	}

	const ready = (async () => {
		await client.init();
		try {
			await redeemCallback();
		} catch {
			state.error = 'Sign-in failed. Try again.';
		}
		sync();
	})();

	return {
		get isLoading() {
			return state.isLoading;
		},
		get isAuthenticated() {
			return state.isAuthenticated;
		},
		get error() {
			return state.error;
		},
		ready,
		fetchAccessToken: client.fetchAccessToken,
		async signInWithGoogle() {
			state.error = null;
			const { redirect, state: flowState } = await convex.mutation(api.auth.startSignInWithGoogle, {
				redirectTo: location.href
			});
			sessionStorage.setItem(STATE_KEY, flowState);
			location.href = redirect;
		},
		signOut: () => client.signOut()
	};
}

export type Auth = ReturnType<typeof createAuth>;
