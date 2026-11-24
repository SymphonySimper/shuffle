# Mockups

Approved look for the poker table (self-contained HTML; open in a browser).
`table.html` has a state picker under the phone: normal hand, chips staged,
raise strip, all-in, showdown, folded, vote in progress, table menu. In the
normal hand, tap or flick chips from the tray, tap a thrown chip to take it
back, and hold your cards to peek.

Decisions this mockup settles:

- Tilted velvet table with a walnut rail (ambientCG Wood066, CC0), plum lounge
  background with floating shards.
- Avatar tiles (Google photos) with one nameplate style; no action tags.
- Your cards lie face down; hold to peek, hand name shows small in the dock.
  Since 2026-11-24 the app goes further than this mockup: dealt cards don't
  stay on the felt. The dealer's beam carries each pair to its player;
  opponents hold theirs behind their tile (fanned at the top, leaning
  outwards) and yours sit at the bottom right above the dock. Only chips stay
  on the felt; the dealer button sits on its holder's tile.
- Pot is a glowing number on the felt; chips on the table match the tray chips,
  stacked messily with real thickness and shadows. Bets stay in front of each
  player with a small amount label.
- Dock: fold icon, Call, Raise on top; your avatar, chip tray, emotes below.
  Tapping or flicking a chip throws it onto the felt; Raise shows the staged
  total.
- All-in: the all-in player's avatar burns (fire animation still to polish).
- Raise: a compact strip above the buttons (amount, slider from min raise to
  all-in, Min / ½ Pot / Pot / All in); the slider stages matching chips.
- Showdown: remaining hands flip face up, the winning five cards glow, others
  dim, a gold ribbon names the hand, the pot arcs into the winner's avatar;
  folded hands are cleared.
- Folded: your cards vanish, your avatar and dock grey out; a pulsing white
  ring marks whoever is acting.
- Vote: a compact bar replaces the top row (target tile with action badge,
  question, vote pips, 60 s ring, no/yes); the idle player shows "z z".
- Table menu (☰): Vote (Kick / Skip / End / Lock), Loan, Sit out, Rules,
  Invite, Leave.
- Production bakes textures and chip sprites into images and animates only
  transform and opacity, so it stays smooth on a Moto G52.

## Dealer

`dealer.html` plays one hand on a phone, looping (Slow motion under it). The
dealer is a floating walnut-and-brass TV with rabbit-ear antennas, a bow tie
and a 15 x 9 amber dot-matrix face. It has no hands: an amber beam does every
dealer job.

- The beam is a living tendril: it grows out of the TV, sways, flares where it
  grips (a soft pool and a turning ring) and carries motes along it.
- Shuffle (loading dots on the screen), deal (eyes follow each card), muck
  (folded cards crumble into pixels that swirl into the screen), change (the
  chip splits in the beam, `$ $` face), bets to the pot, burn and flop, pot to
  the winner (grin), collect.
- Things the beam moves have weight: they lift, arc with a shadow, land with a
  squash and a puff. The TV bobs, leans towards its work and recoils when it
  fires; its antennas spring.
- Rejected on the way: a crow dealer (several takes), hand-drawn gloves, and
  an amber "ember blob" body.
- In the app the beam and particles are drawn on one canvas (no live blur);
  with low effects there are no beams or particles and the TV holds still.
