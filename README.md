# shuffle

Card games with friends in the browser, built for phones. Version 1 is
No-Limit Texas Hold'em with house rules: real chip denominations with change,
a 5-chip ante (blinds optional), house loans from a loan-shark dealer, and
table votes instead of host powers.

- Design: [docs/designs/shuffle.md](docs/designs/shuffle.md)
- Stack: SvelteKit 3 (static SPA) + Tailwind 4 on Vercel, Convex backend,
  Convex Auth 2 with Google sign-in, pnpm.

**Privacy note:** whoever has access to the Convex dashboard can read the
database, including everyone's cards. Tell your table.

## Layout

| Path | What lives there |
| --- | --- |
| `src/lib/rules/` | Pure game rules (no Convex, no Svelte): cards, evaluator, chip bank, deck derivation, votes, the Hold'em reducer and views. Browser code may import only `src/lib/rules/client.ts`. |
| `src/convex/` | Convex schema and functions: rooms, games, votes, auth, crons. |
| `src/lib/client/` | Browser helpers: auth wrapper, commit replay, quality, errors. |
| `src/lib/ui/` | Svelte components: table, seats, cards, chips, dealer, action bar. |
| `src/routes/` | Pages: home, create, `/t/[code]` room. |
| `static/art/` | SVG art. |

## Develop

```sh
pnpm install
pnpm dev          # runs Vite and `convex dev` together
pnpm test         # rules and backend tests
pnpm check        # type check
```

To develop without a Convex account, run Convex against a local backend:

```sh
CONVEX_AGENT_MODE=anonymous pnpm exec convex dev
```

Sign-in needs a Google OAuth client (see below) even locally.

## First-time setup

1. **Convex**: `pnpm exec convex dev` and create a project. This makes a `dev`
   deployment and writes `PUBLIC_CONVEX_URL` to `.env.local`. Create the
   production deployment from the Convex dashboard. Stay on the Free plan; do
   not add a card.
2. **Google OAuth** (Google Cloud Console → APIs & Services → Credentials →
   OAuth client ID, type "Web application"). Add one client per deployment.
   Authorized redirect URI: `<deployment site URL>/oauth/google/callback`,
   where the site URL is the `.convex.site` address shown in the Convex
   dashboard.
3. **Convex environment variables** on each deployment:
   ```sh
   pnpm exec convex env set AUTH_GOOGLE_CLIENT_ID ...
   pnpm exec convex env set AUTH_GOOGLE_CLIENT_SECRET ...
   pnpm exec convex env set SITE_ORIGINS http://localhost:5173            # dev
   pnpm exec convex env set SITE_ORIGINS https://your-app.vercel.app --prod
   ```
4. **Vercel**: import the repository, framework "Other" (`vercel.json` sets
   pnpm, the build and the SPA rewrite). Set `PUBLIC_CONVEX_URL` to the prod
   deployment URL for Production.

## Release checklist

1. No game is running on `prod` (check `games` with status `playing`).
2. `pnpm test && pnpm check && pnpm build`.
3. `pnpm deploy:convex`, then let Vercel deploy the frontend.
4. If old open tabs must not talk to the new backend, bump `CLIENT_BUILD` in
   `src/lib/build.ts` and set `MIN_CLIENT_BUILD` on Convex to match.
5. On real phones (one Android, one iPhone, ideally a Moto G52): sign in,
   open a shared link after a hard refresh, play a few hands with change, a
   side pot, a loan, a vote and a refresh mid-hand.
