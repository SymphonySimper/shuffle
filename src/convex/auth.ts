import { setupConvexAuth } from '@convex-dev/auth/server';
import { setupGoogle } from '@convex-dev/auth/methods/google/server';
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
