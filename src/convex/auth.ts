import { setupConvexAuth } from '@convex-dev/auth/server';
import { setupGoogle } from '@convex-dev/auth/methods/google/server';
import { setupUsernamePassword } from '@convex-dev/auth/methods/username-password/server';
import { components, internal } from './_generated/api';

const auth = setupConvexAuth({ component: components.auth });
export const { signOut, refreshSession, isAuthenticated } = auth;

/** Origins Google sign-in may return to, from SITE_ORIGINS (comma-separated). */
const origins = (process.env.SITE_ORIGINS ?? 'http://localhost:5173')
	.split(',')
	.map((o) => o.trim())
	.filter(Boolean);

export const { startSignInWithGoogle, completeSignInWithGoogle } = setupGoogle(auth, {
	component: components.authGoogle,
	allowedRedirectOrigins: origins
}).attachUserCallbacks({
	createUser: internal.users.createFromGoogle,
	onSignIn: internal.users.onGoogleSignIn
});

/**
 * Dev-only sign-in for local development and headless tests. Signing up or in
 * fails unless the deployment is a local backend with DEV_LOGIN=1 (see
 * users.createDevUser and users.onDevSignIn).
 */
export const { signUpWithUsernamePassword, signInWithUsernamePassword } = setupUsernamePassword(
	auth,
	{ component: components.authPassword, usernameComponent: components.authUsername }
).attachUserCallbacks({
	createUser: internal.users.createDevUser,
	onSignIn: internal.users.onDevSignIn
});
