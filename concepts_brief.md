# shuffle: private multiplayer card games for a friend group

* **Author:** SymphonySimper
* **Date:** 2026-11-22

## Overview

shuffle is a private website where a group of friends (usually about 7 online, never more than about 20 across the service) play card games in the browser, mostly on phones. One person creates a room and shares a short code or link, and the others join. There is no public matchmaking and no real money.

The first game is No-Limit Texas Hold'em with up to 8 seats, drawn in 2D on a dim bar-table look with painted perspective. The server (Convex) holds all game state. It shuffles, deals, validates every action, decides winners, and sends each player only their own hidden cards. Game rules are pure TypeScript functions (state + action -> new state). Effect is used on the server only. The client is SvelteKit (Svelte 5), TypeScript and Tailwind CSS. Sign-in is Google only. The whole system must run smoothly on a Moto G52 and stay on free tiers with spend near $0.

Poker-specific choices: real chip denominations (default 4 each of 5, 10, 25, 50) with the dealer making change; a 5-chip ante each hand by default, with blinds as a room option; house loans capped by lifetime earnings with a floor of half a starting stack; CS2-style majority voting to kick, skip a turn or end the game; automatic end after 2 hours with no game action; and tiered animations for key moments. Rooms, table layout, dealer, emotes, session restore, voting and the rules panel are meant to be reused by a later shedding game (inspired by Uno) in classic, harsh-stacking and two-sided-deck modes.

## Analysis

### Reviewer status

| Reviewer | Role title | Status |
| --- | --- | --- |
| `egm-design` | Skeptical Architect Brainstormer | completed |
| `egm-codebase-details` | Ecosystem Reuse & Technical Accuracy Brainstormer | completed |
| `egm-zoom-out` | Contrarian / YAGNI Brainstormer | completed |
| `egm-comprehension` | Naive Reader & UX Ergonomics Brainstormer | completed |
| `egm-implementation-readiness` | Implementation Readiness Brainstormer | completed |
| `egm-structural` | Long-Term Maintenance & Structure Brainstormer | completed |
| `egm-inventive-catalyst` | Inventive Catalyst Brainstormer | completed |

No reviewer could browse the web. Every Convex quota figure, library maturity claim and runtime behaviour below is from the reviewers' own knowledge and is marked **(verify)** where it matters. Check them against current documentation before deciding anything on them.

### Main conclusion

The concept is not ready to design in detail. Seven issues block it. Four are rules nobody has written down yet: the game lifecycle, the voting and idle behaviour, the betting rules without blinds, and how chip denominations behave in pots. The other three are structural risks that are expensive to change later: how hidden cards are stored, who is allowed in, and whether the free-tier quota survives normal use. All seven reviewers raised at least one of these independently.

There is also a disagreement about scope. The zoom-out reviewer argues that real denominations, house loans, voting cooldowns, Effect, the dealer character, emotes and a generic multi-game framework should all be cut from v1, and that the group should try PokerNow before building poker at all. The other reviewers keep most of these features but restructure them so they cost less. Both positions are listed below; the author has to choose.

### Status after author rounds 2–4

The findings below are from the first Goldfish round. The author has since answered most of the concept-level questions (decisions 10–24 under Key Decisions). The author kept real denominations, house loans, Effect on the server, the dealer character and emotes, so the zoom-out reviewer's scope cut was not taken; the cost-reducing restructures from the other reviewers were taken instead (rules in totals plus a chip bank, chip picking on the phone, online-only voting).

| Blocker | Status | What is left for the design stage |
| --- | --- | --- |
| B1 Hidden cards | Direction agreed: deck in a server-only table, each seat gets its own private query. | Exact table layout and leak tests. |
| B2 Who is allowed in | Resolved by author: no gate; strangers can join by code or link; kick by vote; room lock (creator before start, vote otherwise). | In-app browser "open in your browser" prompt. |
| B3 Stalled tables | Resolved by author: online-only voters, 60-second timeout, at least two yes votes, ties fail, skip = check or fold, sit-out, poke. | Cooldown lengths. |
| B4 Lifecycle and terms | Partly: mid-game joiners spectate until the next hand. | Glossary; who starts games and hands; mid-hand end; rejoin. |
| B5 Chip denominations | Mostly resolved: totals plus chip bank; odd chips roll forward or go to the dealer; staging tray for raise or overpay. | Change-making when the pot lacks small chips. |
| B6 Betting without blinds | Partly: minimum bet 5; first to act is left of the dealer button. | Minimum raise; short ante; ante plus blinds; showdown order. |
| B7 Free-tier quota | Partly: about 2 sessions a month (at most 4–5), $5 ceiling, quota-saving practices adopted. | Verify Convex limits and billing; write the per-session budget. |

### Blockers

**B1. Hidden cards are protected by a promise, not by the data layout.**
Raised by: design, codebase-details, structural, implementation-readiness, inventive-catalyst.
- Convex sends a client exactly what a query function returns. Nothing is filtered automatically.
- The obvious layout puts the deck, every hand and the public state in one game document, with each query trimming what the viewer should not see. One query that returns the whole document leaks every hand and the deck order. One query that takes `userId` as an argument, instead of reading it from `ctx.auth`, lets any player read another's hand.
- That layout also costs bandwidth: every public query re-reads the full deck on every update (see B7).
- Recommendation: split storage into three levels in separate tables.
  - Server-only secrets (deck order, burn cards, random seed), read only by internal functions.
  - One small public view per game.
  - One private view per seat, indexed by game and user, checked against `ctx.auth`.
- Each game supplies one `viewFor(state, viewer)` function, which is the only place hidden information is filtered. Write the views when state changes, not when they are read.
- Add tests that check no client-facing query returns cards other than the board, the viewer's own cards and cards revealed at showdown. The `convex-helpers` row-level-security wrappers can be added as a second guard. Never log the deck; dashboard logs keep it.
- State openly to the group that whoever has access to the Convex dashboard (likely the author, who also plays) can read every hand.

**B2. "Google sign-in only" does not make the site private.**
Raised by: design, codebase-details, structural, implementation-readiness, inventive-catalyst.
- Any Google account can sign in. Short, easy-to-type room codes are also easy to guess. Convex public functions can be called by anyone who knows the deployment URL.
- Each stranger who signs in also uses free-tier quota.
- Google blocks OAuth inside in-app browsers (`disallowed_useragent`). Links shared in WhatsApp or Instagram open in those browsers, so friends tapping a link may not be able to sign in.
- Recommendation: add a membership gate checked in every public function through one shared wrapper (`customQuery` / `customMutation` from `convex-helpers`), not by discipline in each function. Two options were raised:
  - An email allowlist in a table or environment variable.
  - Invite-based membership: a new account becomes a member only by arriving through an invite token from an existing member. This avoids maintaining a list but needs a way to add the first member and remove members.
- Optionally keep the Google OAuth app in "Testing" mode with listed test users as an outer gate (verify whether its short refresh-token lifetime affects the chosen auth library).
- Detect in-app browsers and show an "Open in Chrome" link.

**B3. A table can stall for good: the game waits forever, and the vote that should fix this can fail by design.**
Raised by: comprehension, implementation-readiness, structural, inventive-catalyst, design, zoom-out.
- Players are mostly on phones. Screens lock, apps are switched and tabs are killed, so the no-timer turn will stall the table several times a night.
- The only remedy is a vote, and not voting counts as no. Worked example: 7 seated, 3 disconnected, the target is one of the 3. Eligible voters = 6, so 4 yes votes are needed, but only 3 people are present. The vote cannot pass. The table waits for the 2-hour auto-end.
- With 2 players, one eligible voter decides every vote alone.
- "Skip a player's turn" has no defined meaning in poker (check? fold? for one action or the whole hand?). An idle player acts several times per hand, so the table would have to vote again on every betting round.
- It is not defined what counts as a "game action" for the 2-hour timer: whether votes, emotes or reconnects reset it.
- Recommendations (pick one combination):
  - Define eligible voters as seated players who are connected when the vote starts, excluding the target, and freeze that list for the life of the vote.
  - Define skip as "check if free, otherwise fold".
  - Add a "sit out" state the player sets themselves or that a vote sets. A sat-out player is dealt out until they return.
  - Add pre-action toggles chosen by the player ("Check/Fold", "Call any", "Fold"). The server applies them when the turn arrives. This keeps the author's rule that the server never acts on a player's behalf without their choice.
  - Add a "poke" button that notifies the blocking player.
  - Optionally add a turn-timer room setting with "never" as the default. The zoom-out reviewer argues a timer (for example 60 seconds, then check or fold) should replace skip voting entirely.
  - Define "game action" as an explicit list. Recommended: only state-machine actions count, not emotes or votes.
- Show the stall on screen: "Waiting for <name>, 4m 12s", a disconnected badge on the seat, and a one-tap "vote to skip" after a threshold.

**B4. The game lifecycle and its terms are undefined.**
Raised by: comprehension, structural, implementation-readiness, design.
- The concept uses room, table, game, hand, round and session without defining them. "Round" in poker usually means a betting round, not a hand. The history schema, loan scope, the 2-hour timer and the "end game" vote all depend on these meanings.
- The host only chooses settings, so nobody is named as the one who starts the first hand or the next game.
- House loans mean nobody is ever eliminated, which conflicts with a "bust-out" animation unless bust-out means "hit zero and borrowed".
- Undefined: who wins and what the result screen shows; what happens to chips in the pot when a vote or the auto-end ends the game mid-hand; whether a kicked player can rejoin and what happens to their stack and debt; whether players can join mid-game; what a ninth joiner sees; minimum players to deal; how the dealer button moves past empty seats; which tab acts when one account has two open.
- Recommendations:
  - A glossary. Room = lobby, code and settings. Game = one session with persistent chips, ending in a result. Hand = one deal to showdown. Betting round = preflop, flop, turn or river.
  - A state machine for room and game (for example `lobby -> in_hand -> between_hands -> ended`) listing every transition and what triggers it. Suggested start rule: auto-start when at least 2 seated players tap "ready".
  - One `settleGame` path used by vote-end, auto-end and normal end, run in a single mutation. Mid-hand end voids the hand and refunds what each player put in.
  - Kick = fold the current hand, forfeit committed chips, per-room ban or rejoin cooldown.
  - Mid-hand joiners sit in from the next hand. Players beyond 8 become spectators or see "table full".

**B5. Real chip denominations are under-specified and are the most likely source of rule bugs.**
Raised by: all seven reviewers.
- Greedy change-making fails with a limited inventory. Example: change of 30 when the pot holds one 25 and three 10s. Greedy takes the 25 and then has no 5, though three 10s would have worked. Custom denominations set at room creation may break greedy even with unlimited chips.
- Split pots can leave a remainder smaller than the smallest chip (15 split two ways when the smallest chip is 5). "The dealer breaks a larger chip" cannot help there.
- Side pots built from specific chips are not defined.
- Loan interest and the 50% repayment produce amounts that are not multiples of the smallest chip.
- "The house can always break a chip" means chips are created and destroyed. Without an explicit house account, nothing checks that value is conserved.
- Tapping chips cannot tell an overpay from a raise. Tossing a 25 against a 20 call could be a raise to 25 or a call with 5 change. If each tap commits, a fat-finger cannot be undone.
- Recommendations (reviewers agree on the first point; they disagree on how far to go):
  - Make the rules engine work only in whole-number amounts. Pots, side pots, bets and minimum raises are plain numbers. Put denominations in a separate pure "chip bank" module that turns amounts into chip moves (toss, change returned, chip broken) and emits them as events.
  - Pick one change-making algorithm. Either restrict custom denominations so greedy is always correct, or use a small dynamic-programming search over the inventory with a fallback to a house bank.
  - Odd-chip rule: the remainder, in units of the smallest chip, goes to the first winner clockwise from the button.
  - One rounding rule for interest and repayment (for example round up to the smallest chip).
  - Check conservation with property tests: player stacks + pots + house balance = a constant.
  - Tapped chips go into a staging tray on the phone, with a live label ("Call 20, change 5", "Raise to 45", "Below minimum raise") and Confirm / Clear buttons. Only the confirmed action is sent to the server. Quick buttons stay one tap.
  - Consolidate small chips into larger ones between hands, and draw each stack as one element with a count, not one DOM node per chip.
  - The zoom-out reviewer goes further: drop denominations from the server entirely, store only values, and derive a standard chip breakdown for display. The dealer's change animation can still be faked from before and after amounts. The cost is that a stack's exact chip mix is no longer stable.

**B6. Betting rules without blinds are undefined.**
Raised by: comprehension, implementation-readiness, inventive-catalyst.
- No-Limit minimums are normally tied to the big blind. With antes only there is no defined minimum bet or minimum raise.
- Undefined: who acts first preflop with and without blinds; whether a short all-in raise reopens betting; what a player who cannot cover the ante does; whether ante and blinds stack when blinds are on; heads-up blind order; showdown order and mucking; whether an uncontested winner may show.
- Recommendations: a one-page rules spec. Suggested starting points:
  - First to act: left of the button on every street (ante-only).
  - Minimum bet: the larger of the ante and the smallest chip.
  - Minimum raise: the previous bet or raise size. A short all-in does not reopen betting for players who already acted.
  - Short ante: the player is all-in for what they have, and a side pot forms.
  - Showdown: every hand still in is revealed automatically (the ranking animations need this anyway). No muck prompt, because a prompt is another place for the table to wait. Uncontested winner gets a Show / Muck choice, or auto-muck.
  - The author's acknowledged risk that ante-only hands feel flat is real. One reviewer suggests an optional "escalating ante" setting (ante doubles every N hands), which adds pressure and a natural end without blinds.

**B7. The free tier may run out under normal use, and running out stops the game rather than billing.**
Raised by: design, codebase-details, zoom-out, structural, inventive-catalyst.
- Every write re-runs every subscribed query that reads the changed data, once per client. Queries that read `ctx.auth` are not shared between users (verify).
- Reviewers' rough estimates for one 2-hour, 7-8 player session (all figures need checking against current Convex pricing):
  - Free plan: about 1M function calls and about 1 GB database bandwidth per month (verify; the bandwidth limit may now be named "database I/O").
  - Careless design (large game document, presence heartbeat every 5-10 seconds, emotes in the game document, one mutation per chip tap): about 80k function calls and about 170-280 MB bandwidth per session. That is about 4-6 sessions a month before bandwidth runs out, and gigabytes if an action log sits inside a document that live queries read.
  - Careful design: about 20k calls and about 40 MB per session, so about 25 sessions a month. Weekly play fits; nightly play is near the limit.
- The free plan stops working at its limits instead of billing (verify). That meets the $0 goal, but the failure shows up as a game freezing mid-hand during a game night.
- Recommendations:
  - Write a per-session budget for function calls and bandwidth before building, and re-measure after the first real session.
  - Keep the public view document small (about 1-2 KB). Store cards as small integers.
  - Keep presence, emotes, votes, action history and settings out of any document that game queries read.
  - Stage chip taps on the client and send one mutation per confirmed action.
  - Presence: heartbeat every 30-60 seconds or only on tab visibility changes, or check presence only when someone is blocking play. Defer presence entirely if B3 is solved without it.
  - Rate-limit emotes and votes (`@convex-dev/rate-limiter`) and delete old emote documents.
  - Check whether an auth-independent public-table query is cached and shared across clients, and whether cache hits count toward quota (verify). If so, one public query re-runs once per change instead of once per client, at the cost of weaker membership checks on that query.
  - Keep a server-side usage counter. As it nears the limit, turn off emote fan-out first. On quota errors show "dealer is on break, resumes on <date>". State is in the database, so games resume when the quota resets.
  - Do not add a payment card to Convex, so no bill is possible.

### Major

**M1. The shuffle's randomness source is unverified (already an open item).**
Raised by: design, codebase-details, zoom-out, structural, implementation-readiness, inventive-catalyst.
- Convex queries and mutations are deterministic so they can be retried. `Math.random()` and probably `crypto.getRandomValues()` there are seeded per run, and are not documented as cryptographically secure (verify). Actions get real OS randomness.
- Recommendations:
  - Make the random source an explicit input to the rules engine, so tests are deterministic and the rules stay pure. Ban Effect's `Random` service in game rules.
  - Generate the deck in an internal action using Fisher-Yates over `crypto.getRandomValues` (or Node `crypto.randomInt`) with rejection sampling to avoid bias, then write it back with an internal mutation guarded by hand ID so a retry cannot deal twice. Pre-shuffle the next hand during the current showdown animation so the extra call adds no visible delay, with an inline fallback.
  - Optional, for banter: publish a hash of the deck at the deal and reveal the deck after the hand, so players can check the shuffle was not changed. This does not hide cards from the dashboard admin (see B1).

**M2. Animations need a server event log; comparing snapshots will drop or garble them.**
Raised by: design, codebase-details, structural, implementation-readiness, inventive-catalyst.
- Convex queries deliver the latest result. When several mutations commit close together, or a tab resumes from the background, intermediate states are skipped. A fold followed by a bet can arrive as one change. The client is not allowed to compute hand ranks or change-making, so it cannot reconstruct what happened.
- Recommendation: each action mutation returns the new state and an ordered list of numbered events (public, plus per-seat private). Clients subscribe to the latest few events and the current view. They play events in order while close behind, and jump straight to the current view when far behind or after a refresh. That jump is also how session restore works.
- Start the player's own gesture (hand, chip, card) the moment they tap. When the server confirms, show the exact result; if it rejects, play a reverse animation ("the dealer pushes it back").
- Showdown takeover animations block only the local client's next-hand animation, never the server.
- Test that replaying events reproduces the snapshot. Prune events per hand. Read only the latest sequence number and the last few events in live queries (see B7).

**M3. Stale and duplicate actions.**
Raised by: design, codebase-details, implementation-readiness.
- Double taps, two open tabs, and taps made against an out-of-date screen will happen on phones. Convex orders mutations but will not reject an action that was valid when the player saw the screen.
- A "skip turn" vote can pass at the moment the target acts, and skip the next player instead.
- Recommendation: every action carries the version or turn number the client last saw; mismatches are rejected with a typed `ConvexError`. Each vote records the version and turn it targets and is void if that turn has passed. Throw on rejection so any log rows written earlier in the mutation roll back. Keep mutation reads narrow and indexed to avoid needless conflicts and retries.

**M4. House loans: formulas missing, history coupled to rules, leaderboard not comparable.**
Raised by: comprehension, implementation-readiness, structural, inventive-catalyst, design, zoom-out.
- Undefined: the cap formula and whether it limits each loan or total debt; whether borrowed chips or interest paid count in "lifetime net earnings"; whether a loan is automatic at zero or requested (a request prompt can stall the table); interest rate, compounding and whether interest accrues while sitting out; whether "50% of each pot won" means the whole pot or net profit (very different, since the pot includes the winner's own stake); whether repayment comes out before or after side pots; whether debt carries into the next game; what happens to a kicked player's debt.
- The cap depends on lifetime history, which would make the "pure" engine read history.
- Starting stacks can be changed per room, so raw "chips minus debt" cannot be compared across games (winning 200 from 360 is not winning 200 from 10,000).
- Loans add chips to the table, so the game stops being zero-sum. Compounding interest can grow without limit in long games.
- Recommendations:
  - Pass loan cap and terms into the engine as a snapshot at game start; the engine never reads history.
  - Keep loans in an append-only ledger table (loan, interest, repayment, game result) with a cached balance, not one overwritten number.
  - Make "the House" a pseudo-player with its own profit and loss, so every game sums to zero and doubles as a conservation check ("the House is up 400 this month").
  - Store each game result both raw and in units of starting stacks, and rank the future leaderboard on the normalised figure.
  - Allow one active seat per user across all rooms, so loan caps and lifetime totals do not race.
  - Cap interest at a multiple of the principal.
  - Suggested formulas: interest per dealt hand = `ceil(debt * rateBps / 10000)`; repayment = `min(debt, floor(potWon * repayPct))` rounded down to the smallest chip; cap = `max(startingStack / 2, k * normalisedLifetimeNet)`.
  - Make borrowing an explicit tap that shows rate and cap, show debt as a badge on the seat, and show the repayment cut in the win animation.
  - The zoom-out reviewer argues for a simpler v1: a rebuy button that gives a fixed stack and counts rebuys, labelled "debt" for the banter. Net result = chips minus rebuys. Real loans move to Ideas to Explore.

**M5. The shared pieces will be shaped by poker and may not fit the shedding game.**
Raised by: design, structural, inventive-catalyst, zoom-out.
- Poker always has exactly one player to act. The planned shedding modes break that:
  - Out-of-turn actions ("one card left" call, catching someone who forgot, optional jump-in).
  - Response windows (challenging a wild draw-four, answering a stacked draw), which need timeouts and conflict with "wait indefinitely".
  - Extra steps inside a turn (choose a colour, pick a swap target).
  - Elimination in the harsh mode.
  - The two-sided deck, where opponents see the other face of your cards. Visibility is per face and per viewer, not "owner sees, others don't".
  - Hands of 20+ cards, reversing turn order, no chips.
- Recommendations:
  - Define a small game-module contract before building poker: set up from settings, players and RNG; apply an action and return state plus events or a typed error; list legal actions; produce a view per seat (per card face); report when the game is over; summarise the result for history; turn a vote result into a forced action; supply a settings schema and a rules summary for the TL;DR panel. `pendingActors` returns a set of players, not one seat.
  - Rooms, seats, votes, restore, event transport and the effects system depend only on this contract. Cards are opaque IDs drawn by each game's renderer. Chips, loans and the House stay inside the poker module. The effects system knows only tiers (flourish, moment, takeover), never poker words; each game maps its events to tiers.
  - Write the classic shedding mode's types and a rules stub (no UI) during v1 to check the contract fits a second game before freezing it.
  - Build the three shedding modes as rule pieces inside one game package, not three engines.
  - Expect table layout to become game-specific; a 25-card hand fan is not a poker seat. The dealer character will mostly be decoration in the shedding game.
  - The zoom-out reviewer would build only auth, rooms and join codes, seat membership and reconnect as shared code in v1, and extract the rest when the second game needs it.

**M6. Effect and Convex both validate, and Effect's runtime fit in Convex is unverified.**
Raised by: codebase-details, structural, implementation-readiness, design, zoom-out, inventive-catalyst.
- Public Convex functions use `v.*` validators. Adding Effect Schema risks two drifting copies of the action schema. Using `v.any()` loses Convex's argument checks and generated client types.
- Convex queries and mutations do not support timers (verify); Effect's default scheduler can yield with a timer. Effect adds bundle weight to every function's cold start.
- Effect could leak into the pure rule functions as helper types or Schema classes, undoing the "plain TypeScript rules" goal.
- Recommendations:
  - Set a dependency direction and enforce it with tooling (dependency-cruiser or ESLint boundaries): the rules engine and game packages import nothing from Effect, Convex or Svelte. The engine exports plain types; Effect schemas are written against them.
  - Convex validators check the outer shape (room ID, a discriminated action union). Effect Schema decodes game-specific meaning inside one wrapper. Typed errors become `ConvexError` with a written list of error codes.
  - Run Effect with `Effect.runSync` or a synchronous scheduler inside mutations.
  - Look at `confect` (a community Convex + Effect integration that derives validators from Effect Schema) before writing glue; check its maturity (verify). Effect Schema now lives in `effect/Schema`; `@effect/schema` is deprecated (verify current Effect major version).
  - The zoom-out reviewer argues for no Effect in v1: Convex validators plus pure TypeScript returning a tagged union of results cover a reducer of about 500 lines.

**M7. Auth library and Svelte bindings are not settled, and both are young.**
Raised by: codebase-details, implementation-readiness, zoom-out, design.
- Convex Auth's official client targets React and is in beta (verify). On SvelteKit the client flow (sign-in, token storage, refresh) may need to be written by hand.
- `convex-svelte` supports Svelte 5 runes but has a smaller API than the React client; check paginated queries and optimistic updates (verify).
- Alternatives raised: Better Auth through the `@convex-dev/better-auth` component (framework-agnostic, runs on Convex HTTP actions, no custom domain needed; verify Svelte support). Clerk needs a domain you own for production and some allowlist features may be paid (verify), which conflicts with $0.
- Recommendations: run a small spike of the chosen auth library with Svelte 5 before committing. Build the app as a client-only single-page app (`adapter-static` with a fallback page, or `ssr = false`). Everything is behind sign-in and live anyway, so server rendering adds auth complexity and serverless quota for no benefit. Static hosting on Cloudflare or Vercel Hobby then costs nothing.

**M8. Stored history, rule changes and deploys have no versioning plan.**
Raised by: implementation-readiness, structural.
- History is stored from v1 but read later, so it will sit through several changes to chip defaults, ante, interest and loan rules. Later games will share the same tables. Convex refuses a deploy when existing documents do not match the schema.
- A deploy that changes a rule function during a game can change the outcome of a hand in progress.
- Phones keep tabs open for hours, so old clients will call new backends.
- Recommendations:
  - Every game record stores `gameType`, `rulesVersion`, `schemaVersion` and a full settings snapshot. Store a fixed end-of-game summary (final chips, debt, rank, loans) as whole numbers; build the leaderboard only from these, never by replaying logs.
  - Use widen, migrate, narrow schema changes (for example the `convex-helpers` migrations component).
  - Pin `rulesVersion` per game; keep old rule versions callable until their games end, or avoid deploying while a hand is running.
  - Add a client-version check that shows "new version, tap to reload". Deploy additive backend changes first, then the frontend, then remove old paths.

**M9. "Smooth on a Moto G52" has no measurable target, and the art budget is unaccounted for.**
Raised by: codebase-details, implementation-readiness, inventive-catalyst, zoom-out, structural.
- The smoky bar look invites `filter: blur`, `backdrop-filter`, `mix-blend-mode` and animated `box-shadow`, which are expensive on an Adreno 610. A 90 Hz screen leaves about 11 ms per frame.
- The bigger cost may be art, not code: an original dealer character with shuffle and deal poses, about 10 hand-rank effects, emotes, and a royal-flush takeover.
- Recommendations:
  - Bake lighting into one static AVIF/WebP table image. Smoke is a pre-blurred image layer moved with transforms, or a short looping video. Card faces come from one sprite atlas. The takeover is a pre-rendered sprite sequence.
  - Use three composited layers (static, ambient, interactive); use `will-change` sparingly.
  - Cards: Svelte `crossfade` and `animate:flip`. Chips: Web Animations API with transforms. Particles: one shared canvas created on first use, `canvas-confetti` rather than full `tsParticles`. Dealer: sprite sheet with CSS `steps()`, or Rive if its size is acceptable (verify Rive's free export limits). Avoid `lottie-web` with the SVG renderer; use `@lottiefiles/dotlottie-web` if Lottie is needed.
  - Measure frame times at start-up and drop a quality tier automatically. Respect `prefers-reduced-motion` and add a low-effects toggle.
  - Suggested budgets: p95 frame time at or under 16.7 ms during deal and chip animations (commit to 60 fps, not 90); interaction latency (INP) under 200 ms; initial JS at or under about 150 KB gzipped; painted art at or under about 500 KB. Measure with Chrome remote DevTools on a real G52, plus Lighthouse with CPU throttling as a regression check.
  - The zoom-out reviewer would ship v1 with a still painted dealer, cards flying from the deck by CSS, three win tiers plus all-in and bust-out, no WebGL, and emotes deferred (or Google's Noto Animated Emoji, CC BY 4.0, if wanted early).

**M10. Phone-portrait usability needs decisions.**
Raised by: comprehension, design.
- Eight seats in about 360 px of width cannot each show name, stack, current bet, button, turn highlight, folded or all-in state, connection state and debt.
- Recommendations:
  - Fix the player's own seat at the bottom with large cards and controls. Opponents are compact pills (avatar, stack, one status icon) with tap-for-details. Always show stack totals as numbers; chip art is decoration.
  - Votes are a non-blocking banner with Yes / No, a 60-second countdown and a live tally ("3 of 4 needed"). The caller counts as yes; one vote at a time.
  - Animate only winning hands. Takeovers are tap-to-skip.
  - The rules panel is a bottom sheet that opens without blocking a turn. It shows the hand-ranking chart and "this room's rules", generated from the room's actual settings (ante or blinds, loan terms, vote rules, 2-hour end), so it cannot drift from them.
  - Emotes are rate-limited, mutable per player, and kept out of card and action areas.

**M11. No record for disputes, no warning before quota runs out, no view of client errors.**
Raised by: codebase-details.
- Convex free-plan logs have short retention; log streaming and exception reporting are paid features (verify).
- Recommendations: an append-only per-hand event table (action, actor, before and after totals, sequence number) that live queries never read; the deck commit-reveal from M1; a usage counter (B7); a rate-limited `reportClientError` mutation writing to a `clientErrors` table; structured server logs tagged with game and hand IDs.

**M12. No test strategy or acceptance criteria.**
Raised by: implementation-readiness, structural, design.
- Recommendations: Vitest for the pure engine. Property tests with fast-check: chip value conserved (including the House), every hand ends with empty pots, side pots sum to total contributions, nobody receives more than they are eligible for, change-making returns the exact value, no view leaks hidden cards. Known hand fixtures including the A-2-3-4-5 straight and a board-plays split. `convex-test` for authorisation and leak tests. Scripted vote scenarios including the deadlock in B3. Written acceptance criteria per phase.

**M13. An existing free product may cover most of the poker part.**
Raised by: zoom-out.
- PokerNow (pokernow.club) runs private Hold'em by link on phones, with a ledger and rebuys, for free. It lacks the bar atmosphere, banter features and the shedding-game variants.
- Recommendation: play two or three nights there first to learn what the group actually misses. If the shedding modes are the real reason to build, consider whether poker should ship first. If poker stays first, the scope cuts in B5, M4, M6 and M9 still apply.

**M14. The concept mixes goals, constraints, decisions and open questions.**
Raised by: structural.
- "Hard constraints" contains decisions with reasons attached (Convex over Firebase, Effect on the server). Known risks sit inside the rules. Missing: success criteria, non-goals, a threat model (a curious friend with devtools, a stranger with a leaked code, forged or replayed actions), failure modes (disconnects, vote deadlock, quota hit mid-game, leaked code), data retention, and a decision log.
- Recommendation: restructure the design doc into Problem, Goals and Non-goals, testable Constraints, Decisions with alternatives, Glossary, Threat model, Failure modes, Data and versioning, Risks, Open questions.

### Nits

- **Join codes.** 5-6 characters from Crockford base32 (no 0/O, 1/I/L), unique among active rooms via an index checked inside the creating mutation, retry on collision, expire when the room closes, rate-limit join attempts. The membership gate (B2) applies too; a code alone is not entry.
- **2-hour auto-end.** Do not cancel and recreate a scheduled job on every action. Keep one self-rescheduling job per game that fires at `lastActionAt + 2h` and either ends the game or reschedules. Avoid per-minute crons (about 43k wasted calls a month). Vote windows use `scheduler.runAt(expiresAt)` from the mutation that creates the vote; the close handler must be idempotent because a vote may end early.
- **Settings locked at creation.** A wrong setting means a new room and a new code. Show a review screen before creation, or allow changes between games.
- **Multiple tabs or devices.** Choose either "latest session takes over" or "all sessions mirror". Mirroring is the default behaviour of live queries.
- **Hand evaluator.** `pokersolver` returns the best five cards (needed for showdown highlights) but is old JavaScript with little maintenance; `phe` is fast but may not return the five cards; avoid `poker-evaluator` in Convex (it loads a lookup table of about 120 MB). One reviewer suggests writing a pure-TS evaluator (check all 21 five-card combinations, about 150 lines) and testing it against `pokersolver`. No maintained standalone side-pot library is known; `poker-ts` is a useful reference. Write side pots as a pure function.
- **Useful Convex components.** `convex-helpers` (custom functions, row-level security, migrations), `@convex-dev/rate-limiter`, `@convex-dev/presence` (only if needed after B3 and B7), `@convex-dev/aggregate` later for leaderboards.
- **Hosting.** Vercel Hobby allows non-commercial personal use. Cloudflare static assets are free and uncapped. `@sveltejs/adapter-cloudflare` now targets Workers static assets (verify). Serve the painted art from static hosting, not Convex file storage, which has its own bandwidth cap.
- **Repository layout.** One repository with folders whose boundaries are enforced by tooling: `src/lib/engine-core`, `src/lib/games/holdem` (later `shedding`), `src/lib/chips`, `src/lib/votes`, `src/lib/effects`, `convex/` for thin adapters and schema, `src/routes` for UI. Check that shared pure modules import cleanly from both `convex/` and the SvelteKit app.
- **Pin versions.** Svelte 5 and SvelteKit are still changing; pin exact versions and keep the engine free of framework code.

### Contradictions the concept accepts, and proposed resolutions

| Contradiction | Proposed resolution | Ideal result |
| --- | --- | --- |
| Reactive, live updates vs free-tier hard caps | Split queries into one small public view, one tiny private view per seat, and separate documents for presence, emotes and votes. Pull presence only when someone is blocking. Usage counter with graceful pause. | A normal week of play stays under the cap, shown on paper before code. Running out looks like a scheduled pause, not a crash. |
| Server holds all logic vs responsive taps over phone latency | Server returns numbered events with every state change; client is a "dumb animator" that starts the player's own gesture immediately and reverses it on rejection. | Taps feel instant; the server remains the only source of truth; reconnect is loading the snapshot. |
| Tactile real chips vs simple, fast betting | Engine works in integers; a separate chip-bank module turns amounts into chip moves for animation; staging tray with confirm; colour-up between hands. | Players see real chips; the engine reasons only about numbers; quick buttons stay one tap. |
| Loans for fun vs a meaningful leaderboard | The House as a pseudo-player so every game sums to zero; normalised results in starting-stack units; interest cap. | Loans never block play; scores stay comparable and checkable. |
| Never act for a player vs keeping the table moving | Player-chosen pre-actions and sit-out; poke button; one-tap skip vote after a threshold; eligible voters = connected players. | The table rarely waits, and when it does, one tap starts the human remedy. |
| Deterministic mutations vs an unpredictable shuffle | Shuffle in an action with OS randomness during the previous showdown; inject RNG into the engine; optional deck commit-reveal. | Unpredictable to every client, checkable after the hand, no added delay. |
| Easy joining vs privacy | Invite-token membership or an allowlist, enforced in one wrapper; codes work only for members. | Friends join in one tap; strangers cannot get in or use quota. |
| Build shared pieces now vs unknown second-game needs | Minimal game-module contract plus a shedding-game type stub written during v1. | Adding game two means one rules module and one renderer, with no platform changes. |
| Visual flair vs 11 ms frames on an Adreno 610 | Pay for flair when the art is made: baked lighting, pre-blurred smoke, sprite atlases, pre-rendered takeovers; adaptive quality tiers. | The table looks rich but costs only GPU-composited transforms of a few images. |
| Ante-only (author preference) vs flat hands | Optional "escalating ante" room setting, or a rotating button ante. Flat ante stays the default. | Default unchanged; one setting fixes flat play for groups that want it. |

### What held up under review

- Pure reducer functions running inside Convex transactional mutations give atomic game, ledger and settlement updates without extra machinery.
- Convex's automatic retry on write conflicts is harmless at 8 players per table.
- Compute load is tiny. The binding limits are quota and bandwidth, which are controllable if the items in B7 are designed in from the start.
- The 2D-only, CSS-transform-first animation approach is the right starting point for the G52.
- Convex's scheduler fits the 2-hour auto-end and vote windows; scheduling inside a mutation is transactional.

## Goals vs. Non-Goals

* **In-Scope Goals:**
  - Google-sign-in-only site for one friend group and their friends. Any signed-in Google account can join a room by code, link or in-site invite; the table removes unwanted players by vote (author decision, round 2; replaces the allowlist proposal in B2).
  - Rooms with short, easy-to-type join codes and shareable links.
  - Room lock: the room creator can lock or unlock the room before the game starts; during a game, lock and unlock go through a vote. Locking and unlocking play a short "bouncers at the door" animation (author decision, round 3).
  - Players who join mid-game watch as spectators until the next hand starts.
  - No-Limit Texas Hold'em, up to 8 seats, phone portrait first.
  - All game state, shuffling, dealing, validation and winner decisions on the server; each player receives only their own hidden cards.
  - Ante 5 by default; blinds as a room option. Starting chips configurable at room creation.
  - Chip denominations shown and tossed visually, with dealer change animations. The rules engine works in totals; a separate chip-bank module picks the physical chips. Chip picking happens on the phone and only the confirmed bet is sent to the server.
  - House loans with interest, pot-share repayment and an earnings-based cap with a floor.
  - Majority voting for kick, skip, end game, and lock or unlock during a game, with defined eligibility and no deadlock (B3).
  - Automatic end after 2 hours with no game action.
  - Session restore after refresh or reconnect.
  - Tiered animations for key moments through one shared effects system.
  - In-game rules panel generated from room settings.
  - Game results and history stored from v1, versioned, for a later UI.
  - Runs at 60 fps or better on a Moto G52 during deal and chip animations (target proposed by review, M9).
  - Free tiers only; worst-case spend near $0.
  - A game-module contract that a later shedding game can plug into.
* **Out-of-Scope Non-Goals:**
  - Real money or anything commercial.
  - Public matchmaking or a public room browser. (Strangers can join if given a code, link or invite.)
  - Guest accounts.
  - 3D rendering.
  - Room-creator powers beyond choosing room settings and the lock before the game starts.
  - In-site invites in v1 (deferred by author; see Ideas to Explore).
  - The shedding game itself (classic, harsh-stacking, two-sided deck) in v1.
  - Leaderboard and history UI in v1.
  - Player-to-player loans in v1.
  - Emotes are nice-to-have and may slip from v1.
  - Copying any art or assets from Liar's Bar or Uno.

## Alternatives Weighed

- **Firebase as the backend.** Rejected by author: server functions need the paid Blaze plan, which conflicts with the free-tier-only constraint. Hole-card privacy would also have had to be built from per-player documents and security rules rather than server functions.
- **Cloudflare Durable Objects as the backend.** Rejected by author: preferred a managed reactive backend with free-tier hard caps. Reviewer note (codebase-details): SQLite-backed Durable Objects may now be on the Workers free plan (verify), so the brief should not state cost as the reason; the author's reason is preference for a managed reactive backend.
- **3D rendering.** Rejected by author: performance and battery cost on low-end phones such as the Moto G52. 2D with painted perspective was chosen.
- **Guest accounts.** Rejected by author: guests break per-player history and the leaderboard.
- **Blinds by default.** Rejected by author: personal preference for ante-only play. Blinds are kept as a room option. The author acknowledged the risk that ante-only hands can feel flat.
- **Host kick and skip powers.** Rejected by author: replaced by majority voting so no single player controls the table.
- **Player-to-player loans.** Deferred by author to Ideas to Explore.
- **Allowlist or invite-only membership gate** (raised by review, B2). Rejected by author: friends of friends should be able to join; the table can vote to kick anyone unwanted.
- **Turn timer (check, else fold) instead of skip voting** (zoom-out), or as an optional room setting (design). Rejected by author: the table waits for idle players; the online-only vote with a 60-second timeout, a sit-out state and a poke button cover idle players.
- **Rebuy counter instead of house loans** (zoom-out). Rejected by author: house loans with interest, pot-share repayment and an earnings-based cap with a floor were kept.

The following were raised by reviewers and have not been decided by the author:
- **No Effect in v1** (zoom-out). Convex validators and pure TypeScript only.
- **Try PokerNow before building poker** (zoom-out), and reconsider whether poker or the shedding game ships first.
- **Better Auth via the Convex component instead of Convex Auth** (codebase-details), because Convex Auth's client is React-first.
- **Static single-page app instead of server-rendered SvelteKit** (codebase-details, design).
- **Shuffle in a Convex action instead of inside the mutation** (codebase-details, inventive-catalyst, implementation-readiness), pending verification of mutation randomness.

### Ideas to Explore

- **Player-to-player loans** with lender-set terms. Deferred by author. If built, they should use the same append-only ledger and House-style conservation checks as house loans (M4).
- **Leaderboard and history UI.** Deferred by author. Data is stored from v1; the UI should rank on results normalised by starting stack and read only fixed end-of-game summaries (M4, M8).
- **Deck commit-reveal** so players can check after each hand that the shuffle was not altered (M1).
- **Escalating-ante room setting** as an answer to flat ante-only hands (B6).
- **"The House" as a visible pseudo-player** — adopted by author in round 4 as the dealer's leaderboard entry (decision 24).
- **In-site invites** (send an invite, the other person accepts). Deferred by author in round 3 as too much work for v1. Open question for later: who appears in the invite list (people online now, people you have played with, or a friends list). Showing everyone online lets strangers spam invites; a friends list is the most work.

## Key Decisions & Staging for Next Steps

### Decisions already made by the author (carry forward)

1. Stack: latest SvelteKit with Svelte 5 runes, TypeScript, Tailwind CSS; Convex for backend and database; Effect on the server only; game rules as pure TypeScript functions.
2. Google sign-in only; no guests.
3. Server-authoritative play: server shuffles, deals, validates, decides winners, and sends each player only their own hidden cards.
4. Poker (No-Limit Hold'em, 8 seats max) ships first; the shedding game follows.
5. 2D only, dim bar-table look with painted perspective, mostly CSS transforms and opacity, canvas or WebGL only for occasional particles.
6. Ante 5 by default; blinds optional. Default stack 4 each of 5, 10, 25, 50 (360).
7. Host's only power is room settings at creation; kick, skip and end are by majority vote.
8. Auto-end after 2 hours without game action, scheduled on the server.
9. Free tiers only, spend near $0; frontend on Vercel or Cloudflare free tier.

### Decisions made by the author in round 2 (after the Goldfish review)

10. **No membership gate.** Any Google account can join by code or link. The table kicks unwanted players by vote.
11. **Voting eligibility and timeout.** Only players online when a vote starts can vote; the target cannot vote. The vote passes early once yes votes are more than half of eligible voters. At the 60-second timeout, the side with more votes cast wins, whatever the online count, with two safeguards (round 3): a vote needs at least two yes votes to pass, and a tie fails.
12. **Skip** means check if that costs nothing, otherwise fold. A sit-out state and a poke button are added. No turn timer.
13. **Chips:** the rules engine works in plain totals. A separate chip-bank module decides which physical chips move and makes change. The player sees real chips either way.
14. **Odd chips:** an amount too small to split evenly stays in the middle and joins the next hand's pot; that hand's winner takes it.
15. **Ante-only betting:** minimum bet is 5. The dealer button moves one seat each hand, and the first player to the dealer's left acts first.
16. **Loans:** house loans kept as designed (interest per hand, share of each won pot repays, cap from lifetime earnings with a floor of half a starting stack).
17. **Budget and usage:** hard ceiling $5 a month; expected use about 2 sessions a month, at most 4–5. Build with quota-saving practices anyway: chip taps stay on the phone until the bet is confirmed, public table state and each player's private hand are separate small queries, emotes and presence are throttled.

### Decisions made by the author in round 3

18. **Chip picking stays on the phone.** Players arrange chips in a staging tray locally; only the confirmed bet is sent. The server re-checks the whole bet, so the client still decides nothing.
19. **Raise or overpay.** Chips worth more than the call go to the staging tray, which offers "Call X (Y change)" and "Raise to Z". The player picks one. Quick buttons (Call, Bet X) never ask.
20. **Mid-game joins** watch as spectators until the next hand starts.
21. **Room lock.** Before the game starts, the room creator can lock or unlock the room; this is part of setting up the room, not a power during play. Once the game has started, lock and unlock go through the normal vote. If the creator leaves before the game starts, lock and unlock also go through the vote, so a locked lobby is never stuck (round 4). Both play a "bouncers at the door" animation.
22. **In-site invites** dropped from v1; moved to Ideas to Explore. Joining is by code or link only.
23. **Leftover odd chip at game end** (confirmed round 4): if the room starts a new game, the leftover chip seeds that game's first pot. If no new game starts, the dealer slips it into his pocket in a small easter-egg animation, and it is credited to the dealer.
24. **The dealer is on the leaderboard.** The dealer is a built-in pseudo-player, not a Google account, with its own earnings record for banter. It must be stored so it can never be signed into, kicked, voted for or counted as an eligible voter. Leaderboard UI is still deferred; the dealer's earnings are stored from v1. Dealer earnings = pocketed odd chips + loan interest collected − loans never repaid, so the dealer acts as a loan shark who can end up in the red (round 4).

### Decisions the author must make before /egm-draft

Ordered by how much they block:

1. **In-app browsers:** detect the in-app browsers that Google blocks for sign-in, and show an "open in your browser" prompt (B2).
2. **Glossary and lifecycle:** room, game, hand, betting round; who starts games and hands; mid-hand end; kick, rejoin, spectators (B4).
3. **Remaining chip rules:** the change-making algorithm when the pot lacks small chips (the dealer breaks a large chip) (B5).
4. **Remaining betting rules:** minimum raise, short ante when a player has less than 5, ante plus blinds when both are on, showdown and muck order (B6).
5. **Loan formulas:** exact interest, repayment share, cap formula, and how results are compared across rooms with different starting stacks (M4).
6. **Quota budget:** verify Convex free-plan numbers and whether the free plan can ever bill; write a per-session function-call and bandwidth budget for about 5 two-hour sessions a month with headroom (B7).
7. **Randomness:** verify mutation randomness; choose action-based shuffle if it is not secure (M1).
8. **Effect boundary:** keep, narrow to the action boundary, or drop for v1 (M6).
9. **Auth library:** Convex Auth or Better Auth, after a Svelte 5 spike (M7). Static SPA or server rendering.
10. **Scope cut for v1:** which of the dealer character, per-rank effects, emotes and a generic multi-game framework ship in v1 (M5, M9). Whether to trial PokerNow first (M13).

### Suggested phasing (from implementation-readiness, adjusted for the findings above)

Each phase should leave the build working and testable, with written acceptance criteria.

1. Verify open items: Convex free-plan limits and billing behaviour, mutation randomness, auth library with Svelte 5. Write the quota budget.
2. Scaffold, membership gate, deploy pipeline (separate Convex dev and prod, one Google OAuth client per environment, static frontend).
3. Rooms, join codes, seats, session restore.
4. Pure poker engine in integers with property tests, no UI. Write the shedding-game type stub against the same game-module contract.
5. Engine wired to Convex: three-level storage, view projection, event log with sequence numbers, stale-action rejection, leak tests.
6. Chip bank (denominations and change-making) as a separate module.
7. Loans or rebuys, with ledger and House account.
8. Votes, idle handling and the 2-hour auto-end.
9. Visual table, dealer, effects tiers.
10. Performance pass on a real Moto G52 against the written budgets.
11. Emotes (nice-to-have).

### Restructure for the design doc

When moving to `/egm-draft`, organise the document as: Problem; Goals and Non-goals; testable Constraints; Decisions with alternatives; Glossary; Threat model; Failure modes; Data, versioning and retention; Risks; Open questions (M14).
