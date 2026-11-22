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
painted 2D bar table with an animated dealer. All game rules run on the server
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
    connected player can start a vote to skip or kick them, and the vote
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
*   **3D rendering.** The table is 2D with painted perspective.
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

These are carried from the brief and must be closed before the Detailed
Implementation section is approved.

*   **Convex free-plan limits and billing.** Current function-call, database
    bandwidth and storage limits, and whether the free plan can ever bill.
    Needed for the usage budget (Goal 6).
*   **Shuffle randomness.** Whether `crypto.getRandomValues` inside Convex
    mutations is unpredictable to clients, or whether the shuffle must run in
    a Convex action. Changes how a hand is dealt.
*   **Auth library.** Convex Auth or Better Auth (via the Convex component),
    and how either works with Svelte 5 without a React client.
*   **Effect boundary.** Where Effect Schema sits relative to Convex's own
    argument validators, and whether Effect runs cleanly inside Convex
    mutations (no timers).
*   **Game lifecycle and glossary.** Exact meaning of room, game, hand and
    betting round; who starts a game and each hand; what happens to chips in
    the pot when a game ends mid-hand; rejoin after kick.
*   **Remaining betting rules.** Minimum raise; a player who cannot cover the
    ante; ante plus blinds when both are on; showdown order.
*   **Change-making.** The algorithm when the pot does not hold the right small
    chips.
*   **Loan formulas.** Interest rate and rounding, repayment share (of the
    whole pot or of profit), the cap formula, and how results compare across
    rooms with different starting stacks.
*   **Vote cooldowns.** How long before a player can start another vote, and
    before a failed vote against the same target can be repeated.
*   **In-app browsers.** Which in-app browsers block Google sign-in, and how the
    "open in your browser" prompt detects them.
*   **v1 art scope.** Whether the dealer is a fully animated sprite or a
    painted still with a few poses, and whether emotes ship in v1.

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
*   **Then**: Every connected player except the target sees a banner with
    Yes / No, a 60-second countdown and a live tally. The vote passes as soon
    as yes votes are more than half of those eligible; at 60 seconds the side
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

<!-- Next sections: Technical Plan, Alternatives Considered, Non-Functional
Requirements, Detailed Implementation Plan. -->

--------------------------------------------------------------------------------

*Drafted with EGM*
