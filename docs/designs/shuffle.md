# shuffle: private multiplayer card games (v1: poker)

*   **Author:** SymphonySimper
*   **Status:** Approved (revision 2, after review)
*   **Date:** 2026-11-23

Revision 2 applies the decisions from the five-stage design review (section
"Review decisions"). The code is the source of truth for exact names and
signatures; this document records what the system does and why.

--------------------------------------------------------------------------------

## Overview

shuffle is a website where a group of friends, and friends of friends, play
card games in the browser, mostly on phones. One person creates a room and
shares a short code or link; others sign in with Google and join. There is no
public matchmaking and no real money. Chips, loans and the dealer's earnings
exist for banter.

Version 1 ships No-Limit Texas Hold'em for 2 to 8 players on a dim 2D bar
table drawn in SVG, with an animated dealer. All game rules run on the server
(Convex). The browser draws what the server sends and sends back the player's
chosen move. The second game, Pile-Up, is a no-mercy-style shedding game
(section "Pile-Up"); the third, Peek, is a memory game scored in rounds
won (section "Peek"). Every game reaches the backend through one contract,
`src/lib/rules/games.ts`.

## The Problem

The group plays a few times a month, usually about 7 people at once. They want:

1.  **A table that feels like a night out**: a characterful table, a dealer
    who shuffles and deals, and moments that get a reaction (all-in, bust,
    royal flush, the dealer pocketing a leftover chip).
2.  **Their house rules**: real chip denominations with change, a 5-chip ante
    instead of blinds, house loans with interest, and votes for everything
    during play; the host only sets the table up and deals the first hand.
3.  **Something that runs on their phones**: whatever phone they bring, older
    and budget Android phones included (a Moto G52, Snapdragon 680, is the
    kind of phone to test on, not a target to design around), and a tablet or
    laptop when that is what is to hand.

Two constraints shape the solution:

*   **Nobody can cheat by editing the page.** The server holds all state,
    checks every move and sends each player only what they may see.
*   **It costs $0.** About 2 sessions a month, at most 5. Free plans only, no
    payment card on any service.

## Goals

1.  **Join in under a minute**: from a shared link, sign in with Google and be
    seated or spectating within 60 seconds. Codes are 5 characters with no
    look-alike characters and can be typed.
2.  **No hidden information leaks**: no client-callable query returns the
    deck, the shuffle seed, or another player's hole cards (except cards shown
    at showdown). Tests check every public query.
3.  **Every rule decision happens on the server**: shuffling, dealing,
    betting, pots, hand ranking, change-making, loans, votes and game end.
    Clients send intents only.
4.  **A refresh loses nothing**: after a reload or reconnect the player sees
    the current table, their cards, and can act within 3 seconds on an older
    budget Android phone.
5.  **Smooth on older phones**: on an older budget Android phone,
    95th-percentile frame time at or under 16.7 ms
    during deal, chip and showdown animations; Interaction to Next Paint under
    200 ms; first load at most 150 KB of gzipped JavaScript and 500 KB of art.
6.  **$0**: five two-hour 8-player sessions a month use at most half of each
    Convex free-plan limit.
7.  **Hold'em with the house rules** as specified under Poker rules.
8.  **A table never stays stuck**: votes resolve within 60 seconds; players
    can sit out; 2 hours without a game action ends the game.
9.  **Whimsy**: every key moment has an animation in one of three tiers
    (flourish, moment, takeover). Takeovers can be skipped with a tap.
10. **Rules one tap away**: a rules sheet with the hand ranking chart and this
    room's settings, opening without blocking play.
11. **Results kept**: every finished game stores a per-player summary and the
    dealer's result, for a later leaderboard.
12. **One layout, any phone**: every screen works from a 320 px wide phone to
    a desktop with the same layout, and nothing scrolls sideways. Sizes come
    from layout and measurement, never from one device's dimensions. Screens
    too short for the table (a phone held sideways) get a "Not enough room"
    notice rather than a second layout.

## Non-Goals

*   Real money or anything bought, sold or cashed out.
*   Public matchmaking or a room browser.
*   Guest accounts or sign-in methods other than Google.
*   3D rendering or raster art in v1.
*   Copying names, art or branding from Uno, Liar's Bar or Clash Royale.
*   The shedding game, leaderboard screens, in-site invites, player-to-player
    loans, pokes and Web Push in v1.
*   Turn timers or automatic actions chosen by the server for an idle player.
    (A passed skip vote is a decision by the table, not by the server.)
*   Host powers during play. The host (whoever opened the table) picks
    settings and the lock, and deals the first hand; after that the table
    votes.
*   Hiding hands from whoever can open the Convex dashboard. The group is told.
*   Native apps; very old browsers.

## Critical User Journeys

1.  **Create and share**: tap "New table", review settings (starting chips,
    ante, blinds, start at the flop, show all cards, lock), create; the lobby shows the code and
    a Share button.
2.  **Join from a link**: open the link, sign in with Google (an in-app
    browser that blocks Google shows "Open in your browser"), land back in the
    room already seated (SIT OUT to watch instead), or spectate until the next
    hand if one is running.
3.  **Bet with chips**: Call and Check are one tap. Bet or Raise opens the bet
    sheet, which opens empty: pick a preset (min, ½ pot, pot, all in) or tap
    chips onto its felt, then send; the pile is thrown onto the table. Fold by
    flicking your cards up on your turn; before it, a flick does nothing and
    the cards come back. Holding a button down (over half a
    second) is a long press, not a tap, and does nothing.
4.  **Borrow**: bust, the next hand waits while Telly makes you an offer: the
    lights drop, his screen goes red and he dangles chips at you; the bet sheet
    opens in his voice with the cap and the interest; pick how much (¼, ½, ¾,
    max) and TAKE it, or SIT OUT; a debt badge appears; half of each pot's
    profit repays it.
5.  **Refresh mid-hand**: the table, your cards and the turn come back.
6.  **Vote**: tap a seat, call "Skip" (after their turn has waited 60 s) or
    "Kick"; everyone seated sees Yes / No with a countdown.
7.  **Lock**: before the game, the creator locks or unlocks; during the game a
    vote does; bouncers close the door.
8.  **Game end**: by vote or 2 idle hours; each player sees final stack, debt
    and net; the room returns to the lobby for another game.
9.  **Rules**: tap the rules button mid-hand; a sheet shows rankings and this
    room's settings.

--------------------------------------------------------------------------------

## Technical Plan

### Stack (pinned)

| Part | Choice |
| --- | --- |
| App | SvelteKit 3.4, Svelte 5.59 (runes), Vite 8, TypeScript 6.0, plain scoped CSS (shared pieces in `src/routes/layout.css`); every page renders in the browser (`ssr = false`) |
| Hosting | Vercel Hobby via `@sveltejs/adapter-vercel`: home and create pages are prerendered static files; room pages are served by a small function that returns the app shell |
| Backend | Convex 1.51 (queries, mutations, actions, scheduler, crons); `convex-svelte` 0.15 |
| Sign-in | Convex Auth 2.1 (core component `auth` + `authGoogle` component), wrapped by our own Svelte module around `@convex-dev/auth/browser` `AuthClient` (SPA mode) |
| Randomness | `@noble/hashes` (HMAC-SHA-256) for deriving decks from a secret seed |
| Tests | Vitest 5, fast-check 4, convex-test; a headless Chromium smoke test (`playwright-core`) against a local stack |
| Package manager | pnpm |

### Glossary

*   **Room**: lobby with a join code, settings, lock flag, members and up to 8
    seats. Status `lobby` or `playing`. A player is in one room at a time:
    joining or opening another asks first, then leaves the old one. A room
    closes when its last member leaves, or when its lobby sits two hours
    without a join, seat or ready (a 7-day daily sweep catches the rest).
*   **Game**: one session in a room; everyone starts with the starting stack;
    chips and debts carry across hands; ends with results; the room then
    returns to `lobby`.
*   **Hand**: one deal from ante to showdown or until one player remains.
*   **Street**: preflop, flop, turn, river.
*   **Turn number (`turnNo`)**: increases every time the player to act
    changes. Betting intents carry it; a mismatch is rejected as stale.
*   **Seat status**: `active` (dealt in), `sitting_out` (keeps chips, not dealt
    in), plus room members without a seat (spectators).
*   **Game action**: any accepted move or system step in the poker rules. Only
    game actions reset the 2-hour idle timer.
*   **Dealer**: a built-in pseudo-player who lends, collects, pockets leftover
    chips and has a result row. Cannot sign in, sit, vote or be voted on.

### Architecture

```text
 Phone (SvelteKit SPA)                       Convex
 ┌──────────────────────────┐   intents    ┌──────────────────────────────┐
 │ table UI + animation     │ ───────────▶ │ public functions (thin):     │
 │ queue + bet sheet        │              │  auth + membership check ->  │
 │ subscribes: room,        │ ◀─────────── │  load secret state ->        │
 │ tableView, mySeat        │ live queries │  holdem rules -> write views │
 └──────────────────────────┘              │ internal action: room seed   │
                                           │ scheduler: next hand, votes, │
        imports types + display helpers    │  idle end; daily cron        │
        from src/lib/rules/client.ts      └──────────────┬───────────────┘
                                                          │ imports
                                  ┌───────────────────────▼──────────────┐
                                  │ src/lib (pure TypeScript, no Convex,  │
                                  │ no Svelte): cards, evaluator, chips,  │
                                  │ pots, holdem reducer, views, loans,   │
                                  │ votes, deck derivation, join codes    │
                                  └───────────────────────────────────────┘
```

The rule modules import nothing from Convex or Svelte. The client may import
only `src/lib/rules/client.ts` (types, settings defaults, rules summary,
effect tiers) and the other display helpers it names, never the reducer;
enforced by a lint rule.

### Data model

| Table | Client-readable? | Contents |
| --- | --- | --- |
| `users` | own profile | Display name (asked once after sign-up, changeable from the menu), avatar, auth user link, lifetime net (for the future leaderboard). |
| `rooms` | members | Code, settings, `locked`, creator, status, current game, game count, active vote, `lastActivityAt`. |
| `roomSecrets` | **no** | 32-byte shuffle seed. |
| `members` | members | Room, user, seat number or none, kicked-until-game. |
| `games` | **no** | Full engine state (deck, all hole cards, dealer balance), room, status, `lastActionAt`. |
| `tableViews` | members | Public view plus the events of the last 3 commits. About 2–4 KB. |
| `seatViews` | that seat's user | Hole cards, legal actions, private events of the last 3 commits. |
| `results` | own rows | Per-player and dealer summaries at game end. |
| `emotes` | members | Short-lived emote rows. |

Every client-facing function reads the user from the auth token (never from an
argument) and goes through one wrapper that checks room membership.

### How a move flows

1.  The player builds an intent on the phone (for example piling chips on
    the bet sheet). Nothing is sent until they confirm.
2.  `games.act({ roomId, turnNo?, intent, clientBuild })`: the server checks
    sign-in, membership, seat, client build and, for betting intents, that
    `turnNo` matches. Seat-only intents (borrow, sit out, return, show) are
    checked against the current state; repeating them is harmless.
3.  The pure reducer returns the new state and events, or an error code. On
    success the mutation writes the secret state, the table view and the
    changed seat views in one transaction. On error it throws `ConvexError`.
4.  Phones receive the new views. The animation queue plays each commit it has
    not seen, in order; if it missed more than 3 commits (or just loaded), it
    jumps to the current view. That is also session restore.

### Shuffling

When a room is created, an internal Node action draws a 32-byte seed from
`node:crypto` and stores it in `roomSecrets`. Ready and Deal are disabled until the seed
exists. Each hand's deck is derived inside the mutation: Fisher-Yates where
each random index comes from HMAC-SHA-256(seed, `game:hand:counter`) with
rejection sampling. The same inputs always give the same deck, so Convex's
retry-by-replay is safe, and clients never see the seed. The reducer takes the
deck as an input; tests pass fixed decks.

### Poker rules (v1)

*   **Chips**: denominations fixed at 5, 10, 25 and 50. The host picks only the
    starting amount (50 to 2000, default 360); everyone gets an even mix of
    every chip for it (360 is 4 of each). Amounts are whole chips; every
    amount is a multiple of 5.
*   **Forced bets**: ante 5 from every dealt player by default (room setting,
    0 to 50). Blinds optional (default 5 and 10 when on); the ante is taken
    first, then blinds. Heads-up with blinds, the button posts the small blind.
*   **Button** moves one active seat clockwise each hand.
*   **First to act**: ante only, the first active player left of the button on
    every street. With blinds, preflop starts left of the big blind.
*   **Start at the flop** (room setting, on by default): no preflop betting.
    After the forced bets the flop is dealt at once and betting opens left of
    the button; blinds stay in the pot as dead money.
*   **Minimum bet**: 5 (ante only) or the big blind. **Minimum raise**: the
    size of the previous bet or raise on this street. A short all-in does not
    reopen betting for players who already acted.
*   **Short ante**: all-in for what you have; a side pot forms.
*   **Showdown**: every hand still in is revealed and ranked by the server.
    An uncontested winner may show their cards from the showdown screen.
    With the host's **show all cards** (on by default; a switch when creating
    the table, and in the host's menu at any time), every hand dealt is
    revealed at the end, folded or not, uncontested or not.
*   **Odd chips**: a pot split that leaves a remainder smaller than 5 per
    winner gives the remainder to the dealer, who pockets it with an
    animation.
*   **Chip bank**: the engine works in amounts; a separate module decides
    which physical chips move. Paying picks an exact combination from the
    player's stack with the fewest chips, otherwise the smallest overpay; the
    dealer's tray (unlimited chips) makes change. Pot payouts use the largest
    chips first. All chip moves are one `chips` event (from, to, counts).
*   **Bet sheet**: the dock is one row (your stack above your avatar, Call or
    Check, Bet or Raise, emotes). Bet or Raise (or Telly's loan offer) opens a sheet whose felt
    shows the amount as a dropped pile of chips. It opens empty; presets rebuild the pile,
    chip buttons add to it, tapping a chip takes it off. The pile only sizes the
    amount: any chip can be tapped whatever your stack holds, the bet sends
    just the amount, and the chip bank picks the chips and makes change.
*   **Next hand** is dealt once every active player has tapped NEXT HAND
    (if at least 2 active players have chips or can borrow). Until half of
    them have, it waits for as long as it takes (the idle end still applies).
    Once half have, the rest get 60 seconds, which the showdown screen and
    Telly count down; then it is dealt anyway. Every game deals this way
    (`rules/nextDeal.ts`: `DEAL_CLOCK_MS`, stored as the last hand's or
    round's `dealAt`).
*   **Showdown screen**: poker's round-end screen (`table/RoundEnd`, which
    every game shares with its timing, `table/reveal`: the frame, rows, ready
    faces and bar are the same; each game fills in what's on top and on each
    row's right). Every hand ends on it, a fold-out too. First the
    table plays the hand out (Telly deals the last board cards, the hands turn
    up, the pot goes to the winner, he takes any loan repayment), a moment to
    take it in, then Telly shows a trophy, leans in and the showdown grows
    out of his screen to cover the whole screen (EVERYONE FOLDED when nobody
    called): the board dealt so far (the winning cards lit), then everyone
    dealt in, the hands still in ranked best first, then the folds, dimmed.
    Each row is place, avatar, name, hand and the two hole cards (face down
    when not shown); tied hands share a place. Winners' rows are gold with a
    crown and what they took; your row is cream like the cards (gold with a
    cream rim if you won). An uncontested winner sees their own cards there,
    marked as seen only by them, and taps them to show everyone. The bottom
    bar has Leave (asks first), the main button (NEXT HAND votes to skip, then
    WAITING FOR n, bust or not; SEE TABLE for spectators and anyone who
    cannot vote) and reactions; above it, who is ready, and in the last ten
    seconds when the deal goes ahead anyway. After SEE TABLE the wait goes
    on at the table: Telly's screen counts the seconds to the deal over a
    row of dots that runs out, everyone who is ready gets a green tick on
    their seat, and a trophy in the top corner opens the showdown again.
*   **Hand evaluator**: best 5 of 7 by checking all 21 combinations; returns
    the category and the five cards for highlighting.

### Pile-Up

A shedding game with harsh stacking. Its rules are a pure reducer in
`src/lib/rules/pileup/`; the backend reaches it, like poker, only through
`rules/games.ts` (create, deal, act, views, seats, skip votes, end), so rooms,
seats, votes and the next-deal scheduling are shared. A game is a run of rounds,
dealt like poker's hands (see Next hand): once everyone taps NEXT ROUND, or 60
seconds after half the table has. A round ends the way a hand does: the lights
on the winner, then Telly pulls up the same round-end screen (ROUND OVER: the
winner with their rounds won, then everyone by cards left, then whoever was
knocked out), with the same ready faces, NEXT ROUND, SEE TABLE and trophy.

*   **Deck**: 160 cards. Four colours, each with its own shape on the card so
    colour is never the only cue (red circle, gold triangle, green square, blue
    diamond): two of each number 0 to 9, three skips, three turn backs, two skip
    alls, three dumps, two +2s and two +4s. Wilds: four wild, four wild +6, four
    wild +10 and eight spins. The card faces are our own design.
*   **A round**: seven each; the first card up is a number. Match the colour or
    the face; a wild names the colour. With nothing you could play, your turn
    draws for you (no DRAW button for a choice you don't have) until a card you
    can play turns up; then you play it or keep it. DRAW stays for drawing when
    you could have played. Empty your hand, or be the last one in, to win the
    round; the game's result is rounds won (no chips, so no history or chip
    totals change).
*   **Cards**: skip, turn back (with two players: go again), skip all (go again),
    dump (throw away every card of that colour), 7 swaps hands with someone you
    pick, 0 passes every hand along the way play goes.
*   **Pile-ups** (on by default): a draw card goes on a draw card as big or
    bigger. Only someone who could add to it is asked (TAKE or pile on);
    anyone else takes the lot at once and misses the turn, since there is
    nothing to decide. Off: the next player always takes the cards at once.
*   **Spin**: by default the player it hits names a colour, then flips until it
    shows and keeps every flipped card; the house rule lets whoever plays it
    name the colour. Wilds never count as a hit.
*   **No mercy**: hold `outAt` cards (25 by default, 15 to 40) and you are out of
    the round; your cards go under the draw pile.
*   **Discards** reshuffle into the draw pile when it runs out, keyed from the
    room seed (`gameKey`), so the reducer stays pure.
*   **Table**: the poker felt, seats and Telly, unchanged (recolours, costumes
    and other layouts were tried and dropped). The draw pile sits under Telly
    and his beam does all the card handling: it holds the deck as cards fly to
    hands, lifts a played card out of its hand and lays it on a messy discard
    pile in the middle, where it lands a touch bigger, flies drawn and taken
    cards to a hand at most three at a time, each counting its share in as it
    lands (a card shows in your hand, and a seat's count goes up, only then;
    a pile-up's total counts down meanwhile), and
    nothing starts before the card just played has landed. Your turn (its
    buttons and playable cards) waits until every card flying into your hand
    has landed, so nothing moves under your thumb. It carries a
    knocked-out hand back under the deck. A thin line painted round the felt,
    parallel to the rail like poker's all-in inlay, shows the colour to match;
    arrowheads on it point the way play goes and spin round on a turn back. Seats show card counts (amber,
    then red, as they near `outAt`; LAST CARD at one). A pile-up's total glows on
    the felt and on Telly's screen while the lights drop. Naming a colour turns
    your bar into four colour buttons; a 7 lights the seats to tap.
*   **Your hand**: fanned along the bottom; playable cards stand up, the rest
    are shaded. Tap a card to lift it (its name shows over your hand, with
    its colour's shape), then tap it again or flick it up. With
    a mouse (not on touch screens, not with low effects) the hand magnifies
    under the pointer like the macOS Dock: the nearest card grows and stands
    up, its neighbours grow less and slide apart.

### Peek

A memory game, our own take on the old peek-and-swap folk game (Cambio, Golf)
with the standard deck; not Cabo's name or its 0 to 13 deck. Its rules are a
pure reducer in `src/lib/rules/peek/`, reached through `rules/games.ts` like
the others. No chips: like Pile-Up it keeps score, here in rounds won, and
game over ranks everyone by them.

*   **A round**: everyone gets four cards face down; you see your outside two
    (slots 0 and 3) once, face up on your screen for a few seconds after the
    deal. An eye under a card marks one you have seen; what it is is yours to
    remember.
*   **A turn**: draw from the deck (only you see it) or take the pile's top
    card (everyone sees it). Swap it for one of yours (yours goes face up on
    the pile), or throw a card from the deck away. Thrown straight from the
    deck: 7-8 look at one of yours, 9-10 one of someone else's, J-Q swap one of
    yours with one of theirs blind, a black king looks at one of theirs and
    then may swap it. A power can be skipped.
*   **Knock** instead of drawing: everyone else has one more turn (a knocker's
    cards can't be swapped), then every card turns up. Ace 1, numbers as shown,
    J Q and black K 10, red K 0. The lowest total wins the round and scores 1;
    everyone tied on it scores 1. A knocker who isn't lowest scores nothing.
*   **Leaving the round** (sitting out on a skip vote, leaving the seat):
    the cards go under the deck; the last one in wins the round. Ending the
    game mid-round keeps the rounds already won.
*   **What the server shows**: the table view has counts, the pile, everyone's
    rounds won and, while someone holds a card, that card only if it came off
    the pile. Each seat view has which of your four you've seen and what
    you've just been shown (`glimpses`, kept until your next turn starts),
    never your cards themselves.
*   **Table**: poker's felt, seats and Telly. Nobody else's cards lie on the
    table: a seat is just the player, with a gold crown badge counting their
    rounds won. The deck and the pile lie side by side in the middle; your
    four stand in a row over your bar, with the line saying what to do under
    them. The card in play is held up in Telly's beam just under him (he lets
    go once it's up). The deck and the pile glow to be tapped on your turn;
    your bar has KNOCK, THROW IT AWAY, SKIP IT or SWAP. A knocker's seat reads
    KNOCKED.
*   **Powers that reach someone** (`peek/Plate`, `peek/FourRow`): the table
    dims and a plate slides up over its bottom half. Along its top are the
    players you can reach, the first one picked; tap another to see theirs
    instead, until you tap one of their cards. Their four lie on the plate
    numbered 1 to 4, each over the one of yours with the same number, and
    taps off the plate do nothing. Looking turns it up for you and uses the
    power. For a swap, pick one of theirs and one of yours: both light, a
    dotted arrow joins them and SWAP in the bar does it. When someone else
    uses a power on a player, that player's four rise into Telly's beam for
    everyone, on the open felt under the pile, numbered, the card in question
    lifted, under a line like "DEV LOOKS AT BILAL'S 3".
*   **Where cards go**: when someone else swaps a card into their four, the
    same beam row shows which one, so you can follow who holds what: "BILAL
    PUTS THE QUEEN OF HEARTS IN AT 3" when it came off the pile, "HARI PUTS A
    CARD IN AT 1" when it came off the deck unseen. Numbers, not colours.
    The four rise out of their seat, the line shows on its own for a beat,
    then the card it replaces turns up where it is and the two change
    places: the old one onto the pile, the new one (face up if it showed)
    into the gap, turning down once it's there. Yours plays the same way.
*   **A deal** (`peek/cardMoves`): last round's cards fly back into the deck,
    Telly lifts it in his beam and shuffles it in the air (poker's shuffle,
    `table/shuffler`), deals four to each seat round the table and turns the
    pile's first card up. Turns wait for it. Low effects skips straight to
    the dealt table.
*   **The round's end**: Telly turns everyone's four up, one player after
    another in his beam (yours turn in place), each four showing its total
    under its numbers, gold for the lowest and the winners last; their crowns
    tick up and the round-end screen lists everyone's four with their totals
    and a +1 for each winner.

### Loans and the dealer

Poker's (through `rules/bank.ts`).

*   **When**: before a hand. When the next hand is due and a seated player is
    at zero chips with room under the cap (and a hand could follow), Telly
    makes them an offer and the deal waits up to 60 seconds (`LOAN_OFFER_MS`).
    Borrowing, sitting out or leaving answers it; once everyone has, the hand
    is dealt. Whoever never answers sits out (I'm back brings the offer
    again). Only the open offer lends: nobody borrows during the showdown
    (a loan for a hand that never comes), and a bust player votes like anyone.
*   **Loan shark**: while the offer is open the lights drop, Telly's screen and
    dots go red (scheming face, cha-ching now and then) and a red beam
    dangles a stack of chips beside the broke player's seat, with a draining
    red bar over it. On the broke player's phone he drops in close and big
    over the table and the borrow sheet opens by itself: BROKE ALREADY?, the
    terms as fine print with drawn icons (no boxes: they would read as
    buttons), the amount and presets, SIT OUT and TAKE, the countdown along
    its top. With low effects he holds still and the chips don't swing.
*   **Cap**: outstanding debt at most one starting stack (360 by default).
*   **Interest**: 2% of the debt per hand the borrower is dealt into, tracked
    exactly in hundredths of a chip and added to the debt in 5-chip steps.
    Total interest charged to a player in one game never exceeds the total
    they borrowed in that game. The Borrow dialog shows the real charge.
*   **Repayment**: half of the profit from each pot the borrower wins (amount
    won minus what they put in), rounded down to 5, up to the debt. Once the
    pot has landed, Telly's face turns to dollar signs, "Telly takes n" shows
    over the player and his beam lifts chips off their stack up into his
    screen. Interest shows as "+n owed" over the player when a hand is dealt.
*   **Debt is owed**: a player's net for a game is `final stack − starting
    stack − remaining debt`. The dealer's net is the negative of the sum of
    all players' nets: what was repaid and pocketed, plus what is still owed,
    minus what was lent. Stacks + pots + dealer balance stay constant at every
    step (property-tested).

### Seats, joining and leaving

*   Joining a table before its game sits you down (SIT OUT stands you up to
    watch). Before the first hand everyone seated taps Ready, and the host taps Deal
    once at least 2 are seated and all of them are ready. Being ready never
    starts the game by itself, so a host waiting for a friend is not dealt in
    early. If the host leaves the room, the member who joined next becomes
    host.
*   A player who joins during a game spectates, may take a free seat, and is
    dealt in from the next hand with the starting stack (booked against the
    dealer balance).
*   **Leave**: folds the current hand if needed and frees the seat; the
    player's stack and debt stay in the game state, and sitting down again in
    the same game restores them. Leaving always asks first, with the same
    sheet everywhere (`kit/LeaveSheet`: table menu, showdown screen, joining
    another table), saying what leaving costs you there.
*   **Kick** (by vote): like Leave, and the player cannot rejoin this game. A
    kick in the lobby only removes the seat.
*   Closing the tab keeps the seat.

### Voting

*   **Types**: kick, skip, end game, lock, unlock. One active vote per room.
    Before the game starts, the host locks and unlocks directly.
*   While an end-game vote is open the next hand waits, so nobody antes into
    a hand that is about to be called off. If the vote fails, the hand is
    dealt then. Ending mid-hand refunds what each player put in.
*   **Voters**: every seated player except the target. The caller votes yes.
*   **Passes early** when yes votes are more than half of the voters.
    **Fails early** when that can no longer happen.
*   **At 60 seconds** it passes if yes outnumber no and there are at least two
    yes votes (or one, when the caller is the only voter, as in heads-up).
*   **Skip** can be called only after the target's turn has waited 60
    seconds. It is cancelled if the turn moves on. When it passes, the target
    folds and sits out until they tap "I'm back".
*   **Cooldowns**: 30 seconds between votes a player calls; 3 minutes before a
    failed vote of the same type against the same target can be repeated.
*   Closing a vote at 60 seconds is a scheduled function; it does nothing if
    the vote already closed.

### Idle end

Each game has one scheduled check at `lastActionAt + 2 h` that ends the game or
reschedules itself. The daily cron also ends any `playing` game idle for more
than 2 hours, in case a scheduled job was lost.

### Client

*   **Layers**: static SVG room and table images (lamp light and vignette drawn
    as gradients), slow drifting smoke images, interactive cards and chips,
    and one lazily created canvas for particle bursts. On DOM elements only
    `transform` and `opacity` are animated; no blur filters, blend modes or
    animated shadows. The dealer's beam and particles draw on one canvas, only
    while something is moving, with no live blur.
*   **Motion**: anything that moves across the table (dealt cards, thrown
    chips, picked-up hands, board cards) runs on a GSAP timeline along a
    curve, starting and ending at the size of what it replaces, so nothing
    jumps when it lands. Cards are dealt low and glide to a stop; chips are
    tossed in an arc and hop once; board cards slide out of the deck face
    down and turn over, after the last street's bets reach the pot. Numbers
    roll to their new value. Things that come and go (bubbles, labels, the
    showdown screen, sheets) have in and out transitions. With low effects
    flights are short and straight and nothing else animates.
*   **Dealer**: a floating walnut-and-brass TV (rabbit-ear antennas, bow tie,
    15 x 9 amber dot-matrix face) over the far end of the table. It has no
    hands: an amber beam does every dealer job (shuffle, deal, carry dealt
    cards to players, bets to the pot, change, burn and board, pay the winner,
    take folded hands and the old board back as pixels into its screen). It
    leans towards whoever is acting. Whatever the beam holds glows amber,
    with its grip. Each hand starts with the beam lifting the deck and
    shuffling it in the air: one of five moves (riffle, overhand, cuts,
    spring, a spinning ring), never the same twice running. The loading
    screen is the dealer doing the same, round and round, while its screen
    counts loading dots. When someone folds he may **taunt** them once the
    beam has their cards: chicken face and BOK BOK, cackling with tears,
    a raspberry spitting pixels, or chewing the cards and waving BYE BYE,
    each with a little synthesized TV-speaker voice. He leans at their seat,
    or right into your screen when it is you. Always for a fold that could
    have been a free check, otherwise about one fold in three (never the
    same player twice running, never the same taunt twice), never for a
    timeout or someone leaving; every screen picks the same one. Animated
    with GSAP. With low effects there are no beams or particles and the TV
    holds still (a taunt is just its face and voice). Rejected directions:
    hand-drawn characters (a crow dealer in several takes, an ember blob),
    gloves or hands, chip-carrying creatures, pixel art. A **padlock** snaps
    shut or springs open on lock and unlock.
*   **Effects**: one layer maps events to tiers. Flourish: check, call, fold,
    high card or pair wins. Moment: two pair to four of a kind, all-in, loan,
    bust. Takeover: straight flush and royal flush. Reduced-motion or the
    low-effects toggle lowers each tier; a rolling frame-time sampler during
    effects steps down (never up) if the 95th percentile exceeds 16.7 ms.
*   **Layout**: portrait first; your seat at the bottom with large cards and
    the action bar; opponents as compact pills (avatar, stack, status, debt,
    "waiting 2m 10s" on their turn). The table is drawn on a fixed logical
    stage (`table/geometry.ts`) scaled to fit whatever space it gets, with
    the action bar under it, on every device. Pages are one centred column
    (`--column`), sheets `--sheet` wide (`layout.css`).
*   **Join codes**: 5 characters from `23456789ABCDEFGHJKMNPQRSTVWXYZ`.
*   **In-app browsers**: Instagram, Facebook, Messenger, LINE, Snapchat and
    TikTok are detected; Android gets a Chrome intent link, iOS a copy-link
    button.
*   **Client build**: mutations send an integer build number; if it is below
    the server's `MIN_CLIENT_BUILD`, the client shows "New version, tap to
    reload".

### Look

Every screen is built from the same shared pieces (lounge, top bar, Notice,
`btn-*` buttons, the LED code sign, drawn icons, never emoji). The rules live
in [AGENTS.md](../../AGENTS.md) under "The look", where coding agents read
them, and `tests/design.test.ts` enforces them.

### Sign-in flow

1.  The Svelte auth module creates an `AuthClient` (SPA mode, `localStorage`)
    and passes `fetchAccessToken` to the Convex client.
2.  "Sign in with Google" calls `auth.startSignInWithGoogle({ redirectTo })`
    with the current URL, stores the returned `state` in `sessionStorage` and
    goes to Google.
3.  Google returns to Convex at `/oauth/google/callback`, which redirects to
    `redirectTo` with `convexAuthCode`. The app calls
    `auth.completeSignInWithGoogle({ code, state })`, hands the tokens to
    `AuthClient.setSession`, and removes the code from the URL, so the player
    lands back in the room they opened.
4.  Allowed redirect origins come from the `SITE_ORIGINS` environment variable
    on each Convex deployment.

**Dev sign-in (local only).** Convex Auth's username-password method is
installed for local development and the headless test. Its user callbacks
refuse to run unless the deployment's `CONVEX_CLOUD_URL` is a loopback address
and `DEV_LOGIN=1` is set, and the form only appears in dev builds pointed at a
local backend. On a cloud deployment signing up or in through it fails.

### Usage budget

Per two-hour 8-player session (about 60 hands, about 25 commits per hand):
about 1,500 mutations, about 12,000 table-view re-runs (3 KB), about 3,000
seat-view re-runs (1 KB), about 300 scheduled calls. Total about 17,000
function calls and about 60 MB of database I/O; five sessions use about 9% of
the 1M calls and about 30% of the 1 GB I/O. Check the Convex dashboard after
the first real session. If the monthly cap is ever hit, mutations fail, the
app shows "The dealer is on break" for any unexpected error, and play stops
until the monthly reset.

--------------------------------------------------------------------------------

## Review decisions (revision 2)

| # | Decision | Why |
| --- | --- | --- |
| A1 | Voters are all seated players except the target; no presence confirmation | Confirmation let one or two players pass votes; it was also the most complex part |
| A2 | Heads-up: the only voter decides; skip still needs 60 s of waiting | Otherwise an absent heads-up opponent blocks the table until the idle end |
| A3 | One secret seed per room; decks derived in the mutation | Removes the per-hand action, deck table and retry path; no reliance on undocumented mutation randomness |
| A4 | Unpaid debt is owed; the dealer's net mirrors the players' | Removes the double count; every game sums to zero |
| A5 | Flat cap of one starting stack; exact interest accrual | Removes the dependency on lifetime results; the rate is what it says |
| A6 | Fixed denominations; dealer pockets odd chips every hand | Removes carry-over and room-close money rules; the easter egg plays often |
| A7 | No generic game contract until game two | Avoids designing an interface for a game with no rules yet |
| A8 | No usage counter | It could see about 17% of usage; the dashboard is the source |
| A9 | No rules-version auto-end | Don't deploy during a game; a hotfix should not cost stacks |
| A10 | Passed skip folds and sits out; Leave keeps your stack | One rule, no automatic actions, no leave-and-rejoin reset |
| A11 | End-to-end tests run only against a local backend, using a dev sign-in that refuses to work elsewhere | No test sign-in method usable on any deployed backend |
| A12 | No poke in v1 | Frozen background tabs make it unreachable |
| A13 | Quiet lobbies close after 2 hours; empty rooms at once | Nothing to tidy by hand, no stale tables on the home screen |

## Alternatives Considered

*   **Firebase**: server logic needs the paid Blaze plan; hidden cards would
    rely on security rules. Rejected.
*   **Cloudflare Durable Objects**: more hand-built sync, auth and restore.
    Rejected in favour of a managed reactive backend.
*   **Better Auth or a hosted provider**: needs a SvelteKit server or custom
    glue. Rejected; Convex Auth keeps the site static.
*   **Effect on the server**: no v1 need. Rejected for v1.
*   **Shuffle per hand in an action**: extra table, retries and waiting.
    Replaced by a per-room seed (A3).
*   **3D rendering, painted art**: cost on older phones and art production.
    Rejected for v1.
*   **An existing free poker site**: no atmosphere or house rules. Rejected.
*   **Guest accounts, allowlist membership, in-site invites, host powers in play, turn
    timers, blinds by default, value-only chips, rebuy counter instead of
    loans, player-to-player loans**: rejected or deferred by the author.
*   **Views computed inside the query instead of stored view documents**:
    simpler writes, but every phone would re-run the filtering over the full
    secret state on every change, costing more database I/O. Rejected.

## Non-Functional Requirements

### Threat model

| Who | Tries | Stopped by |
| --- | --- | --- |
| Player with devtools | Read hands or the deck | Secrets live in `games` and `roomSecrets`, never returned; views are built by one filter; leak tests |
| Player with devtools | Illegal or out-of-turn moves | Server checks seat, turn, `turnNo` and rules |
| Player | Impersonate another user | Identity only from the auth token |
| Anyone | Use the dev sign-in on the real site | Refused unless the backend URL is loopback and `DEV_LOGIN=1` |
| Player | Predict the shuffle | Secret per-room seed from `node:crypto`; HMAC-derived decks |
| Stranger with a code | Disrupt | Kick vote, lock, rate-limited joins |
| Anyone | Burn quota | Rate limits on joins, emotes, votes and error reports |
| Project owner | Read hands in the dashboard | Not prevented; stated in the README |

### Failure modes

| Failure | Players see | System |
| --- | --- | --- |
| Free-plan cap hit | "The dealer is on break" | Writes fail until the monthly reset |
| Connection drop | Reconnecting badge | Convex re-subscribes; table jumps to current state |
| Player gone on their turn | "Waiting for Sam, 2m 10s" | Others vote to skip or kick |
| Stale or double move | Nothing happens | `turnNo` mismatch rejected; seat-only moves are no-ops when repeated |
| Lost scheduled job | Game continues to wait | Daily cron ends idle games |
| Old client after deploy | "New version, tap to reload" | `MIN_CLIENT_BUILD` check |
| In-app browser | "Open in your browser" | Shown before sign-in |

### Rollout

Two Convex deployments (`dev`, `prod`), one Google OAuth client each. Deploy
backend before frontend; do not deploy `prod` while a game is running. Vercel
keeps only the live production deployment, so roll back by pushing the
previous commit to `release` and redeploying the previous backend commit.

## Build order

1.  Scaffold, sign-in, deploy (needs the author's Convex, Google Cloud and
    Vercel accounts; see README).
2.  Pure rules with unit and property tests.
3.  Convex schema and functions with `convex-test` tests, including leak
    tests.
4.  Table UI, animation queue, bet sheet, session restore.
5.  Votes, loans, results, rules sheet, system notices.
6.  SVG art, dealer, effects.
7.  Performance pass on an older budget Android phone (including a 60–90
    minute session).
8.  Emotes.

## Verification

*   `pnpm check`, `pnpm lint`, `pnpm test` pass; 90% branch coverage on
    `src/lib` rule modules.
*   Manual checklist before each release (see README): sign-in on Android
    Chrome and iOS Safari, deep link survives a hard refresh, a full game on
    three phones covering ante hands, change, side pots, a loan, votes, lock,
    refresh mid-hand.
*   Goal 5 measured on a real older budget Android phone; goal 12 by
    `just sizes`; first-session usage compared with the budget.

## Future Improvements

The shedding game and its shared contract; leaderboard and history screens;
in-site invites; player-to-player loans; deck commit-reveal (publish a hash of
the room seed); escalating ante; painted art; Web Push pokes.
