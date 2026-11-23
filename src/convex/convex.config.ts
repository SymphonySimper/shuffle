import { defineApp } from 'convex/server';
import { v } from 'convex/values';
import auth from '@convex-dev/auth/convex.config';
import authGoogle from '@convex-dev/auth/components/google/convex.config';
import authPassword from '@convex-dev/auth/components/password/convex.config';
import authUsername from '@convex-dev/auth/components/username/convex.config';

const app = defineApp({
	env: {
		AUTH_GOOGLE_CLIENT_ID: v.string(),
		AUTH_GOOGLE_CLIENT_SECRET: v.string()
	}
});

// The core auth component must be mounted as `auth` (no name option).
app.use(auth);
app.use(authGoogle, {
	httpPrefix: '/oauth/google',
	env: {
		CLIENT_ID: app.env.AUTH_GOOGLE_CLIENT_ID,
		CLIENT_SECRET: app.env.AUTH_GOOGLE_CLIENT_SECRET
	}
});

// Dev-only sign-in (username + password). Its user callbacks refuse to run
// unless DEV_LOGIN=1 is set and the deployment is a local backend.
app.use(authPassword);
app.use(authUsername);

export default app;
