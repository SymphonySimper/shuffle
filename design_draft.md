# shuffle: private multiplayer card games (v1: poker)

*   **Author:** SymphonySimper
*   **Status:** Draft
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

Source: [concepts_brief.md](./concepts_brief.md), decisions 1 to 24.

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
    passed skip checks if that is free and folds otherwise.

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
| Auth with Svelte | Convex documents two Svelte paths, both community-maintained: Better Auth via `@convex-dev/better-auth` plus `@mmailaender/convex-better-auth-svelte` (needs a SvelteKit server route and `hooks.server.ts`; requires Convex 1.25+; guide targets SvelteKit 3), and Convex Auth via `@mmailaender/convex-auth-svelte` (Convex Auth itself is pre-1.0; a Google session-after-refresh bug was reported in the past). Hosted providers (Clerk, WorkOS, Auth0) have no Svelte wrapper. | Author decision D1 below. |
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
| `votes` | members | One active vote per room: type, target, caller, confirmed list, `confirmUntil` (10 s after creation), eligible voter list (frozen when confirmation closes), yes/no lists, `expiresAt`, the turn number it targets, status. |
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
*   **Hosting**: Cloudflare static assets (free, no request limit on static
    files). Vercel Hobby also works for static files; switching is a
    deploy-target change only. The SVG art is served from the same static
    host, not from Convex file storage, which has its own 1 GB egress limit.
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
Because Convex Auth is pre-1.0 and its Svelte adapter is community-maintained,
the first implementation step is a sign-in spike that must show: Google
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
        limits. Convex Auth is still pre-1.0, and Convex's own Svelte guidance
        now leads with Better Auth.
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
sooner), a phone that is slow to confirm loses its vote, and seats show time
waited rather than online status.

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
    site stays static. Accepted risk: Convex Auth is pre-1.0 and its Svelte
    adapter is community-maintained; a sign-in spike runs first.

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

*Drafted with EGM*
