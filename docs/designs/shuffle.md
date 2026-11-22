# shuffle: private multiplayer card games (v1: poker)

*   **Author:** SymphonySimper
*   **Status:** Proposed
*   **Date:** 2026-11-23

--------------------------------------------------------------------------------

## Overview

shuffle is a website where a group of friends, and friends of friends, play card
games together in the browser, mostly on phones. One person creates a room and
shares a short code or link; others sign in with Google and join. There is no
public matchmaking and no real money. Chips, loans and leaderboards exist for
banter.

Version 1 ships one game, No-Limit Texas Hold'em for 2 to 8 players, on a dim,
dim 2D bar table drawn in SVG, with an animated dealer. All game rules run on the server
(Convex). The browser only draws what the server sends and sends back the
player's chosen action. Version 1 also builds the pieces a second game will
reuse: rooms and join codes, seats, voting, session restore, the effects
system, emotes and the in-game rules panel. The second game is a shedding card
game inspired by Uno, in three modes (classic, harsh stacking, two-sided deck).
It is designed for, but not built, in this document.

Source: [concepts_brief.md](../../concepts_brief.md), decisions 1 to 24. This
design supersedes the brief on four points, confirmed by the author on
2026-11-23: no Effect in v1 (brief decision 1); art drawn in code as SVG and
CSS rather than painted (decision 5); loan repayment is half of the profit
from a won pot, not half of the pot (decision 16); a game's net result is
final stack minus starting stack minus remaining debt, also stored in
starting-stack units (brief: "chips minus debt").

## The Problem

The group plays card games together a few times a month, usually about 7 people
at once. They want three things existing free sites do not give them together:

1.  **A place that feels like a night out, not a spreadsheet.** Free poker
    sites are functional but plain. The group wants a characterful table, a
    dealer who shuffles and deals, and moments that get a reaction: an all-in,
    a bust-out, a royal flush, the dealer pocketing a leftover chip.
2.  **Their own house rules.** Real chip denominations where you toss a 25 and
    get change back, a 5-chip ante instead of blinds, house loans with
    interest when someone goes broke, and a vote to deal with the friend who
    closed the tab and went to bed. Later, Uno-style games with their own
    variants.
3.  **Something that runs on the phones they actually own.** The weakest
    target device is a Moto G52 (Snapdragon 680, Adreno 610 GPU). Heavy 3D or
    effect-heavy pages stutter and heat up these phones over a two-hour
    session.

Two constraints shape the solution:

*   **Nobody can cheat by editing the page.** If the browser shuffled, dealt or
    decided winners, a player with developer tools could see other hands or
    change the outcome. So the server must hold all state, check every action
    and send each player only what they are allowed to see.
*   **It must cost nothing in normal use and never more than $5 a month.** The
    group plays about 2 sessions a month, at most 4 or 5. Free tiers are
    enough if the design avoids waste; the risk is not a bill but a free-tier
    limit cutting off a game mid-hand.

The proposed solution is a SvelteKit single-page app on free static hosting,
talking to a Convex backend. Convex runs the game rules as server functions
inside database transactions and pushes updates to every connected phone.

## Goals

Each goal is a pass/fail criterion for v1.

1.  **Join in under a minute.** A friend who receives a link opens it in
    Android Chrome, signs in with Google, and is seated or spectating within
    60 seconds and no more than 3 taps after sign-in. A room code is 5
    characters, uses no look-alike characters (no 0/O, 1/I/L), and can be
    typed instead of tapped.
2.  **No hidden information reaches a client that should not have it.** No
    query a browser can call returns the deck order, burned cards, or any
    player's hole cards other than the caller's own, except cards shown at
    showdown. Automated tests check this for every client-facing query.
3.  **Every rule decision happens on the server.** Shuffling, dealing, bet
    validation, pot and side-pot splitting, hand ranking, change-making, loan
    interest and repayment, vote counting and game ending all run in Convex.
    The client sends only intents ("call", "raise to 50 with these chips",
    "vote yes"). The shuffle uses a random source that clients cannot predict.
4.  **A refresh loses nothing.** After a reload, a dropped connection or a
    phone waking from sleep, the player sees the current table state within 3
    seconds on a G52 over mobile data, with their own cards, and can act if it
    is their turn.
5.  **It runs smoothly on a Moto G52.** During dealing, chip movement and
    showdown effects, 95th-percentile frame time is 16.7 ms or less (60 fps).
    Interaction latency (Interaction to Next Paint) is under 200 ms. The
    first page load ships 150 KB or less of compressed JavaScript and 500 KB
    or less of art. Measured on a real G52 with Chrome remote DevTools.
6.  **It costs $0 in normal use and never more than $5 a month.** Five
    two-hour, 8-player sessions a month fit inside the Convex free plan with
    at least 50% headroom, shown by a written usage budget and confirmed by
    measuring the first real session. If a limit is reached, the table shows
    a clear "dealer is on break" message and resumes when the quota resets.
    No payment card is attached to any service.
7.  **Complete Hold'em with the group's house rules.** 2 to 8 seats; ante 5 by
    default, blinds as an option; side pots; real chip denominations (default
    4 each of 5, 10, 25 and 50) with a staging tray, change returned by the
    dealer, and one-tap Call / Bet buttons; house loans with interest,
    pot-share repayment and an earnings-based cap with a floor; chips that
    carry across hands within one game and reset in a new game.
8.  **A table never stays stuck.** If a player stops responding, any
    seated player can start a vote to skip or kick them, and the vote
    resolves within 60 seconds. Players can sit out. A game with no game
    action for 2 hours ends automatically.
9.  **Whimsy you can feel.** Every key moment has an animation in one of three
    tiers: a short flourish (high card, pair, fold, check), a bigger moment
    (two pair through four of a kind, all-in, loan taken, bust to zero), or a
    whole-screen takeover (straight flush, royal flush). Also: the dealer
    shuffling and dealing, the bouncers locking the door, and the dealer
    pocketing a leftover chip. Takeovers can be skipped with a tap.
10. **Rules are one tap away.** A rules panel opens from the table at any time
    without blocking play. It shows the hand-ranking chart and this room's
    actual settings (ante or blinds, loan terms, vote rules, 2-hour end),
    generated from the room's settings so it cannot disagree with them.
11. **Results are kept for later.** Every finished game stores a fixed,
    versioned summary per player (final chips, debt, loans taken, net
    result), plus the dealer's earnings. Leaderboard and history screens come
    later and read only these summaries.
12. **Game two can plug in.** The room, seat, vote, restore, effects and rules
    panel code depend only on a written game-module contract, not on poker.
    A type-only stub of the classic shedding mode compiles against that
    contract in v1.

## Non-Goals

*   **Real money**, or anything that can be bought, sold or cashed out.
*   **Public matchmaking or a room browser.** Strangers can join only if given
    a code or link.
*   **Guest accounts.** Every player signs in with Google.
*   **Sign-in methods other than Google.**
*   **3D rendering.** The table is 2D, drawn in perspective.
*   **Raster or painted art** in v1. All art is SVG and CSS drawn in code.
*   **Copying art, names or branding** from Uno, Liar's Bar or Clash Royale.
    They are inspiration only.
*   **The shedding game itself** in v1. Only its contract stub is in scope.
*   **Leaderboard and history screens** in v1. Data is stored; screens come
    later.
*   **In-site invites and friends lists** in v1. Joining is by code or link.
*   **Player-to-player loans** in v1.
*   **Turn timers or automatic actions** for idle players. The table waits;
    votes, sit-out and pokes handle idle players.
*   **Room-creator powers during play.** The creator chooses settings and the
    lock before the game starts. Everything during play goes through votes.
*   **Hiding hands from whoever has access to the Convex dashboard.** The
    project owner can read the database. The group is told this.
*   **Native apps.** The site runs in the phone browser.
*   **Support for very old browsers.** Target: current Chrome on Android,
    current Safari on iOS, current desktop browsers.

## Open Questions

Questions carried from the brief that the Technical Plan now answers (free-plan
limits, shuffle randomness, auth library, Effect, lifecycle, betting rules,
change-making, loan formulas, vote cooldowns) were removed from this list. The
Technical Plan's proposed rules were approved with that section. Art source
was decided during drafting: all v1 art is drawn in code (SVG and CSS).

*   **In-app browser list.** The detection list starts with Instagram,
    Facebook, Messenger, LINE, Snapchat and TikTok user-agent markers and is
    extended from real failures. Which chat apps the group uses (for example
    WhatsApp, which usually opens links in the default browser on Android) is
    unconfirmed.

## Critical User Journeys (CUJs)

### CUJ 1: Create a room and share it

*   **Given**: A signed-in player on the home screen.
*   **When**: They tap "New poker table", review the settings (starting chips,
    ante, blinds on or off, loan terms), optionally lock the room, and tap
    Create.
*   **Then**: They are seated in a lobby that shows a 5-character code and a
    Share button that opens the phone's share sheet with a link. The settings
    are fixed for this game.

### CUJ 2: Join from a link in a chat app

*   **Given**: A friend receives the link in a chat app and is not signed in.
*   **When**: They tap the link.
*   **Then**: If the chat app's built-in browser blocks Google sign-in, the
    page says so and offers "Open in Chrome". In a normal browser they sign in
    with Google and land in the room. Before a game starts they take a seat;
    during a hand they spectate and are dealt in from the next hand.

### CUJ 3: Bet with real chips and get change

*   **Given**: It is the player's turn; the current bet to them is 15; their
    stack has 5s, 10s, 25s and 50s.
*   **When**: They tap a 50 chip into the staging tray.
*   **Then**: The tray shows "Call 15 (35 change)" and "Raise to 50". They tap
    Call. The server checks the action, the chip slides to the pot, and the
    dealer slides 35 in smaller chips back. Every other phone sees the same
    animation. If they had tapped the one-tap Call button instead, the server
    picks the chips and the same animation plays.

### CUJ 4: Go broke and borrow from the house

*   **Given**: A player loses their last chip in a hand.
*   **When**: The next hand is about to start.
*   **Then**: They see their loan cap and interest terms and can tap Borrow. The
    dealer hands over chips, a debt badge appears on their seat, interest
    grows each hand, and part of each pot they win goes back to the house
    until the debt is cleared.

### CUJ 5: Refresh in the middle of a hand

*   **Given**: A player is in a hand with two hole cards and has already
    bet.
*   **When**: They pull to refresh, or the phone locks and unlocks.
*   **Then**: Within 3 seconds the same table, their two cards, the pot and
    the current turn are back. Animations they missed are not replayed; the
    table jumps to the current state.

### CUJ 6: A friend leaves and the table votes

*   **Given**: Six players are seated; one closed the tab and it is their
    turn.
*   **When**: A player taps the idle seat and starts "Skip turn" (or "Kick").
*   **Then**: Every seated player whose tab is open confirms automatically
    within 10 seconds; those players, except the target, are the voters. They
    see a banner with Yes / No, a 60-second countdown and a live tally. The
    vote passes as soon as yes votes are more than half of the voters; at 60 seconds the side
    with more votes wins, but only with at least two yes votes and no tie. A
    friend whose phone missed the 10-second confirmation (for example, they
    were in another app) can still vote when they come back, as long as the 60
    seconds have not run out. A passed skip checks if that is free and folds
    otherwise.

### CUJ 7: Lock the room

*   **Given**: A game is running and everyone expected has joined.
*   **When**: A player starts a "Lock room" vote and it passes.
*   **Then**: The bouncers close the door. New visitors with the code see
    "This table is locked". Unlocking works the same way. Before the game
    starts, the room's creator can lock or unlock directly; if the creator
    has left, the lobby uses a vote instead.

### CUJ 8: The game ends

*   **Given**: Players stop for the night, either by a passed "End game" vote
    or by 2 hours with no game action.
*   **When**: The game ends.
*   **Then**: Each player sees a result card (final chips, debt, net result).
    A summary is stored for each player and for the dealer. If one odd chip is
    left in the middle and no new game starts, the dealer slips it into his
    pocket and it is credited to him.

### CUJ 9: Check the rules mid-hand

*   **Given**: A player is unsure whether a flush beats a straight.
*   **When**: They tap the rules button during a hand.
*   **Then**: A bottom sheet shows the hand-ranking chart and this room's
    settings. The table stays visible behind it, and they can still act.

## Technical Plan (Architecture)

### Facts checked while drafting (2026-11-23)

These replace the "(verify)" items from the brief.

| Question | Finding | Effect on the design |
| --- | --- | --- |
| SvelteKit version | SvelteKit 3.0 is stable (October 2026). Requires Node 22.17+, TypeScript 6, Svelte 5.57.1+, Vite 8. Config moved into Vite config; `$lib` became `#lib`; `$app/stores` removed in favour of `$app/state`. Remote functions are experimental. | Build on SvelteKit 3. Do not use experimental remote functions; Convex is the backend. |
| Convex free plan | 1M function calls/month, 1 GB database I/O/month, 0.5 GB storage, 1 GB file storage, 1 GB egress, 20 GB-hours action compute. "Free has hard resource caps"; after limits, "new mutations that attempt to commit more insertions or updates may fail". Free plan has no overage pricing; Starter does. | Stay on Free, never Starter, never add a card. Budget below. A quota hit shows as failing writes, so the client must handle it (see Failure modes). |
| Randomness in mutations | `Math.random()` in queries and mutations is a seeded generator so that functions are deterministic and can be retried. The docs do not say whether `crypto.getRandomValues` is also seeded there. Actions are not bound by determinism. | Shuffle in an internal action, never in a mutation. |
| Auth with Svelte | Convex documents two Svelte paths, both community-maintained: Better Auth via `@convex-dev/better-auth` plus `@mmailaender/convex-better-auth-svelte` (needs a SvelteKit server route and `hooks.server.ts`; requires Convex 1.25+; guide targets SvelteKit 3), and Convex Auth via `@mmailaender/convex-auth-svelte`. Hosted providers (Clerk, WorkOS, Auth0) have no Svelte wrapper. **Update (npm registry, 2026-11-23):** `@convex-dev/auth` is at 2.1.0 (2.0.0 released 2026-11-12). 2.x installs as a Convex component, includes a Google sign-in method, and ships a framework-agnostic browser client (`@convex-dev/auth/browser`, `AuthClient` with an SPA mode). The community `@mmailaender/convex-auth-svelte` 0.1.4 only supports Convex Auth 0.0.x and SvelteKit 2, so it is not used. | Author decision D1 below. |
| Document limits | 1 MiB per document; 16 MiB function arguments. | Not a constraint at this scale. |

Sources: [Convex runtimes](https://docs.convex.dev/functions/runtimes), [Convex limits](https://docs.convex.dev/production/state/limits), [Convex pricing](https://www.convex.dev/pricing), [Convex Svelte auth](https://docs.convex.dev/client/svelte/authentication), [Better Auth SvelteKit guide](https://labs.convex.dev/better-auth/framework-guides/sveltekit), [SvelteKit 3 on Netlify changelog](https://www.netlify.com/changelog/2026-10-01-sveltekit-3/).

### Glossary

*   **Room**: a lobby with a join code, settings, a lock flag, a member list and
    up to 8 seats. Lives until everyone leaves or its last game ends with
    nobody starting another.
*   **Game**: one continuous session in a room. Everyone starts with the
    starting stack; chips and debts carry from hand to hand; it ends with a
    result. A new game in the same room starts everyone fresh.
*   **Hand**: one deal, from ante to showdown or until everyone but one folds.
*   **Street** (betting round): preflop, flop, turn or river. The brief's word
    "round" meant hand; this document uses "hand".
*   **Seat states**: `empty`, `active` (dealt in), `sitting_out` (keeps chips,
    not dealt in), `away` (set by a passed skip vote; like sitting out until
    the player taps "I'm back"), `spectator` (in the room, no seat or joined
    mid-hand; dealt in from the next hand).
*   **Game action**: a state change in the poker rules: ready, check, call, bet,
    raise, fold, all-in, borrow, sit out, return, and a vote result being
    applied. Emotes, pokes and casting a vote are not game actions. Only game
    actions reset the 2-hour idle timer.
*   **The dealer (house)**: a built-in pseudo-player. Lends chips, collects
    repayments, pockets leftover chips, keeps an earnings record. Cannot sign
    in, sit, vote or be voted on.

### Architecture overview

```text
 Phone browser (SvelteKit 3 SPA, Svelte 5, Tailwind)
 ┌──────────────────────────────────────────────────────────────┐
 │ Table UI: static SVG layers + animated cards/chips/dealer     │
 │ Animation queue  <- plays numbered events in order           │
 │ Staging tray (local only) -> sends one confirmed intent      │
 │ convex-svelte: useQuery(tableView), useQuery(mySeat)          │
 └───────────────▲──────────────────────────────┬───────────────┘
                 │ live query results (WebSocket)│ mutations (intents)
 ┌───────────────┴──────────────────────────────▼───────────────┐
 │ Convex                                                        │
 │  public functions (thin): auth check -> decode intent ->     │
 │     load secret state -> engine.apply() -> write views/events │
 │  internal action: shuffleDeck (OS randomness)                 │
 │  scheduler: vote expiry, idle 2h check, next-hand start       │
 │  tables: rooms, members, games, gameSecrets, tableViews,      │
 │          seatViews, decks, votes, ledger, results, ...        │
 └───────────────────────────────┬───────────────────────────────┘
                                 │ imports (pure TypeScript only)
 ┌───────────────────────────────▼───────────────────────────────┐
 │ Shared pure modules (no Convex, no Svelte, no Effect)         │
 │  engine-core: game-module contract, event & error types       │
 │  games/holdem: rules reducer, hand evaluator, side pots,      │
 │                loans, views                                   │
 │  chips: chip bank (amount <-> denominations)                  │
 │  votes: vote rules                                            │
 │  games/shedding: type-only stub (classic mode)                │
 └───────────────────────────────────────────────────────────────┘
```

The rule modules are plain TypeScript with no framework imports, enforced by a
lint rule. Convex functions are thin adapters around them. The client imports
only types and pure display helpers from them (for example, card names); it
never runs a rule function.

### Game-module contract

Every game (Hold'em now, the shedding game later) implements one interface.
Rooms, seats, votes, restore, the event transport, the effects system and the
rules panel depend only on this interface.

```text
interface GameModule<State, Intent, Settings> {
  id: "holdem" | "shedding"
  rulesVersion: number
  settingsSchema            // defaults, limits, shown on the create screen
  rulesSummary(settings)    // text blocks for the rules panel
  setup(settings, seats, deck) -> { state, events }
  apply(state, actor, intent, deck?) -> { state, events } | RuleError
  pendingActors(state) -> SeatId[]     // a set, not one seat
  forcedAction(state, seat, "skip") -> Intent   // used by passed skip votes
  viewFor(state, viewer: SeatId | "public") -> View   // only place hidden info is filtered
  isOver(state) -> boolean
  summarize(state) -> ResultRow[]      // fixed per-player summary for history
  effectTier(event) -> "none" | "flourish" | "moment" | "takeover"
}
```

`pendingActors` returns a set because the shedding game has moments where
several players may act at once (calling "one card left", challenging a wild
draw). `viewFor` takes a viewer so the two-sided-deck mode can show the back
face of your cards to opponents. Cards are opaque small integers; each game's
renderer draws them.

### Data model (Convex tables)

Split by who may read each table. Nothing in "server-only" is ever returned
by a public query.

| Table | Readable by clients? | Contents |
| --- | --- | --- |
| `users` | own row | Auth identity, display name, avatar URL, lifetime net (in starting-stack units) for the loan cap. |
| `rooms` | members | Code, game type, settings, `lockedAt`, `creatorId`, `status` (`lobby`, `playing`, `closed`), `currentGameId`, `carryOverChip` (0 or 5). |
| `roomMembers` | members | Room, user, seat number or none, seat state, `kickedUntil`. |
| `games` | members (header only) | Room, `gameType`, `rulesVersion`, `schemaVersion`, settings snapshot, loan terms snapshot, status, `lastActionAt`, `handNo`. |
| `gameSecrets` | **server-only** | Full engine state (deck order, all hole cards, burned cards). |
| `decks` | **server-only** | Pre-shuffled deck for the next hand, keyed by game and hand number. |
| `tableViews` | members | One small document per game: the public view (board, pots, stacks, bets, turn, seat states, debts) plus a ring buffer of the last 20 public events with sequence numbers. Target size about 2–3 KB. |
| `seatViews` | the seat's owner only | One document per seat: hole cards, legal actions with amounts, the last 20 private events. |
| `eventArchive` | **server-only** | Every event for the game, for disputes and future replays. Never read by live queries. |
| `votes` | members | One active vote per room: type, target, caller, confirmed list, `confirmUntil` (10 s after creation), eligible voter list (frozen when confirmation closes, then extended by late voters), yes/no lists, `expiresAt`, the turn number it targets, status. |
| `emotes` | members | Short-lived rows (room, seat, emote id, time); deleted after 30 seconds by a scheduled cleanup. |
| `ledger` | **server-only** | Append-only rows: lend, repay, interest accrual, pocket, write-off. Source of truth for debts and dealer earnings. |
| `results` | own rows (for now) | Fixed per-player summary at game end, plus one row for the dealer. Raw and normalised (divided by starting stack). |
| `usage` | **server-only** | Running counters of mutations and approximate bytes read, per day. |
| `clientErrors` | **server-only** | Rate-limited error reports from browsers. |

Every client-facing query takes the user from `ctx.auth`, never from an
argument, and goes through one shared wrapper that checks room membership.

### How one action flows

1.  The player builds an intent locally (for example, tapping chips into the
    staging tray). Nothing is sent yet.
2.  They confirm. The client sends `act({ gameId, expectedSeq, intent })`, where
    `expectedSeq` is the sequence number of the last event it has seen.
3.  The `act` mutation: reads the user from auth; checks membership and seat;
    rejects if `expectedSeq` is stale; decodes the intent; loads
    `gameSecrets`; calls `holdem.apply`; on a rule error throws a typed
    `ConvexError` with a code; otherwise writes the new secret state, the new
    `tableViews` document, the `seatViews` documents that changed, the archive
    events and `lastActionAt`. All in one transaction.
4.  Convex re-runs the subscribed queries. Each phone receives the new table
    view (with its newest events) and, if changed, its own seat view.
5.  Each phone's animation queue plays events whose sequence numbers are newer
    than the last one it played. If it is more than 20 events behind (or just
    loaded), it skips animation and draws the current view. This is also how
    session restore works.
6.  The player's own gesture (chip toss) starts at tap time. If the server
    rejects the action, the dealer pushes the chips back.

### Shuffling

At the end of each hand (and at game start), the `act` mutation schedules an
internal action, `shuffleDeck(gameId, handNo + 1)`. The action builds a
52-card deck with a Fisher-Yates shuffle using `crypto.getRandomValues` and
rejection sampling (no modulo bias), then calls an internal mutation that
stores it in `decks` only if no deck exists yet for that hand (so a retried
action cannot replace a deck). The next hand's start reads and deletes it. The
shuffle runs during the showdown animation, so it adds no visible wait. If the
deck is not ready when the hand should start, the hand waits for it.

The rules engine never generates randomness; the deck is an input. Tests pass
fixed decks.

### Hand lifecycle

```text
room: lobby ──(all seated players Ready, at least 2)──> playing ──> closed
                       ^                                   │
                       └──── new game (any seated player) ─┘ (after a game ends)

game: dealing -> preflop -> flop -> turn -> river -> showdown -> between_hands
          ^                                                         │
          └────────── next hand (scheduled, after 6 s) ─────────────┘
      any state ──(end-game vote passes, or 2 h idle)──> ended
```

*   **Starting a game**: every seated player taps Ready; when at least 2 are
    seated and all of them are Ready, the dealer shuffles and deals. Anyone who
    has not tapped Ready can be removed from their seat by a kick vote.
*   **Next hand**: starts automatically 6 seconds after the previous hand
    ends, if at least 2 seats are `active` with chips. A full-screen takeover
    on one phone does not delay the server.
*   **Not enough players**: the game stays in `between_hands` until two
    players can play (someone returns or borrows).
*   **Game ends mid-hand** (vote or idle timer): the hand is cancelled and
    each player gets back exactly what they put into it. Then the game ends.
*   **Game end**: one `settleGame` function, used by every way a game ends,
    writes the result rows and ledger write-offs in one transaction.
*   **Mid-game joiners** become spectators and are dealt in from the next hand
    if a seat is free. A ninth person spectates.
*   **Leaving**: a player who closes the tab keeps their seat and chips. A
    player who taps Leave is folded from the current hand, and their stack and
    debt are frozen into the game result.
*   **Kick**: folds the player's current hand (chips already in the pot stay
    there), removes them from the seat, freezes their result, and bars them
    from rejoining this room until the game ends.
*   **Two tabs, one account**: both tabs show the same seat. Either can act;
    `expectedSeq` stops a double action.

### Poker rules (v1)

*   **Forced bets**: ante 5 from every active player each hand (default). With
    blinds enabled (default 5 and 10), the ante is still taken first, then the
    two players after the button post blinds. Heads-up with blinds, the button
    posts the small blind.
*   **Button**: moves one occupied, active seat clockwise each hand.
*   **First to act**: ante only, the first active player left of the button on
    every street. With blinds, preflop starts left of the big blind; later
    streets left of the button.
*   **Minimum bet**: the larger of the ante and the smallest chip (5 with
    defaults); the big blind when blinds are on.
*   **Minimum raise**: the size of the previous bet or raise on this street.
    An all-in for less does not reopen betting for players who have already
    acted.
*   **Cannot cover the ante**: the player is all-in for what they have, and a
    side pot forms.
*   **Side pots**: computed from each player's total contribution, as a pure
    function, tested by property tests.
*   **Showdown**: every hand still in is revealed automatically and ranked by
    the server. If everyone else folded, the winner's cards stay hidden unless
    they tap Show during the between-hands pause.
*   **Odd chips**: a pot split that leaves less than one smallest chip per
    winner keeps the remainder in the middle for the next hand's pot. At game
    end, the remainder becomes the room's `carryOverChip` for the next game's
    first pot; if the room closes instead, the dealer pockets it.
*   **Hand evaluator**: written in-house in pure TypeScript (best 5 of 7 by
    checking all 21 combinations), returning rank and the five cards used, so
    the showdown can highlight them. Tested against known fixtures including
    the A-2-3-4-5 straight and a board that plays for everyone.

### Chips (the chip bank)

The rules engine works only in amounts (whole numbers, all multiples of the
smallest chip). A separate pure module, the chip bank, decides which physical
chips move. It works like a real dealer's tray:

*   Each player's stack is stored as counts per denomination. The pot is stored
    as counts too, so the right chips slide to the winner.
*   **Paying**: the player's tossed chips go to the pot. If they overpaid, the
    dealer gives change from the tray.
*   **The dealer's tray** holds unlimited chips of every denomination and only
    ever swaps chips for others of equal value, so it never creates or
    destroys value. This removes the "pot cannot make change" problem.
*   **Choosing chips** for one-tap buttons, change and payouts: use the
    largest denominations first. With the default set (5, 10, 25, 50) this
    always gives the fewest chips. Custom denominations at room creation must
    each be a multiple of the smallest one, so an exact answer always exists.
*   **Staging tray rules** (client display, server-checked): if the tossed
    value is less than the call, the tray says how much more is needed. If it
    equals the call, Call. If it is more, two buttons: "Call X (Y change)" and
    "Raise to Z" (disabled with a reason if Z is below the minimum raise).
*   Every chip move is an event (`toss`, `change`, `payout`, `breakChip`) so
    each phone animates the same chips.
*   Property test: the value of all stacks plus all pots stays constant
    within a hand, apart from loans and pocketing, which are ledger entries.

### House loans and the dealer's earnings

Proposed formulas (to be approved with this section). S is the starting stack
(360 by default).

*   **When**: only between hands, only when the player's stack is 0. Borrowing
    is an explicit tap that shows the amount, the interest and the cap. A
    broke player who does not borrow sits out.
*   **Amount**: the player chooses any multiple of 5 up to their remaining cap.
*   **Cap on total debt**: `S/2 + max(0, lifetimeNet) × S/4`, at most `2 × S`,
    where `lifetimeNet` is the player's net result in all earlier games, in
    starting-stack units. New and losing players get `S/2` (180 by default).
    The cap is read once at game start and stored in the game, so the rules
    engine never reads history.
*   **Interest**: 2% of the current debt each hand the player is dealt into,
    rounded up to 5. Total interest on one loan stops growing at the size of
    the loan.
*   **Repayment**: half of the player's profit from each pot they win (the
    amount won minus what they put in), rounded down to 5, up to the debt.
    Taken before the payout animation; the win animation shows the dealer's
    cut.
*   **At game end**: the net result is `final stack − S − remaining debt`.
    Unpaid debt is written off as the dealer's loss.
*   **Dealer's earnings for a game**: repayments collected − amounts lent +
    pocketed chips. Equivalent to interest collected − loans never repaid +
    pocketed chips.
*   All of this is recorded as ledger rows; the debt shown on a seat is a
    cached total.

### Voting

*   **Types**: kick, skip turn, end game, lock room, unlock room. One active
    vote per room.
*   **Who can call**: any seated player. In the lobby, lock and unlock are
    direct actions for the room creator; if the creator has left, they become
    votes.
*   **Eligible voters** (D3, check at vote time): when a vote is created, every
    open tab of a seated player receives it through the table view and
    automatically calls `confirmPresence(voteId)`. Casting a vote also
    confirms. The confirmation window closes after 10 seconds, or earlier once
    every seated player except the target has confirmed. The eligible list is
    then frozen: confirmed seated players, excluding the target. The caller's
    vote counts as yes. Votes cast during the confirmation window count.
*   **Late voters** (added 2026-11-23): any seated player other than the
    target who casts a vote before the 60 seconds end is added to the
    eligible list, even if their tab missed the confirmation window (for
    example, a phone that froze the tab while its owner was in another app).
    Early pass and early fail are re-checked against the enlarged list, so a
    late voter can stop a vote from passing early only if they vote before
    it has already passed.
*   **Passing early**: once the eligible list is frozen, as soon as yes votes
    are more than half of the eligible voters. Failing early: as soon as
    passing is impossible. Example: two players, one gone. The caller is the
    only eligible voter, so the vote passes when the 10-second window closes.
*   **At 60 seconds**: passes only if yes votes outnumber no votes and there
    are at least two yes votes. A tie fails.
*   **Skip turn** targets one specific turn. If the target acts first, the vote
    is cancelled. When it passes, the target checks if that is free and
    otherwise folds, and their seat becomes `away` so the table does not have
    to vote again every turn.
*   **Cooldowns** (proposed): a player cannot call another vote for 30 seconds
    after their last vote ends. A failed vote of the same type against the same
    target cannot be repeated for 3 minutes.
*   **Timing**: when a vote is created, the same mutation schedules
    `closeVote` at `expiresAt`. `closeVote` does nothing if the vote already
    closed early.
*   **Poke**: plays a sound and vibration on the target's phone if their tab is
    open (even in the background), and flashes the tab title. It cannot reach
    a closed tab. Rate-limited to once per 20 seconds per target.

### Who counts as "connected"

Decided in D3: there is no continuous presence tracking. "Connected" is
checked only when a vote opens (see Voting). Seats do not show online or
offline. Instead, the seat whose turn it is shows how long the table has been
waiting ("waiting 4m 12s"), counted from `turnStartedAt` in the table view; the
phone only formats this time for display.

### Idle auto-end

Each game has one scheduled check at `lastActionAt + 2 h`. When it runs, it
either ends the game (if no game action happened since) or schedules itself
again for the new `lastActionAt + 2 h`. Actions do not cancel and recreate
jobs.

### Client and rendering

*   **App type**: a static single-page app (`@sveltejs/adapter-static` with
    a fallback page, `ssr = false`), following D1. Every page sits behind
    sign-in and shows live data, so server rendering would give no benefit.
*   **Hosting** (author decision, 2026-11-23): Vercel Hobby plan (free,
    non-commercial use), serving the static build with a rewrite so every
    path (for example `/t/ABCDE`) returns the app. No Vercel functions are
    used. The SVG art is served from the same static host, not from Convex file storage, which has its own 1 GB egress limit.
*   **Art source** (decided during drafting): all v1 art is drawn in code as
    SVG and CSS, committed in the repository. No raster art, no sprite sheets,
    no art from Uno, Liar's Bar or Clash Royale. The look is a dim bar table:
    dark wood and green felt in perspective, a warm lamp pool from a radial
    gradient, a vignette, and slow smoke shapes. Art can be replaced later by
    swapping the files in `static/art/` and the art components.
*   **SVG performance rules** for the Adreno 610:
    *   Large static scenes (room, table, lamp light, smoke shapes) are
        standalone `.svg` files shown with `<img>` or as CSS backgrounds, so
        the browser draws them once as images. They are not inline SVG in the
        page.
    *   No SVG filters (`feGaussianBlur`, `feDropShadow`), no CSS `filter:
        blur`, no `backdrop-filter`, no `mix-blend-mode`, no animated
        `box-shadow`. Softness comes from gradients drawn into the SVG.
    *   Only `transform` and `opacity` are animated. No animated SVG path
        data or SVG attributes.
    *   Repeated small art (suits, chip faces, emotes) lives in SVG sprite
        files with `<symbol>` and is drawn with `<use>`.
*   **Layers** (bottom to top):
    1.  Static: room and table SVG images, with the lamp pool and vignette
        drawn in.
    2.  Ambient: two or three soft smoke SVG images drifting with slow
        `transform` animation, and the dealer. Paused when the tab is hidden
        or on the low-effects setting.
    3.  Interactive: cards, chips, seat pills, buttons. Cards are HTML
        elements with the rank as text and the suit from the suit sprite; the
        back is one SVG pattern. Card movement uses Svelte transitions
        (`crossfade`, `animate:flip`); chip movement uses the Web Animations
        API. Each chip stack is drawn as one element showing a few chips and a
        count.
    4.  Effects: one shared `<canvas>`, created the first time it is needed,
        for particle bursts (`canvas-confetti`). Takeovers are full-screen SVG
        compositions (for example, a neon "ROYAL FLUSH" sign and spotlights)
        animated with `transform` and `opacity`.
*   **The dealer** is an inline SVG character split into groups (body, head,
    each arm, each hand). Poses (idle, shuffle, deal, push chips, pocket chip,
    shrug) are CSS keyframe animations that rotate and move these groups. A
    shuffle shows card shapes riffling between the hands; a deal throws a
    card element from the dealer to a seat.
*   **Bouncers** are two SVG figures that slide in from the room's edges and
    close a door shape when the room is locked, and slide out when unlocked.
*   **Effects system**: listens to events, asks the game module for each
    event's tier (`flourish`, `moment`, `takeover`), and plays the matching
    effect. It knows nothing about poker. Takeovers are tap-to-skip. With
    `prefers-reduced-motion`, or on the low-effects setting, moments become
    flourishes and takeovers become moments.
*   **Quality tiers**: on start-up the client measures frame times for a short
    idle animation; if the 95th percentile is above 16.7 ms, it switches to
    low effects (no ambient smoke, fewer particles).
*   **Phone layout** (portrait first): your own seat fixed at the bottom with
    large cards and the action bar; opponents as compact pills around the oval
    (avatar, stack number, one status icon, debt badge); tap a pill for
    details. Stack totals are always numbers; chip art is decoration.
*   **Vote banner**: a non-blocking bar with Yes / No, a countdown and a live
    tally ("2 of 3 needed").
*   **Rules panel**: a bottom sheet with the hand-ranking chart and
    `rulesSummary(settings)` text.
*   **Join codes**: 5 characters from the 30-character alphabet
    `23456789ABCDEFGHJKMNPQRSTVWXYZ` (Crockford base32 without 0 and 1, so no
    0, O, 1, I, L or U; about 24 million codes). Typed input is upper-cased
    and spaces and dashes are removed. Codes are unique among open rooms, checked in the creating mutation with a retry
    on collision. Join attempts are rate-limited per user.
*   **In-app browsers**: detect common in-app browser user agents (Instagram,
    Facebook, LINE, others found in testing) and show "Open in your browser"
    with an Android intent link for Chrome, before showing Google sign-in.
*   **New versions**: the client sends its build version with each mutation; if
    the server is newer than the client supports, it rejects with
    `CLIENT_OUTDATED` and the client shows "New version, tap to reload".

### Usage budget (Goal 6)

Estimate for one 2-hour session with 8 players, about 60 hands, about 25
mutations per hand. To be re-measured from the Convex dashboard after the first
real session.

| Item | Function calls | Database I/O |
| --- | --- | --- |
| Game mutations (about 1,500, each reading about 5 KB and writing about 6 KB) | 1,500 | about 17 MB |
| Table view re-runs (1,500 × 8 phones, about 3 KB each) | 12,000 | about 36 MB |
| Seat view re-runs (about 3,000, about 1 KB each) | 3,000 | about 3 MB |
| Shuffle actions and deck writes (60) | 120 | small |
| Vote presence confirmations (D3: up to 8 per vote) | about 100 | small |
| Votes, emotes, pokes (rate-limited) | about 1,000 | about 2 MB |
| **Total per session** | **about 18,000** | **about 58 MB** |
| **Five sessions a month** | **about 90,000 (9% of 1M)** | **about 290 MB (29% of 1 GB)** |

This meets the 50% headroom goal only if the table view stays small and the
event archive, presence, emotes and votes stay out of the documents that the
table view query reads. A `usage` counter tracks the month; at 80% of either
limit, emotes stop being stored (they still show locally), and the dealer
shows a warning.

### Server code style

Decided in D2: no Effect in v1.

*   Public Convex functions check their arguments with Convex's `v`
    validators. Intents are one tagged union validator per game (for
    example `{ kind: "raise", to: number, chips: ChipCounts }`).
*   Rule functions return a tagged union: `{ ok: true, state, events }` or
    `{ ok: false, code, message }`. The Convex adapter turns an error result
    into a thrown `ConvexError`, so nothing written earlier in the mutation is
    kept.
*   The rule modules (`engine-core`, `games/*`, `chips`, `votes`) import
    nothing from Convex or Svelte. Enforced by a lint rule.
*   Every rule error has a code from one written list (`NOT_YOUR_TURN`,
    `BELOW_MIN_RAISE`, `STALE_STATE`, `ROOM_LOCKED`, `VOTE_COOLDOWN`, and so on),
    returned to the client as `ConvexError({ code, message })`.
*   Inside queries and mutations, nothing waits on a timer.

### Author decisions

#### D1. Sign-in library — decided: Option B, Convex Auth

Chosen by author on 2026-11-23. Consequences: the site is a static
single-page app (`adapter-static` with a fallback page, `ssr = false`); no
SvelteKit server code. Google OAuth is handled by Convex Auth's HTTP actions.
Convex Auth 2.x (2.1.0 at the time of writing) is used directly through its
framework-agnostic browser client, wrapped in a small Svelte module of our
own; no community adapter. Because 2.0 was released on 2026-11-12, the
first implementation step is a sign-in spike that must show: Google
sign-in on Android Chrome and iOS Safari, the session surviving a refresh and
a phone restart, and sign-out. If the spike fails, return to this decision.
Exact package versions are pinned.

Options as presented. All three use Google sign-in. All are free at this scale.

*   **Option A: Better Auth through the Convex component**
    (`@convex-dev/better-auth` + community `@mmailaender/convex-better-auth-svelte`).
    *   How it works: Better Auth stores users and sessions in Convex tables. A
        SvelteKit server route (`/api/auth/[...all]`) and `hooks.server.ts`
        pass auth requests and the session token between the browser and
        Convex.
    *   Trade-offs: actively developed; documented for SvelteKit 3. Needs a
        SvelteKit server, so the site must be hosted on Vercel or Cloudflare
        Workers rather than as plain static files; every page load and auth
        call uses the host's free request quota.
    *   Fails when: the community Svelte adapter falls behind a Better Auth or
        SvelteKit release, or the free host's request limits are reached
        (unlikely at this scale).
*   **Option B: Convex Auth** (`@convex-dev/auth` + community
    `@mmailaender/convex-auth-svelte`).
    *   How it works: the auth library runs entirely inside Convex (HTTP
        actions handle the Google redirect). The site can be plain static
        files.
    *   Trade-offs: no SvelteKit server needed; static hosting with no request
        limits. (Presented at the time as pre-1.0; corrected later: version
        2.x was released in November 2026.) Convex's own Svelte guidance leads
        with Better Auth.
    *   Fails when: Convex Auth stops being maintained, or a Google session bug
        like the one reported in the past returns and the community adapter
        cannot work around it.
*   **Option C: A hosted provider** (Clerk, WorkOS AuthKit or Auth0) through
    `convex-svelte`'s low-level `setupAuth()`.
    *   How it works: the provider hosts sign-in and issues tokens; Convex
        checks them.
    *   Trade-offs: the provider handles security updates. No Svelte wrapper,
        so the token glue is written by hand. Some providers need a domain you
        own for production, and some features are paid.
    *   Fails when: the free plan changes, or a needed feature needs a paid
        plan or a custom domain.

#### D2. How Effect fits in Convex functions — decided: remove Effect from v1

Chosen by author on 2026-11-23, after review found no v1 requirement that
needs Effect: Convex validators check argument shapes, the rules engine
returns coded errors as a tagged union, and each mutation is one short
synchronous step. This reverses brief decision 1 ("Effect on the server
only"). Effect can be added later behind the same adapter layer without
touching the rule modules.

Options as originally presented:

*   **Option A: Convex validators outside, Effect inside.** Each public
    function checks the outer shape with Convex's `v` validators (room ID and
    a tagged union of intents), then runs an Effect program synchronously
    (`Effect.runSync`) that decodes the details with Effect Schema, calls the
    rules, and maps typed errors to `ConvexError`.
    *   Trade-offs: keeps Convex's generated client types; two schema layers
        to keep in step (outer shape and details).
    *   Fails when: the two schema layers drift and Convex accepts an intent
        that Effect then rejects with a confusing error.
*   **Option B: Effect Schema as the only schema, through `confect`** (a
    community library that turns Effect Schema into Convex validators and
    wraps functions in Effect).
    *   Trade-offs: one schema per intent; Effect throughout the server code.
        Depends on a third-party library whose maturity is unknown.
    *   Fails when: `confect` lags behind Convex or Effect releases, blocking
        upgrades.
*   **Option C: Effect Schema only, no Effect runtime.** Use
    `Schema.decodeUnknownSync` for intent decoding and plain TypeScript for
    the rest.
    *   Trade-offs: smallest bundle and simplest code; keeps typed decoding.
        Gives up Effect's typed error channel and composition, which was part
        of the reason for choosing Effect.
    *   Fails when: server logic grows (shedding game, more vote types) and
        hand-written error plumbing becomes repetitive.

#### D3. How the server knows who is connected — decided: Option C, check at vote time

Chosen by author on 2026-11-23. Accepted costs: a vote's result can be
decided no earlier than 10 seconds after it opens (unless everyone confirms
sooner), and seats show time waited rather than online status. Amended on
2026-11-23 (author): late voters count, so a phone that missed the
confirmation window can still vote within the 60 seconds. This was chosen over
visibility-change reports and a 30-second heartbeat; neither helps a tab that
the phone has frozen in the background, and the heartbeat costs about 2,000
calls per session.

Options as presented:

*   **Option A: Heartbeat.** Each open, visible tab calls a tiny `heartbeat`
    mutation every 30 seconds and when the tab becomes visible or hidden. A
    player counts as connected if their last heartbeat was within 45 seconds.
    No query subscribes to heartbeats; vote eligibility and seat badges read
    them when needed, and the table view's badge is updated only when someone
    crosses the 45-second line.
    *   Trade-offs: always-current "disconnected" badges; up to about 2,000
        extra function calls per session.
    *   Fails when: phones throttle background timers so heavily that a player
        with the tab open in the background shows as disconnected.
*   **Option B: Convex presence component** (`@convex-dev/presence`).
    *   Trade-offs: maintained code for heartbeats and online lists; clients
        subscribe to presence lists, which adds query re-runs and I/O on top of
        the heartbeats.
    *   Fails when: its subscription costs push the session over the usage
        budget, or its model (rooms and users) does not match seats.
*   **Option C: Check only when needed.** No continuous presence. When a vote
    starts, every open tab automatically confirms within 10 seconds, and only
    confirmed players are eligible. The idle seat's badge shows "waiting
    4m 12s" from the turn start time instead of a connection state.
    *   Trade-offs: no idle cost. Votes take up to 10 extra seconds to open,
        and seats cannot show whether someone is actually connected.
    *   Fails when: a player's phone is slow to confirm and they lose their
        vote, or the group wants to see who is online before calling a vote.

## Alternatives Considered

Rejections are the author's unless marked otherwise. Options rejected in D1,
D2 and D3 are summarised here; their full descriptions are in the Technical
Plan.

### Backend and platform

#### Alternative A: Firebase (Firestore + Cloud Functions)

*   **Pros**: Widely used; generous free reads; built-in Google sign-in.
*   **Cons**: Keeping all rules on the server needs Cloud Functions, which
    require the paid Blaze plan with a card attached. Clients talk to the
    database directly, so hiding hole cards depends on per-player documents
    and security rules rather than on server code.
*   **Reason for Rejection**: Rejected by author: needs a paid plan for server
    logic, which conflicts with the $0 / $5 ceiling, and makes hidden-card
    privacy harder to get right.

#### Alternative B: Cloudflare Durable Objects (one object per room)

*   **Pros**: One long-lived object per room holds state in memory with
    WebSockets; low latency; SQLite storage per object.
*   **Cons**: Auth, the sync protocol, reconnection and session restore are all
    hand-built. No reactive queries.
*   **Reason for Rejection**: Rejected by author: preferred a managed reactive
    backend where refresh and reconnect come from re-subscribing to queries.
    (The brief noted that cost was not the deciding factor; Durable Objects
    on the Workers free plan also cannot bill without a card.)

#### Alternative C: Server-rendered SvelteKit

*   **Pros**: Faster first paint for public pages.
*   **Cons**: Every page is behind sign-in and shows live data, so server
    rendering adds a server, auth cookie handling and hosting request limits
    for no visible gain.
*   **Reason for Rejection**: Rejected by author through D1 (Convex Auth
    allows a static single-page app). Raised by reviewers in the brief.

#### Alternative D: Better Auth or a hosted sign-in provider (D1 options A and C)

*   **Pros**: Better Auth is actively developed and documented for SvelteKit
    3. A hosted provider handles security updates.
*   **Cons**: Better Auth needs a SvelteKit server route, so the site cannot be
    plain static files. Hosted providers have no Svelte wrapper and may need a
    custom domain or paid features.
*   **Reason for Rejection**: Rejected by author in D1: chose Convex Auth so the
    site stays static. Accepted risk: Convex Auth 2.0 is a new major version
    (November 2026) and the Svelte wrapper is our own code; a sign-in spike
    runs first.

#### Alternative E: Effect on the server (D2 options A, B and C)

*   **Pros**: Typed error channel, Effect Schema decoding, composition for
    multi-step server logic.
*   **Cons**: Duplicates Convex's argument validators; adds code to every
    Convex function; one more style to learn. No v1 requirement needs it.
*   **Reason for Rejection**: Rejected by author in D2: Convex validators plus
    rule functions that return coded errors cover v1. Can be added later
    behind the adapter layer.

#### Alternative F: Continuous presence (D3 options A and B)

*   **Pros**: Seats show live online or offline badges; votes open instantly
    with a known voter list.
*   **Cons**: Up to about 2,000 extra function calls per session for
    heartbeats; the presence component adds subscription reads on top.
    Background tabs on phones may look offline anyway.
*   **Reason for Rejection**: Rejected by author in D3: chose to check presence
    only when a vote opens, with no ongoing cost.

#### Alternative G: Shuffle inside the mutation

*   **Pros**: One step; no scheduled action; no separate `decks` table.
*   **Cons**: Convex seeds `Math.random()` in mutations so functions can be
    retried with the same result; the docs do not say whether
    `crypto.getRandomValues` is seeded there. A predictable shuffle is the
    worst possible bug in a card game.
*   **Reason for Rejection**: Rejected during drafting on documented runtime
    behaviour: the shuffle runs in an internal action with OS randomness.
    Raised by reviewers in the brief.

#### Alternative H: 3D rendering

*   **Pros**: Closer to the look that inspired the project.
*   **Cons**: A simple 3D scene can run on an Adreno 610, but battery drain,
    heat over a two-hour session, download size and art cost are much
    higher.
*   **Reason for Rejection**: Rejected by author: performance on a Moto G52 is
    the top priority. 2D drawn in perspective was chosen.

#### Alternative I: Use an existing free poker site

*   **Pros**: PokerNow runs private Hold'em by link on phones, with a ledger
    and rebuys, at no cost and no build time.
*   **Cons**: No bar atmosphere, no house rules (real chips, house loans,
    votes), no shedding-game modes, no ownership.
*   **Reason for Rejection**: Rejected by author: the atmosphere and the
    house rules are the reason for the project. Raised by the zoom-out
    reviewer in the brief.

### Access and accounts

#### Alternative J: Guest accounts

*   **Pros**: One less step for a friend joining for the first time.
*   **Cons**: No stable identity for history, results, loan caps or kicks.
*   **Reason for Rejection**: Rejected by author: every player signs in with
    Google so history and results belong to a person.

#### Alternative K: Allowlist or invite-only membership

*   **Pros**: Strangers cannot sign in, guess codes or use free-tier quota.
*   **Cons**: Someone has to maintain the list or the invites; friends of
    friends cannot simply join.
*   **Reason for Rejection**: Rejected by author: friends of friends should be
    able to join by code or link; the table can kick anyone by vote and lock
    the room. Raised by reviewers in the brief.

#### Alternative L: In-site invites and a friends list in v1

*   **Pros**: Invite someone already on the site without sharing a code.
*   **Cons**: Needs a friends list or an online list, which costs build time
    and either quota (online list) or a social graph (friends list); an
    online list of strangers invites spam.
*   **Reason for Rejection**: Rejected by author for v1 as too much work;
    kept as a future improvement.

### Table rules

#### Alternative M: Host powers to kick, skip and end

*   **Pros**: Instant, no vote needed.
*   **Cons**: One person controls the table; if the host disconnects, nobody
    can act.
*   **Reason for Rejection**: Rejected by author: all in-game actions go
    through votes; the creator only sets settings and the lock before the
    game starts.

#### Alternative N: Turn timer that checks or folds automatically

*   **Pros**: The table never waits on an idle player.
*   **Cons**: Acts for a player who did not choose it; a phone call or a slow
    decision gets punished.
*   **Reason for Rejection**: Rejected by author: the table waits; skip votes,
    sit-out, away state and pokes handle idle players. Raised by the zoom-out
    and design reviewers in the brief.

#### Alternative O: Blinds by default

*   **Pros**: Forces action every hand; standard Hold'em.
*   **Cons**: Not how the group wants to play.
*   **Reason for Rejection**: Rejected by author: ante 5 is the default;
    blinds are a room option. Accepted risk: ante-only hands can feel flat.

#### Alternative P: Chip values only, with denominations drawn for display

*   **Pros**: No change-making or per-denomination pots in any code.
*   **Cons**: The chip mix in a stack changes on its own between updates;
    tossing a specific chip and getting change back loses its meaning.
*   **Reason for Rejection**: Rejected by author: the rules engine uses plain
    amounts, but a separate chip bank tracks real denominations so tossing a
    25 and getting change back is real. Raised by the zoom-out reviewer in the
    brief.

#### Alternative Q: Rebuy counter instead of house loans

*   **Pros**: Much simpler: a rebuy button and a count, labelled "debt".
*   **Cons**: No interest, repayment or loan-shark dealer.
*   **Reason for Rejection**: Rejected by author: house loans with interest,
    pot-profit repayment, a capped amount and dealer earnings were kept.
    Raised by the zoom-out reviewer in the brief.

#### Alternative R: Player-to-player loans in v1

*   **Pros**: More banter; lenders set terms.
*   **Cons**: Needs negotiation UI, trust rules and more ledger cases.
*   **Reason for Rejection**: Rejected by author for v1; kept as a future
    improvement.

--------------------------------------------------------------------------------

## Non-Functional Requirements

### Security and privacy

**Threat model.** Who might try what, and what stops them.

| Who | What they try | What stops it |
| --- | --- | --- |
| A player with developer tools | Read other hands or the deck from network traffic | Hidden cards live only in `gameSecrets`, `decks` and other seats' `seatViews`. Public queries read only `tableViews` and the caller's own `seatViews` row. Leak tests cover every public query. |
| A player with developer tools | Send a bet they cannot afford, act out of turn, act twice | Every mutation reads the user from `ctx.auth`, checks the seat and turn, checks `expectedSeq`, and runs the rules on the server. The client only sends intents. |
| A player with developer tools | Call a query with someone else's user ID | No public function takes a user ID as an argument; identity comes only from `ctx.auth`. |
| A player | Predict the shuffle | The deck is shuffled in an action with OS randomness before the hand and stored server-only. The engine never generates randomness. |
| A stranger with a code or link | Join and disrupt | Kick vote; room lock; kicked players cannot rejoin until the game ends; join attempts rate-limited. |
| A stranger | Guess codes | 30^5 (about 24 million) codes, few rooms open at once, join attempts rate-limited per user. A correct guess only lets them knock on a room the table can lock or kick them from. |
| Anyone | Spam votes, emotes or pokes to burn quota | Rate limits per user (`@convex-dev/rate-limiter`) and vote cooldowns; emote rows deleted after 30 seconds; usage counter disables emote storage at 80% of quota. |
| The project owner | Read hands from the Convex dashboard | Not prevented. Stated openly in the README and on the sign-in screen's "About" text. |
| Anyone | Use the end-to-end test sign-in method on the real site | The test method is added to the auth configuration only when `E2E_TEST_AUTH` is `1`, which is set only on the `dev` deployment. `access.test.ts` checks that the production auth configuration contains only Google. |

**Data kept.** Google display name, email and avatar URL (from sign-in),
game settings, results and ledger rows, event archive. Nothing is shared with
third parties. Event archive rows are deleted 90 days after their game ends;
client error rows after 30 days; results and ledger rows are kept for the
future leaderboard.

**Secrets.** Google OAuth client ID and secret and Convex Auth's signing keys
are Convex environment variables, never committed. The repository holds only
`PUBLIC_CONVEX_URL` in `.env.example`.

### Performance

The numbers in Goal 5 are the requirement: 95th-percentile frame time at or
under 16.7 ms during dealing, chip movement and showdown effects on a Moto G52;
Interaction to Next Paint under 200 ms; first load at most 150 KB of
compressed JavaScript and 500 KB of art. Measured with Chrome remote DevTools
on a real G52 and checked again before each release.

### Cost

Goal 6 and the usage budget in the Technical Plan. Free plans only; no card on
Convex or Vercel.

### Failure modes

| Failure | What players see | What the system does |
| --- | --- | --- |
| Convex free-plan limit reached | "The dealer is on break" banner; actions disabled | Writes fail with a quota error, which the client recognises. State is in the database, so the game continues when the quota resets. The usage counter warns at 80%. |
| Phone loses connection | Small "reconnecting" badge; table frozen at last state | `convex-svelte` reconnects and re-subscribes; the table jumps to the current state. |
| Player closes the tab on their turn | "Waiting for Sam, 2m 10s" on their seat | Nothing automatic. Others can poke, or vote to skip or kick. |
| Shuffle action fails or is slow | Dealer keeps shuffling | The next hand waits for the deck; the action is retried once by a scheduled call; if no deck after 30 seconds, `startHand` schedules a new shuffle. |
| Stale action (double tap, two tabs) | The second tap does nothing; a short "already done" message if needed | `expectedSeq` mismatch is rejected with `STALE_STATE`. |
| Vote target acts during a skip vote | Banner closes with "Sam acted" | The vote is cancelled because the turn it targeted has passed. |
| New version deployed while phones are open | "New version, tap to reload" | Mutations from old clients are rejected with `CLIENT_OUTDATED` when the minimum client version is raised. |
| Rules change deployed during a game | "House rules changed; this game ends after this hand" | Games store `rulesVersion`. If the deployed rules version differs, the game ends at the next hand boundary through `settleGame`. |
| Google sign-in blocked in an in-app browser | "Open in your browser" screen | Shown before the sign-in button; offers an Android Chrome intent link and a copy-link button. |
| Convex Auth bug after an upgrade | Sign-in fails or sessions drop | Package versions are pinned; upgrades are tested against the sign-in checklist before deploy. |

### Rollout and rollback

*   Two Convex deployments: `dev` for development, `prod` for play. One
    Google OAuth client per deployment.
*   Order of a release: deploy backend changes that only add fields or
    functions; deploy the frontend; then remove old paths in a later release.
    Schema changes use the widen, migrate, narrow pattern.
*   Avoid deploying `prod` while a game is running. The README's release
    checklist says to check the Convex dashboard for games in `playing`.
*   Rollback: promote the previous frontend deployment in Vercel; for the backend, redeploy the previous commit with
    `npx convex deploy`. Backward-compatible schema changes make this safe.

--------------------------------------------------------------------------------

### Additional Resources

*   [concepts_brief.md](../../concepts_brief.md): brainstorm brief, Goldfish
    review findings and author decisions 1 to 24.
*   [Convex runtimes](https://docs.convex.dev/functions/runtimes),
    [Convex limits](https://docs.convex.dev/production/state/limits),
    [Convex pricing](https://www.convex.dev/pricing),
    [Convex Svelte authentication](https://docs.convex.dev/client/svelte/authentication),
    [Convex Auth Google provider](https://labs.convex.dev/auth/config/oauth/google).
*   [SvelteKit 3 release notes](https://svelte.dev/blog) (October 2026).
*   CS2 vote-kick behaviour used as the model for voting:
    [esports.gg guide](https://esports.gg/news/counter-strike-2/how-to-vote-kick-in-cs2-explained).

### Future Improvements

*   **The shedding game** (classic, harsh stacking, two-sided deck) as a second
    game module.
*   **Leaderboard and history screens**, reading only the `results` table, with
    the dealer as an entry.
*   **In-site invites** and a friends or "played with" list.
*   **Player-to-player loans** using the same ledger.
*   **Deck commit-reveal**: publish a hash of the deck at the deal and the deck
    after the hand, so players can check the shuffle was not changed.
*   **Escalating ante** room setting for groups who find ante-only hands flat.
*   **Painted art** replacing the SVG art, file for file.
*   **Web Push for pokes**, so a poke can reach a closed tab.
*   **Effect on the server** if server logic grows into multi-step work.

--------------------------------------------------------------------------------

## Detailed Implementation Plan

### Conventions

*   Package manager: pnpm. All dependency versions pinned exactly (no `^`).
*   TypeScript strict mode everywhere.
*   Convex functions live in `src/convex/` (set in `convex.json`), as the
    Convex SvelteKit guides recommend.
*   Pure modules live under `src/lib/{engine-core,games,chips,votes,shared}`.
    Convex code imports them with relative paths (not the `#lib` alias) so the
    Convex bundler needs no alias setup. Svelte code uses `#lib`.
*   Cards are integers 0 to 51: `suit * 13 + (rank - 2)`, suits in the order
    clubs, diamonds, hearts, spades; ranks 2 to 14 (ace high).
*   Amounts are integers in chip units (1 = 1 chip value, so a 5 chip is 5).
*   Error codes are string constants in one file and shared by server and
    client.
*   Every task below ends with its tests passing before the next starts.

### Build order

1.  **Sign-in spike** (gate for D1): scaffold, Convex Auth with Google,
    deploy to Vercel, run the sign-in checklist on a real Android phone
    and an iPhone. Stop and revisit D1 if it fails.
2.  **Pure rules**: engine contract, chip bank, Hold'em reducer, evaluator,
    side pots, loans, views, vote rules, shedding stub. Unit and property
    tests. No UI.
3.  **Server wiring**: schema, wrappers, rooms and join codes, game
    mutations and queries, shuffle action, votes, scheduler jobs. `convex-test`
    tests, including leak tests.
4.  **Table UI (plain)**: lobby, table layout, seats, cards, chips, action
    bar, staging tray, animation queue, session restore. Placeholder shapes.
5.  **Table features**: vote banner, loan dialog, result card, rules sheet,
    sit out and away, poke, in-app browser notice, reload prompt, quota
    notice.
6.  **Art and effects**: SVG room, table, smoke, dealer poses, bouncers,
    chip and suit sprites, effects layer with three tiers, quality probe.
7.  **Performance pass** on a Moto G52 against Goal 5; fix until it passes.
8.  **Emotes**: emote sprite, emote bar, bubbles, rate limits, cleanup.
9.  **End-to-end tests** (lowest priority): Playwright tests against the
    `dev` deployment using a test-only sign-in method.

### Target Files to Create/Modify

#### Root and configuration

##### 1. `package.json` (Create)

*   **Type / Scope**: Project manifest.
*   **Proposed Changes**: Dependencies, pinned to exact current versions at
    scaffold time: `svelte` (5.57.1 or later), `@sveltejs/kit` (3.x),
    `@sveltejs/adapter-static`, `@sveltejs/vite-plugin-svelte` (7.x), `vite`
    (8.x), `typescript` (6.x), `tailwindcss` and `@tailwindcss/vite` (4.x),
    `convex` (1.48 or later, required by Convex Auth 2.x), `convex-svelte`,
    `@convex-dev/auth` (2.x), `convex-helpers`,
    `@convex-dev/rate-limiter`, `canvas-confetti`. Dev dependencies: `vitest`,
    `fast-check`, `convex-test`, `@edge-runtime/vm` (needed by `convex-test`),
    `svelte-check`, `eslint`, `typescript-eslint`, `eslint-plugin-svelte`,
    `prettier`, `prettier-plugin-svelte`, `@playwright/test`, `vercel`.
    `"packageManager": "pnpm@<exact version>"` so Vercel and contributors use
    pnpm. `"imports": { "#lib/*":
    "./src/lib/*" }` for the SvelteKit 3 alias. Scripts: `dev` (Vite and
    `convex dev` together), `build`, `check` (`svelte-check`), `lint`,
    `format`, `test` (Vitest), `test:coverage`, `test:e2e` (Playwright),
    `deploy:web` (`vercel deploy --prod`),
    `deploy:convex` (`convex deploy`). Node engine 22.17 or later.

##### 2. `pnpm-lock.yaml` (Create)

*   **Type / Scope**: Lockfile.
*   **Proposed Changes**: Generated by pnpm; committed so builds are
    repeatable.

##### 3. `vite.config.ts` (Create)

*   **Type / Scope**: Build configuration (SvelteKit 3 keeps its config here).
*   **Proposed Changes**: SvelteKit plugin with `adapter-static`
    (`fallback: "index.html"`, pages and assets to `build/`), Tailwind plugin,
    Vitest settings (environment `node` for pure modules, `edge-runtime` for
    `src/convex/**/*.test.ts`), coverage thresholds from the Verification Plan,
    and a `define` for `__APP_VERSION__` from `package.json`.

##### 4. `tsconfig.json` (Create)

*   **Type / Scope**: TypeScript configuration.
*   **Proposed Changes**: Extends SvelteKit's generated config; `strict`,
    `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`.

##### 5. `convex.json` (Create)

*   **Type / Scope**: Convex project configuration.
*   **Proposed Changes**: `{ "functions": "src/convex/" }`.

##### 6. `eslint.config.js` (Create)

*   **Type / Scope**: Lint configuration.
*   **Proposed Changes**: TypeScript and Svelte rules. `no-restricted-imports`
    for `src/lib/{engine-core,games,chips,votes,shared}/**`: may not import
    `convex`, `convex/*`, `svelte`, `svelte/*`, `#lib/components/*`, or
    anything under `src/convex` or `src/routes`. For `src/routes/**` and
    `src/lib/components/**`: may import only `types`, `views`, `effects`,
    `rules-summary` and `index` exports of `games/*`, never `apply`,
    `setup`, `evaluator`, `pots` or `loans`, so the client cannot run rules.

##### 7. `.prettierrc` (Create)

*   **Type / Scope**: Formatting configuration.
*   **Proposed Changes**: Prettier with the Svelte plugin; defaults otherwise.

##### 8. `vercel.json` (Create)

*   **Type / Scope**: Vercel static hosting configuration.
*   **Proposed Changes**: `installCommand: "pnpm install --frozen-lockfile"`,
    `buildCommand: "pnpm build"`, `outputDirectory: "build"`, and a rewrite of
    every path that is not a file to `/index.html` so `/t/ABCDE` serves the
    app. Long cache headers for hashed assets under `/_app/immutable/`.

##### 9. `.env.example` (Create)

*   **Type / Scope**: Environment template.
*   **Proposed Changes**: `PUBLIC_CONVEX_URL=`. Comment listing the Convex
    environment variables set in the dashboard, never in files:
    `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`, `SITE_URL`, `JWT_PRIVATE_KEY`,
    `JWKS`, `MIN_CLIENT_VERSION`, and `E2E_TEST_AUTH` (set to `1` only on the
    `dev` deployment).

##### 10. `.gitignore` (Create)

*   **Type / Scope**: Git ignore rules.
*   **Proposed Changes**: `node_modules`, `build`, `.svelte-kit`, `.env`,
    `.env.local`, `coverage`, `.vercel`, `playwright-report`, `test-results`. `src/convex/_generated` is
    committed (Convex's recommendation).

##### 11. `README.md` (Modify)

*   **Type / Scope**: Project documentation.
*   **Proposed Changes**: What shuffle is; local setup (pnpm, Convex dev
    deployment, Google OAuth client for localhost); commands; the release
    checklist (no games in `playing`, backend before frontend, sign-in
    checklist after auth upgrades); the statement that whoever has Convex
    dashboard access can read hands; links to the design doc and
    `docs/operations.md`.

##### 12. `docs/operations.md` (Create)

*   **Type / Scope**: Operations guide.
*   **Proposed Changes**: Setting up Google OAuth clients for `dev` and `prod`;
    Convex environment variables; deploying to Vercel (project settings,
    `PUBLIC_CONVEX_URL` per environment); reading usage on the
    Convex dashboard; what to do at 80% quota; how to raise
    `MIN_CLIENT_VERSION`; the Moto G52 performance measurement steps (Chrome
    remote DevTools, recording a deal, reading frame times and INP); the
    sign-in checklist (Android Chrome, iOS Safari, refresh, phone restart,
    sign-out, in-app browser notice).

##### 13. `docs/designs/shuffle.md` (Create)

*   **Type / Scope**: This design document, finalised.
*   **Proposed Changes**: Copied from `design_draft.md` at finalisation.

#### App shell and routes

##### 14. `src/app.html` (Create)

*   **Type / Scope**: HTML shell.
*   **Proposed Changes**: Viewport meta with `viewport-fit=cover`,
    `theme-color` matching the room's dark colour, preload of the room and
    table SVGs, no web fonts (system UI font stack to save load size).

##### 15. `src/app.css` (Create)

*   **Type / Scope**: Global styles.
*   **Proposed Changes**: Tailwind import; colour and spacing tokens (felt,
    wood, brass, lamp, chip colours); `prefers-reduced-motion` and
    `.low-effects` overrides that shorten or disable ambient animations;
    `touch-action: manipulation` on interactive elements to avoid tap delay.

##### 16. `src/app.d.ts` (Create)

*   **Type / Scope**: Ambient types.
*   **Proposed Changes**: `__APP_VERSION__` declaration.

##### 17. `src/routes/+layout.ts` (Create)

*   **Type / Scope**: Route options.
*   **Proposed Changes**: `export const ssr = false; export const prerender =
    false;` so every page renders in the browser.

##### 18. `src/routes/+layout.svelte` (Create)

*   **Type / Scope**: Root layout.
*   **Proposed Changes**: `setupConvex(PUBLIC_CONVEX_URL)`; starts the auth
    client from `#lib/auth/authClient.svelte`; shows `InAppBrowserNotice`
    instead of the app when detected; shows `ReloadPrompt` on
    `CLIENT_OUTDATED`; shows `QuotaNotice` on quota errors; registers
    `window.onerror` and `unhandledrejection` to call `reportClientError`
    (rate-limited client side to 5 per session).

##### 19. `src/routes/+page.svelte` (Create)

*   **Type / Scope**: Home page.
*   **Proposed Changes**: Signed out: title, short description, "Sign in with
    Google", the dashboard-access note. Signed in: "New poker table" (to
    `/create`), a join-code input (5 boxes, auto-advance, paste support,
    normalised with `shared/joinCode`), and the user's rooms that are still
    open.

##### 20. `src/routes/create/+page.svelte` (Create)

*   **Type / Scope**: Room creation and settings review.
*   **Proposed Changes**: Form generated from `holdem.settingsSchema`: chip
    denominations and counts (default 4 each of 5, 10, 25, 50), ante, blinds on
    or off and their sizes, loan interest and repayment share shown read-only
    with defaults, lock on or off. Shows the generated rules summary before
    creating. Calls `rooms.create` and goes to `/t/{code}`.

##### 21. `src/routes/t/[code]/+page.svelte` (Create)

*   **Type / Scope**: The room page (lobby and table).
*   **Proposed Changes**: Normalises the code; calls `rooms.join` once; then
    subscribes to `rooms.get`, `games.tableView` and `games.mySeat`. Shows
    `LobbyPanel` while the room is in `lobby` and `Table` while `playing`. Shows
    "This table is locked", "Room not found" or "You were removed from this
    game" states from error codes. The share link is this URL.

#### Shared pure modules

##### 22. `src/lib/engine-core/contract.ts` (Create)

*   **Type / Scope**: Game-module contract.
*   **Proposed Changes**: The `GameModule<State, Intent, Settings>` interface
    from the Technical Plan; `SeatId`, `Viewer`, `RuleResult<State>` (`{ ok:
    true, state, events } | { ok: false, code, message }`), `EffectTier`,
    `ResultRow`.

##### 23. `src/lib/engine-core/events.ts` (Create)

*   **Type / Scope**: Event types.
*   **Proposed Changes**: `GameEvent` base (`seq`, `handNo`, `type`,
    `visibility: "public" | { seat }`, payload). Helpers to split events into
    public and per-seat lists.

##### 24. `src/lib/engine-core/errors.ts` (Create)

*   **Type / Scope**: Error codes.
*   **Proposed Changes**: The full list: `NOT_SIGNED_IN`, `NOT_A_MEMBER`,
    `ROOM_NOT_FOUND`, `ROOM_LOCKED`, `ROOM_FULL`, `KICKED`, `NOT_SEATED`,
    `NOT_YOUR_TURN`, `STALE_STATE`, `ILLEGAL_ACTION`, `BELOW_MIN_BET`,
    `BELOW_MIN_RAISE`, `INSUFFICIENT_CHIPS`, `CHIPS_MISMATCH`,
    `LOAN_NOT_ALLOWED`, `LOAN_OVER_CAP`, `VOTE_ACTIVE`, `VOTE_COOLDOWN`,
    `VOTE_NOT_ELIGIBLE`, `VOTE_CLOSED`, `NOT_CREATOR`, `GAME_NOT_RUNNING`,
    `RATE_LIMITED`, `CLIENT_OUTDATED`, `INVALID_CODE`. Each with a short
    player-facing message.

##### 25. `src/lib/engine-core/cards.ts` (Create)

*   **Type / Scope**: Card encoding.
*   **Proposed Changes**: `rankOf`, `suitOf`, `cardName` (for display and
    tests), `fullDeck()` returning 0 to 51.

##### 26. `src/lib/shared/joinCode.ts` (Create)

*   **Type / Scope**: Join-code helpers.
*   **Proposed Changes**: `ALPHABET` (30 characters), `normalise(input)`,
    `isValid(code)`, `randomCode(randomInt)` (the caller supplies randomness,
    so the module stays pure).

##### 27. `src/lib/shared/version.ts` (Create)

*   **Type / Scope**: Client version.
*   **Proposed Changes**: Exports `APP_VERSION` as an integer build number
    compared against `MIN_CLIENT_VERSION` on the server.

##### 28. `src/lib/chips/types.ts` (Create)

*   **Type / Scope**: Chip types.
*   **Proposed Changes**: `Denominations` (sorted list), `ChipCounts` (map
    from denomination to count), `ChipMove` events (`toss`, `change`,
    `payout`, `breakChip`).

##### 29. `src/lib/chips/bank.ts` (Create)

*   **Type / Scope**: Chip bank (pure).
*   **Proposed Changes**: `valueOf(counts)`; `validateDenominations(list)`
    (each a multiple of the smallest); `chooseChips(stack, amount)` (largest
    first from the player's own stack; if the stack cannot pay exactly,
    returns the smallest overpay plus the change); `makeChange(amount)` (from
    the dealer's tray, largest first); `pay(stack, tossed, owed)` returning new
    stack, pot additions and change; `payout(potCounts, amount)` returning
    chips to the winner, breaking chips through the tray when needed;
    `addTo` and `subtract` for counts. Every function returns `ChipMove`
    events.

##### 30. `src/lib/chips/staging.ts` (Create)

*   **Type / Scope**: Staging-tray label logic (pure, display only).
*   **Proposed Changes**: `describeStaged(tossedValue, toCall, minRaiseTo,
    stack)` returning one of: `needMore(amount)`, `call`, `callOrRaise(change,
    raiseTo, raiseAllowed, reason)`, `allIn`. Used by the client to label
    buttons; the server repeats the real checks.

##### 31. `src/lib/games/holdem/types.ts` (Create)

*   **Type / Scope**: Hold'em types.
*   **Proposed Changes**: `HoldemSettings`, `HoldemState` (seats, stacks as
    amounts and `ChipCounts`, button, street, board, hole cards, bets,
    contributions, pots with `ChipCounts`, carry-over remainder, debts, loan
    terms snapshot, hand number, `turnStartedAt`), `HoldemIntent` (`ready`,
    `check`, `call`, `bet`, `raise`, `fold`, `allIn`, each betting intent with
    optional `tossed: ChipCounts`; `borrow { amount }`, `sitOut`, `return`,
    `show`), `HoldemEvent` union, `PublicView`, `SeatView`.

##### 32. `src/lib/games/holdem/settings.ts` (Create)

*   **Type / Scope**: Settings schema and defaults.
*   **Proposed Changes**: Defaults (denominations 5, 10, 25, 50, 4 each; ante 5;
    blinds off, 5 and 10 when on; interest 200 basis points; repayment share
    50%; cap rule constants), limits (2 to 8 seats; at most 6 denominations;
    ante 0 to 100), and `validateSettings`.

##### 33. `src/lib/games/holdem/setup.ts` (Create)

*   **Type / Scope**: Game setup.
*   **Proposed Changes**: `setup(settings, seats, loanCaps, carryOver)` builds
    the initial state with starting stacks as `ChipCounts`; `startHand(state,
    deck)` takes the ante (and blinds), moves the button, deals two cards per
    active seat, burns and stores the remaining deck, and emits `shuffle`,
    `ante`, `blind` and `deal` events.

##### 34. `src/lib/games/holdem/betting.ts` (Create)

*   **Type / Scope**: Betting rules.
*   **Proposed Changes**: `toCall`, `minBet`, `minRaiseTo`, `legalActions(state,
    seat)` (with amounts for the action bar), `nextToAct`, `isStreetOver`,
    reopening rules for short all-ins, first-to-act rules for ante only and
    blinds (including heads-up).

##### 35. `src/lib/games/holdem/pots.ts` (Create)

*   **Type / Scope**: Side pots (pure).
*   **Proposed Changes**: `buildPots(contributions, foldedSeats)` returning
    pots with amounts and eligible seats; `splitPot(amount, winners,
    smallestChip, buttonSeat)` returning shares and the remainder that stays
    for the next hand.

##### 36. `src/lib/games/holdem/evaluator.ts` (Create)

*   **Type / Scope**: Hand evaluator.
*   **Proposed Changes**: `evaluate5(cards)` returning category (high card to
    straight flush; royal flush is a straight flush to the ace, labelled
    separately for effects) and tie-break ranks; `best5of7(cards)` checking all
    21 combinations and returning the best category, ranks and the five
    cards; `compare(a, b)`.

##### 37. `src/lib/games/holdem/showdown.ts` (Create)

*   **Type / Scope**: Showdown and payout.
*   **Proposed Changes**: Ranks every remaining hand per pot, splits pots,
    applies loan repayment (half of profit, rounded down to the smallest chip,
    up to the debt), produces `reveal`, `win`, `repay`, `payout`, `oddChip`
    events, and uses `chips/bank` for chip moves.

##### 38. `src/lib/games/holdem/loans.ts` (Create)

*   **Type / Scope**: Loan rules.
*   **Proposed Changes**: `capFor(startingStack, lifetimeNetUnits)` = `S/2 +
    max(0, net) × S/4`, at most `2 × S`, rounded down to the smallest chip;
    `canBorrow(state, seat)` (between hands, stack 0, under cap);
    `borrow(state, seat, amount)`; `accrueInterest(state)` (2% of debt per
    dealt hand, rounded up to the smallest chip, interest capped at the loan
    principal); `repayment(profit, debt)`. Emits `loan`, `interest`, `repay`
    events that the Convex adapter copies into the ledger.

##### 39. `src/lib/games/holdem/apply.ts` (Create)

*   **Type / Scope**: The reducer.
*   **Proposed Changes**: `apply(state, actor, intent, deck?)`: checks turn and
    legality, applies chip payment through `chips/bank` (rejecting
    `CHIPS_MISMATCH` if tossed chips are not in the stack), advances streets,
    deals board cards from the stored deck, triggers showdown, handles
    `sitOut`, `return`, `borrow`, `show`, and the forced skip (check if free,
    otherwise fold, then mark `away`). Also `cancelHand(state)` (refund each
    player's contribution for a game ended mid-hand) and `endGame(state)`.

##### 40. `src/lib/games/holdem/views.ts` (Create)

*   **Type / Scope**: Views (the only hidden-information filter).
*   **Proposed Changes**: `viewFor(state, "public")` returning board, pots,
    stacks, bets, button, turn, `turnStartedAt`, seat states, debts and cards
    revealed at showdown; `viewFor(state, seat)` returning that seat's hole
    cards and `legalActions`. Never includes the deck or other hole cards.

##### 41. `src/lib/games/holdem/summary.ts` (Create)

*   **Type / Scope**: Result summary.
*   **Proposed Changes**: `summarize(state)` returning per-player rows (final
    stack, debt, loans taken, interest paid, net raw, net in starting-stack
    units) and the dealer's row (lent, repaid, pocketed, net).

##### 42. `src/lib/games/holdem/effects.ts` (Create)

*   **Type / Scope**: Event to effect-tier mapping.
*   **Proposed Changes**: `effectTier(event)`: flourish for check, call, fold,
    high card and pair wins; moment for two pair through four of a kind,
    all-in, loan, bust to zero; takeover for straight flush and royal flush.
    Also the effect id per event (for example `win.fullHouse`).

##### 43. `src/lib/games/holdem/rules-summary.ts` (Create)

*   **Type / Scope**: Rules panel text.
*   **Proposed Changes**: `rulesSummary(settings)` returning sections: hand
    rankings (in order, with example cards), how a hand goes, this room's
    forced bets, minimum bet and raise, loans with this room's numbers, votes,
    the 2-hour end.

##### 44. `src/lib/games/holdem/index.ts` (Create)

*   **Type / Scope**: Module export.
*   **Proposed Changes**: Exports the `holdem: GameModule` object built from the
    files above, with `id: "holdem"` and `rulesVersion: 1`.

##### 45. `src/lib/games/registry.ts` (Create)

*   **Type / Scope**: Game registry.
*   **Proposed Changes**: Maps `gameType` to its module. Only `holdem` in v1.

##### 46. `src/lib/games/shedding/stub.ts` (Create)

*   **Type / Scope**: Type-only stub for the classic shedding mode.
*   **Proposed Changes**: State, intent (play, draw, choose colour, call "one
    card left", catch) and settings types, and a `GameModule` object whose
    functions throw "not implemented". Exists to prove the contract fits a game
    with several possible actors and per-face visibility. Not registered.

##### 47. `src/lib/votes/rules.ts` (Create)

*   **Type / Scope**: Vote rules (pure).
*   **Proposed Changes**: `canCall(type, caller, target, room, history, now)`
    (one active vote, caller cooldown 30 s, same type and target 3 min,
    creator lobby rule); `freezeEligible(seated, confirmed, target)`;
    `addLateVoter(vote, voter)` (seated, not the target, before expiry);
    `outcome(vote, now)` returning `open | passed | failed` using early pass
    (yes > half of eligible after confirmation closes), early fail, and the
    timeout rule (yes > no and yes at least 2).

#### Convex backend

##### 48. `src/convex/convex.config.ts` (Create)

*   **Type / Scope**: Convex components.
*   **Proposed Changes**: Registers the Convex Auth 2.x component
    (`@convex-dev/auth/convex.config`) and `@convex-dev/rate-limiter`.

##### 49. `src/convex/schema.ts` (Create)

*   **Type / Scope**: Database schema.
*   **Proposed Changes**: Convex Auth tables plus the tables in the Technical
    Plan's data model, with indexes: `rooms.by_code_status`,
    `roomMembers.by_room`, `roomMembers.by_room_user`,
    `roomMembers.by_user`, `games.by_room`, `seatViews.by_game_user`,
    `decks.by_game_hand`, `votes.by_room_status`, `emotes.by_room_time`,
    `ledger.by_user`, `ledger.by_game`, `results.by_user`, `results.by_game`,
    `eventArchive.by_game_seq`, `usage.by_day`. Every game document carries
    `schemaVersion: 1`.

##### 50. `src/convex/auth.config.ts` (Create)

*   **Type / Scope**: Convex Auth configuration.
*   **Proposed Changes**: Token issuer configuration from `CONVEX_SITE_URL`,
    following the Convex Auth 2.x setup guide.

##### 51. `src/convex/auth.ts` (Create)

*   **Type / Scope**: Convex Auth setup.
*   **Proposed Changes**: Convex Auth 2.x setup with its Google method; when
    `E2E_TEST_AUTH` is `1`, also its username-password method for test
    players. A profile hook stores display name and avatar URL in `users`.
    Exact setup calls follow the 2.x documentation at scaffold time.

##### 52. `src/convex/http.ts` (Create)

*   **Type / Scope**: HTTP routes.
*   **Proposed Changes**: Adds Convex Auth's HTTP routes (OAuth callback). No
    other routes.

##### 53. `src/convex/lib/functions.ts` (Create)

*   **Type / Scope**: Function wrappers.
*   **Proposed Changes**: Built with `convex-helpers` custom functions:
    `userQuery` and `userMutation` (require sign-in, load the user, check
    `clientVersion` argument against `MIN_CLIENT_VERSION`), `memberQuery` and
    `memberMutation` (also require membership of the room or game argument,
    loaded once). Every public function uses one of these; a test fails if any
    exported public function does not.

##### 54. `src/convex/lib/errors.ts` (Create)

*   **Type / Scope**: Error helper.
*   **Proposed Changes**: `fail(code)` throws `ConvexError({ code, message })`
    using `engine-core/errors`.

##### 55. `src/convex/lib/gameStore.ts` (Create)

*   **Type / Scope**: Load and save game state.
*   **Proposed Changes**: `loadGame(ctx, gameId)` reads `games` and
    `gameSecrets`; `commit(ctx, gameId, result)` writes the new secret state,
    the `tableViews` document (public view plus the last 20 public events),
    changed `seatViews` (with the last 20 private events), `eventArchive`
    rows, ledger rows for loan events, and `lastActionAt` for game actions.
    Assigns sequence numbers.

##### 56. `src/convex/lib/usage.ts` (Create)

*   **Type / Scope**: Usage counter.
*   **Proposed Changes**: `count(ctx, kind, approxBytes)` adds to today's
    `usage` row; `monthTotals(ctx)`; `nearLimit(ctx)` (80% of 1M calls or 1 GB
    I/O, constants in this file).

##### 57. `src/convex/lib/rateLimits.ts` (Create)

*   **Type / Scope**: Rate limits.
*   **Proposed Changes**: Named limits: join attempts 10 per minute per user;
    emotes 1 per 2 seconds per user; pokes 1 per 20 seconds per target;
    `reportClientError` 5 per minute per user; room creation 5 per hour per
    user.

##### 58. `src/convex/users.ts` (Create)

*   **Type / Scope**: User functions.
*   **Proposed Changes**: `me` query (name, avatar, open rooms).

##### 59. `src/convex/rooms.ts` (Create)

*   **Type / Scope**: Room functions.
*   **Proposed Changes**: `create(settings, locked)` (validates settings,
    generates a unique code with retries, seats the creator); `join(code)`
    (rate-limited; rejects locked, kicked; adds member as spectator);
    `get(roomId)`; `takeSeat(seatNo)`; `leaveSeat`; `setReady(ready)` (starts
    the game when at least 2 seated and all ready); `setLockInLobby(locked)`
    (creator only, lobby only; otherwise `NOT_CREATOR` or use a vote);
    `startNewGame` (any seated player after a game ends; applies
    `carryOverChip`); internal `closeIfEmpty`.

##### 60. `src/convex/games.ts` (Create)

*   **Type / Scope**: Game functions.
*   **Proposed Changes**: Queries `tableView(gameId)` and `mySeat(gameId)`.
    Mutations `act(gameId, expectedSeq, intent)`, `borrow(gameId, amount)`,
    `show(gameId)`. Internal mutations `startHand(gameId)` (consumes the deck;
    waits if missing), `scheduleNextHand` (6 s after hand end),
    `idleCheck(gameId)` (self-rescheduling 2-hour check), `settleGame(gameId,
    reason)` (cancels a running hand, writes `results` and ledger write-offs,
    sets `carryOverChip` or pockets it, updates users' lifetime net),
    `applyForcedSkip(gameId, seat, turnNo)`, `kickPlayer(gameId, userId)`.
    Checks `rulesVersion` at each hand start.

##### 61. `src/convex/shuffle.ts` (Create)

*   **Type / Scope**: Shuffle action.
*   **Proposed Changes**: Internal action `shuffleDeck(gameId, handNo)`:
    Fisher-Yates with `crypto.getRandomValues` and rejection sampling; calls
    internal mutation `storeDeck` (inserts only if no deck exists for that
    game and hand). Internal mutation `requestShuffle` schedules it, with a
    30-second retry check.

##### 62. `src/convex/votes.ts` (Create)

*   **Type / Scope**: Vote functions.
*   **Proposed Changes**: `call(roomId, type, target?)` (uses
    `votes/rules.canCall`; schedules `closeConfirmation` at +10 s and
    `closeVote` at +60 s); `confirmPresence(voteId)`; `cast(voteId, yes)`
    (adds a late voter to the eligible list when needed);
    internal `closeConfirmation` (freezes eligibility, checks early outcome),
    `closeVote` (idempotent); `applyOutcome` (kick, forced skip, end game via
    `settleGame`, lock or unlock with a `bouncers` event). Votes are shown to
    clients through a `votes` field in `rooms.get`, not through the table view.

##### 63. `src/convex/social.ts` (Create)

*   **Type / Scope**: Pokes and emotes.
*   **Proposed Changes**: `poke(gameId, targetSeat)` (rate-limited; writes
    `pokedAt` on the target's `seatViews`); `emote(roomId, emoteId)`
    (rate-limited; skipped when `usage.nearLimit`); internal `cleanupEmotes`
    (deletes rows older than 30 s); query `recentEmotes(roomId)` (last 10
    seconds).

##### 64. `src/convex/clientErrors.ts` (Create)

*   **Type / Scope**: Client error reporting.
*   **Proposed Changes**: `report(message, stack, url, version)` (rate-limited,
    truncated to 4 KB); internal `prune` (rows older than 30 days).

##### 65. `src/convex/crons.ts` (Create)

*   **Type / Scope**: Scheduled maintenance.
*   **Proposed Changes**: Daily: prune `eventArchive` rows of games ended more
    than 90 days ago, `clientErrors` older than 30 days, and rooms closed more
    than 7 days ago. Nothing more frequent than daily.

##### 66. `src/convex/_generated/*` (Create, generated)

*   **Type / Scope**: Convex generated code.
*   **Proposed Changes**: Generated by `convex dev`; committed.

#### Client logic

##### 66a. `src/lib/auth/authClient.svelte.ts` (Create)

*   **Type / Scope**: Svelte binding for Convex Auth 2.x.
*   **Proposed Changes**: Creates one `AuthClient` from
    `@convex-dev/auth/browser` in `spa` mode with `defaultStorage`
    (`localStorage`) and the deployment URL as the storage namespace; passes
    its token getter to `convex-svelte`'s `setupAuth`; exposes reactive
    `isLoading`, `isAuthenticated`, `signInWithGoogle()` (using the OAuth
    client helper from `@convex-dev/auth`) and `signOut()`. About 100 lines;
    replaces the community adapter.

##### 67. `src/lib/auth/inAppBrowser.ts` (Create)

*   **Type / Scope**: In-app browser detection.
*   **Proposed Changes**: `detectInAppBrowser(userAgent)` matching markers for
    Instagram, Facebook (`FBAN`, `FBAV`), Messenger, LINE, Snapchat and TikTok
    (`musical_ly`, `BytedanceWebview`); `chromeIntentUrl(url)` for Android.

##### 68. `src/lib/net/act.ts` (Create)

*   **Type / Scope**: Mutation helpers.
*   **Proposed Changes**: Wraps mutations to add `clientVersion` and
    `expectedSeq`, maps `ConvexError` codes to messages, recognises quota
    errors and `CLIENT_OUTDATED`, and exposes a reactive `pending` flag so
    buttons disable while a request is in flight.

##### 69. `src/lib/table/animationQueue.svelte.ts` (Create)

*   **Type / Scope**: Event playback (Svelte 5 runes class).
*   **Proposed Changes**: Holds the last played `seq`; on each new table view
    or seat view, merges public and private events by `seq`, plays newer ones
    in order through registered handlers, and jumps to the current view if
    more than 20 behind or on first load. Exposes `displayedState` that
    components draw from, so the screen changes in step with animations.

##### 70. `src/lib/table/staging.svelte.ts` (Create)

*   **Type / Scope**: Staging tray state.
*   **Proposed Changes**: Local list of tossed chips, `clear`, and the label
    from `chips/staging.describeStaged`. Sends the confirmed intent through
    `net/act`.

##### 71. `src/lib/table/layout.ts` (Create)

*   **Type / Scope**: Seat positions.
*   **Proposed Changes**: Positions for 2 to 8 seats around an oval in
    portrait and landscape, with the viewer always at the bottom.

#### Components

All components draw from `displayedState`; none of them compute rules.

##### 72. `src/lib/components/table/Table.svelte` (Create)

*   **Type / Scope**: Table scene.
*   **Proposed Changes**: Stacks the four layers, places seats with
    `table/layout`, hosts `Dealer`, `Board`, `Pot`, `MySeat`, `ActionBar`,
    `VoteBanner`, `EffectsLayer`, `Bouncers`.

##### 73. `src/lib/components/table/Seat.svelte` (Create)

*   **Type / Scope**: Opponent pill.
*   **Proposed Changes**: Avatar, name, stack number, one status icon
    (to act, folded, all-in, sitting out, away, spectator), debt badge, the
    "waiting 2m 10s" timer when it is their turn, tap for details (vote to
    skip or kick, poke).

##### 74. `src/lib/components/table/MySeat.svelte` (Create)

*   **Type / Scope**: The player's own seat.
*   **Proposed Changes**: Large hole cards, own `ChipStack` (tappable chips
    for the staging tray), debt, sit out and "I'm back" buttons.

##### 75. `src/lib/components/table/Card.svelte` (Create)

*   **Type / Scope**: Card.
*   **Proposed Changes**: Face (rank text and suit from the suit sprite) or
    back; flip with a `transform` rotation.

##### 76. `src/lib/components/table/ChipStack.svelte` (Create)

*   **Type / Scope**: Chip stack.
*   **Proposed Changes**: Shows up to 5 chips per denomination from the chip
    sprite plus a count; emits taps per denomination when interactive.

##### 77. `src/lib/components/table/Board.svelte` and `Pot.svelte` (Create)

*   **Type / Scope**: Community cards and pots.
*   **Proposed Changes**: Board cards with deal-in transitions; main and side
    pots as chip stacks with amounts; carry-over remainder shown as a lone
    chip.

##### 78. `src/lib/components/table/ActionBar.svelte` (Create)

*   **Type / Scope**: Action buttons.
*   **Proposed Changes**: From `legalActions`: Fold, Check or Call X, Bet or
    Raise with quick amounts (minimum, half pot, pot, all-in), and a link to
    the staging tray. Disabled while a request is pending.

##### 79. `src/lib/components/table/StagingTray.svelte` (Create)

*   **Type / Scope**: Staging tray.
*   **Proposed Changes**: Tossed chips, live label, "Call X (Y change)" and
    "Raise to Z" buttons, Clear.

##### 80. `src/lib/components/table/VoteBanner.svelte` (Create)

*   **Type / Scope**: Vote banner.
*   **Proposed Changes**: Calls `confirmPresence` as soon as a vote appears;
    Yes / No; countdown; tally ("2 of 3 needed"); result line.

##### 81. `src/lib/components/table/LoanDialog.svelte` (Create)

*   **Type / Scope**: Borrowing.
*   **Proposed Changes**: Shows cap, interest and repayment terms; amount
    picker in steps of the smallest chip; Borrow button.

##### 82. `src/lib/components/table/ResultCard.svelte` (Create)

*   **Type / Scope**: End-of-game results.
*   **Proposed Changes**: Per player: final stack, debt, net; the dealer's net;
    "New game" button.

##### 83. `src/lib/components/table/RulesSheet.svelte` (Create)

*   **Type / Scope**: Rules bottom sheet.
*   **Proposed Changes**: Renders `rulesSummary(settings)`; opens from a
    button on the table; does not block the action bar.

##### 84. `src/lib/components/table/LobbyPanel.svelte` (Create)

*   **Type / Scope**: Lobby.
*   **Proposed Changes**: Code in large letters, Share button
    (`navigator.share`, copy fallback), seats to pick, Ready toggles, lock
    toggle for the creator, settings summary.

##### 85. `src/lib/components/system/InAppBrowserNotice.svelte`, `ReloadPrompt.svelte`, `QuotaNotice.svelte` (Create)

*   **Type / Scope**: System notices.
*   **Proposed Changes**: The three full-screen or banner states from the
    failure-modes table.

#### Art (SVG) and effects

##### 86. `static/art/room.svg`, `static/art/table.svg`, `static/art/smoke-1.svg`, `static/art/smoke-2.svg` (Create)

*   **Type / Scope**: Static scene art.
*   **Proposed Changes**: Back wall, shelves and lamp; the oval table in
    perspective with wood rim and felt, lamp pool and vignette as radial
    gradients; two soft smoke shapes. Each file at most 60 KB uncompressed;
    no filters.

##### 87. `static/art/chips.svg`, `static/art/suits.svg`, `static/art/card-back.svg`, `static/art/emotes.svg` (Create)

*   **Type / Scope**: Sprite sheets of `<symbol>`s.
*   **Proposed Changes**: One chip symbol per default denomination plus a
    generic tinted chip for custom ones; four suits; one card back; 8 emotes
    (laugh, cry, angry, cool, thumbs up, money bag, skull, clap), all
    original.

##### 88. `src/lib/components/art/Dealer.svelte` (Create)

*   **Type / Scope**: Dealer character.
*   **Proposed Changes**: Inline SVG with groups for body, head, arms and
    hands; `pose` prop (idle, shuffle, deal, push, pocket, shrug) mapped to
    CSS keyframes on those groups; a `deal(toSeat)` method that throws a card
    element. Original design: a waistcoat, sleeve garters and a visor.

##### 89. `src/lib/components/art/Bouncers.svelte` (Create)

*   **Type / Scope**: Bouncers.
*   **Proposed Changes**: Two SVG figures and a door; lock and unlock
    animations triggered by `bouncers` events.

##### 90. `src/lib/effects/EffectsLayer.svelte` (Create)

*   **Type / Scope**: Effects host.
*   **Proposed Changes**: Receives events from the animation queue, looks up
    tier and effect id through the game module, plays from the registry;
    takeovers cover the screen and skip on tap.

##### 91. `src/lib/effects/registry.ts` (Create)

*   **Type / Scope**: Effect implementations.
*   **Proposed Changes**: Effect id to implementation: CSS class
    animations for flourishes, short SVG and particle combinations for
    moments, full-screen SVG compositions for takeovers (straight flush, royal
    flush). Low-effects mapping (takeover to moment, moment to flourish).

##### 92. `src/lib/effects/particles.ts` (Create)

*   **Type / Scope**: Particle helper.
*   **Proposed Changes**: Loads `canvas-confetti` with a dynamic import on
    first use, one shared canvas, particle count scaled by quality tier.

##### 93. `src/lib/effects/quality.svelte.ts` (Create)

*   **Type / Scope**: Quality tier.
*   **Proposed Changes**: Reads `prefers-reduced-motion`; a 2-second frame-time
    probe on the first table load; a stored user toggle (`localStorage`,
    wrapped in try/catch); exposes `lowEffects`.

##### 94. `src/lib/components/table/EmoteBar.svelte` and `EmoteBubble.svelte` (Create)

*   **Type / Scope**: Emotes (build step 8).
*   **Proposed Changes**: A button opening 8 emotes; bubbles over the sender's
    seat for 2 seconds; mute per player.

#### Tests

##### 95. `src/lib/games/holdem/evaluator.test.ts` (Create)

*   **Type / Scope**: Unit tests.
*   **Proposed Changes**: Every category; kickers; A-2-3-4-5 straight; board
    plays for everyone; ties; best five cards returned.

##### 96. `src/lib/games/holdem/pots.test.ts` (Create)

*   **Type / Scope**: Property tests (fast-check).
*   **Proposed Changes**: Side pots sum to total contributions; no player wins
    more than their eligibility; remainders are below one smallest chip per
    winner.

##### 97. `src/lib/games/holdem/apply.test.ts` (Create)

*   **Type / Scope**: Scenario and property tests.
*   **Proposed Changes**: Fixed-deck hands for ante only, blinds, heads-up,
    short ante, short all-in not reopening, everyone folds, showdown, forced
    skip, cancel hand refunds. Property: random legal action sequences keep
    chip value constant (stacks + pots + carry-over, plus loans minus
    repayments) and always end every hand with empty pots.

##### 98. `src/lib/games/holdem/loans.test.ts` (Create)

*   **Type / Scope**: Unit tests.
*   **Proposed Changes**: Cap formula at negative, zero and positive lifetime
    net; interest rounding and cap; repayment from profit only; dealer
    earnings equal repayments minus loans plus pocketed chips.

##### 99. `src/lib/games/holdem/views.test.ts` (Create)

*   **Type / Scope**: Leak tests.
*   **Proposed Changes**: For random game states, the public view contains no
    hole cards except those revealed at showdown and never the deck; a seat
    view contains only that seat's hole cards.

##### 100. `src/lib/chips/bank.test.ts` and `staging.test.ts` (Create)

*   **Type / Scope**: Property and unit tests.
*   **Proposed Changes**: `pay` and `payout` conserve value; change is exact;
    chosen chips come from the stack; staging labels for under, exact and over
    payments and below-minimum raises.

##### 101. `src/lib/votes/rules.test.ts` (Create)

*   **Type / Scope**: Scenario tests.
*   **Proposed Changes**: Two players with one gone (passes at confirmation
    close); 7 seated with 3 gone; 1-0 at timeout fails; 2-1 passes; tie fails;
    cooldowns; target excluded; a late voter after the confirmation window is
    counted and can turn a 2-1 into a 2-2 tie that fails.

##### 102. `src/lib/shared/joinCode.test.ts` (Create)

*   **Type / Scope**: Unit tests.
*   **Proposed Changes**: Alphabet has 30 unique characters with no 0, O, 1,
    I, L, U; normalisation; validity.

##### 103. `src/convex/games.test.ts`, `rooms.test.ts`, `votes.test.ts`, `shuffle.test.ts`, `access.test.ts` (Create)

*   **Type / Scope**: Backend tests with `convex-test`.
*   **Proposed Changes**: `access.test.ts` calls every public function signed
    out and as a non-member and expects rejection, and checks every public
    query's result for hidden cards. `games.test.ts`: a full hand through
    `act`, stale `expectedSeq`, wrong turn, `CHIPS_MISMATCH`, game end
    writes results and ledger. `rooms.test.ts`: code uniqueness, lock,
    kicked rejoin, ninth joiner spectates. `votes.test.ts`: confirmation
    window, early pass, timeout rules, skip cancelled when the target acts.
    `shuffle.test.ts`: 52 unique cards; a second `storeDeck` for the same hand
    is ignored.

##### 104. `playwright.config.ts` (Create)

*   **Type / Scope**: End-to-end test configuration (build step 9).
*   **Proposed Changes**: Runs against `pnpm dev` pointed at the `dev` Convex
    deployment; a Pixel-sized mobile viewport; one browser context per test
    player so several players share a table.

##### 105. `e2e/table.spec.ts` and `e2e/helpers.ts` (Create)

*   **Type / Scope**: End-to-end tests.
*   **Proposed Changes**: `helpers.ts` signs in test players through the
    test-only method and creates rooms. `table.spec.ts`: three players create
    and join by code, ready up, play an ante-only hand to showdown, pay with
    change through the staging tray, take a loan, run a kick vote, reload one
    player mid-hand and check the table comes back.

### Verification Plan

*   **Compilation/Build**: `pnpm check` (svelte-check, no errors) and
    `pnpm build` (static build succeeds; JavaScript sent on first load at or
    under 150 KB compressed, checked from the build output).
*   **Unit Tests**: `pnpm test` runs Vitest for pure modules and `convex-test`
    suites.
*   **Static Analysis & Linting**: `pnpm lint` (ESLint including the import
    boundary rules) and `pnpm format --check`.
*   **Test Coverage Requirement**: 90% branch coverage for
    `src/lib/{games,chips,votes}` and `src/convex`; enforced in Vitest config.
*   **E2E/Integration**: `pnpm test:e2e` runs Playwright (build step 9, lowest
    priority) against the `dev` deployment, signing in test players through
    the test-only method. Real Google sign-in and phone behaviour are still
    checked by hand. Manual checklist in
    `docs/operations.md` run before each release: sign-in checklist; a full
    game on three phones (one Moto G52) covering create, join by link and by
    typed code, ante hands, a raise with change, all-in with a side pot, a loan
    and repayment, a skip vote and a kick vote, lock and unlock, refresh
    mid-hand, idle end shortened to 2 minutes on the `dev` deployment.
*   **Performance**: Goal 5 measured on a Moto G52 with Chrome remote DevTools
    (frame times during a deal, a chip payment with change, and a royal-flush
    takeover forced on `dev`); INP from the Performance panel.
*   **Usage**: after the first real session, compare the Convex dashboard's
    function calls and database I/O with the usage budget; if either is more
    than 1.5 times the estimate, find the cause before the next session.

--------------------------------------------------------------------------------

<!-- Provenance: Indicates initial structural drafting via EGM. -->

*Drafted with EGM*
