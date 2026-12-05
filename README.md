# shuffle

Card games with friends in the browser, built for phones. Version 1 is
No-Limit Texas Hold'em with house rules: real chip denominations with change,
a 5-chip ante (blinds optional), house loans from a loan-shark dealer, and
table votes instead of host powers (the host only deals the first hand).
Pile-Up is a no-mercy shedding game, and Peek a memory game: four cards face
down, swap and peek, knock, lowest total wins the round.

- Design: [docs/designs/shuffle.md](docs/designs/shuffle.md)
- Stack: SvelteKit 3 (static SPA) on Vercel, Convex backend,
  Convex Auth 2 with Google sign-in, pnpm.

**Privacy note:** whoever has access to the Convex dashboard can read the
database, including everyone's cards. Tell your table.

## Layout

| Path              | What lives there                                                                                                                                                                                                     |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/lib/rules/`  | Pure game rules (no Convex, no Svelte): cards, evaluator, chip bank, deck derivation, votes, the Hold'em reducer and views. Browser code may import only `src/lib/rules/client.ts`.                                  |
| `src/convex/`     | Convex schema and functions: rooms, games, votes, auth, crons.                                                                                                                                                       |
| `src/lib/client/` | Browser helpers: auth wrapper, commit replay, quality, errors.                                                                                                                                                       |
| `src/lib/ui/`     | Svelte components. `kit/` holds the shared pieces (sheets, buttons, icons), `home/` the home screen's parts, `table/` the poker table: `stage` (where things sit), `chipMoves`, `dealing`, `flights`, and its parts. |
| `src/routes/`     | Pages: home, create, `/t/[code]` room.                                                                                                                                                                               |
| `static/`         | Baked textures (`art/`, CC0 from ambientCG), sound effects (`sfx/`, CC0 from Kenney's Casino Audio and Interface Sounds) and the Lilita One / Nunito fonts (OFL, licences beside them).                              |
| `e2e/`            | Headless Chromium smoke test.                                                                                                                                                                                        |

## Develop

Tasks live in the [justfile](justfile) (`just` lists them).

```sh
just install
just dev-local    # Vite + a local Convex backend, no account needed; dev sign-in on
just e2e          # headless Chromium smoke test (needs `just dev-local` running)
just sizes        # screenshot the dev pages at every size in e2e/devices.ts
just games        # play 2, 4 and 6 player games on mixed devices, checking every screen
just pile         # the same for Pile-Up
just peek         # the same for Peek
just gpu          # composited layers per screen; PHONE=1 measures fps on an adb-attached phone
just test         # rules and backend tests (property tests play a quick sample)
just test-deep    # the same with the full property-test counts (DEEP=1)
just check        # type check
just ci           # check + test-deep + build
just dev          # Vite + your cloud Convex dev deployment (needs `convex login`)
```

`just dev-local` sets `DEV_LOGIN=1` on the local backend, so the home page and
room links show a "Local dev sign-in" box: type any name to get a player. It
works only against a local backend; cloud deployments refuse it. Open several
browser profiles (or private windows) to seat several players. The headless
test plays three players (a phone, a 320 px phone, a tablet) through a hand,
checks thrown chips (no more than you own, none left behind by a quick
CHECK), votes the game over from the smallest phone and saves screenshots to
`e2e/shots/`.

## First-time setup

1. **Convex**: create a project in the Convex dashboard (region: Europe,
   Ireland). Stay on the Free plan; do not add a card. From the Production
   deployment's settings, note the `.convex.cloud` URL, the `.convex.site` URL
   and a production deploy key. Local development needs none of this
   (`just dev-local`).
2. **Google OAuth** (Google Cloud Console → Google Auth Platform): an External
   app, published to production; it asks only for `openid email profile`, so
   no review or user cap applies. Branding needs a homepage, the `/privacy`
   page and the site's domain under authorized domains. Create a "Web
   application" client with the redirect URI
   `https://<prod>.convex.site/oauth/google/callback`.
3. **`.env.prod`** (git-ignored): fill in the template from `.env.example`,
   then `just convex-env`. It pushes the variables to the production
   deployment. Rerun it after rotating a secret, before the release that
   needs a new one.
4. **Vercel**: import the repository; Vercel detects SvelteKit and pnpm.
   Before the first build, set `CONVEX_DEPLOY_KEY` to the production deploy
   key, for the Production environment only. `vercel.json`'s build command
   runs `convex deploy`, which builds the site with `PUBLIC_CONVEX_URL` set
   to that deployment, then pushes the backend; if either fails, the build
   fails and the live site and backend stay as they were. Add the custom
   domain. Set the production branch to
   `release` (Settings → Environments → Production); `vercel.json` turns off
   deployments for every other branch, so there are no preview builds. To go
   back, use Instant Rollback: Redeploy rebuilds that commit and pushes its
   backend to Convex too. The
   only public address is the custom domain: keep Deployment Protection on
   "Standard" so the generated `*.vercel.app` URLs need a Vercel login. Never
   set `DEV_LOGIN` on a cloud Convex deployment (it is refused there anyway).

## Release checklist

1. No game is running on `prod` (check `games` with status `playing`).
2. `just ci`, and `just e2e`, `just games`, `just pile` and `just peek` against `just dev-local`.
3. `just release` from an up-to-date `main`: it runs `just ci`, then
   fast-forwards `release`, the only branch Vercel builds. Vercel deploys
   Convex and the site from it; watch the build there.
4. If old open tabs must not talk to the new backend, bump `CLIENT_BUILD` in
   `src/lib/build.ts` and set `MIN_CLIENT_BUILD` on Convex to match.
5. On real devices (an older budget Android, an iPhone, and a tablet or
   laptop if one is handy): sign in,
   open a shared link after a hard refresh, play a few hands with change, a
   side pot, a loan, a vote and a refresh mid-hand.

## License

Code: [MIT](LICENSE). Fonts: SIL Open Font License 1.1 (`static/fonts/OFL-*.txt`).
Textures and sound effects: CC0.
