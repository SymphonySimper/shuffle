/**
 * Convex Auth 2.x in a static Svelte app: an AuthClient in SPA mode holds the
 * tokens in localStorage and hands Convex an access token. Google sign-in goes
 * to Google and comes back to the page it started on with a one-time code.
 */
import { AuthClient, defaultStorage } from '@convex-dev/auth/browser';
import { ConvexHttpClient, type ConvexClient } from 'convex/browser';
import { api } from '#convex/_generated/api.js';

const CODE_PARAM = 'convexAuthCode';
const ERROR_PARAM = 'convexAuthError';
const STATE_KEY = 'shuffle:oauthState';

export function createAuth(convex: ConvexClient, url: string) {
	const state = $state({
		isLoading: true,
		isAuthenticated: false,
		starting: false,
		error: null as string | null
	});
	// Refreshing must not go through `convex`: while the access token is being
	// refreshed, Convex pauses that connection until it gets the new token, so a
	// refresh sent over it would wait for itself forever (the page stays on
	// "Shuffling…"). A separate HTTP client has no such wait.
	const http = new ConvexHttpClient(url);
	const client = new AuthClient({
		mode: 'spa',
		storage: defaultStorage(),
		storageNamespace: url,
		authApi: {
			refreshSession: (refreshToken) => http.mutation(api.auth.refreshSession, { refreshToken }),
			signOut: async (refreshToken) => {
				await http.mutation(api.auth.signOut, { refreshToken });
			}
		}
	});
	const sync = () => {
		const snap = client.getSnapshot();
		state.isLoading = snap.isLoading;
		state.isAuthenticated = snap.isAuthenticated;
	};
	client.subscribe(sync);
	// Going back from Google restores this page from the back-forward cache.
	addEventListener('pageshow', (e) => {
		if (e.persisted) state.starting = false;
	});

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
			else state.error = "Sign-in didn't finish. Try again.";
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
		/** True from the click until the browser leaves for Google. */
		get starting() {
			return state.starting;
		},
		ready,
		fetchAccessToken: client.fetchAccessToken,
		/** A second flow would overwrite the first one's state, so only one may start. */
		async signInWithGoogle() {
			if (state.starting) return;
			state.starting = true;
			state.error = null;
			try {
				const { redirect, state: flowState } = await convex.mutation(
					api.auth.startSignInWithGoogle,
					{ redirectTo: location.href }
				);
				sessionStorage.setItem(STATE_KEY, flowState);
				location.href = redirect;
			} catch {
				state.starting = false;
				state.error = 'Could not reach Google. Try again.';
			}
		},
		signOut: () => client.signOut(),
		/** Dev builds against a local backend only (the server refuses otherwise). */
		devLoginEnabled: import.meta.env.DEV && /^https?:\/\/(127\.0\.0\.1|localhost)/.test(url),
		async devSignIn(name: string) {
			state.error = null;
			const username =
				name
					.trim()
					.toLowerCase()
					.replace(/[^a-z0-9_]/g, '')
					.slice(0, 20) || 'player';
			const creds = { username, password: `dev-only-${username}-pw` };
			const signIn = await convex.mutation(api.auth.signInWithUsernamePassword, creds);
			const r =
				signIn.status === 'complete'
					? signIn
					: await convex.mutation(api.auth.signUpWithUsernamePassword, creds);
			if (r.status !== 'complete' || !r.tokens) {
				state.error = 'Dev sign-in failed. Is DEV_LOGIN=1 set on the local backend?';
				return;
			}
			await client.setSession(r.tokens);
			await convex.mutation(api.users.setDevName, { name: name.trim() || username });
		}
	};
}

export type Auth = ReturnType<typeof createAuth>;
