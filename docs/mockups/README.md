# Mockups

Approved look for the poker table (self-contained HTML; open in a browser).
`table.html` shows a normal hand: tap or flick chips from the tray, tap a
thrown chip to take it back, hold your cards to peek.

Decisions this mockup settles:

- Tilted velvet table with a walnut rail (ambientCG Wood066, CC0), plum lounge
  background with floating shards.
- Avatar tiles (Google photos) with one nameplate style; no action tags.
- Your cards lie face down; hold to peek, hand name shows small in the dock.
- Pot is a glowing number on the felt; chips on the table match the tray chips,
  stacked messily with real thickness and shadows. Bets stay in front of each
  player with a small amount label.
- Dock: fold icon, Call, Raise on top; your avatar, chip tray, emotes below.
  Tapping or flicking a chip throws it onto the felt; Raise shows the staged
  total.
- All-in: the all-in player's avatar burns (fire animation still to polish).
- Production bakes textures and chip sprites into images; animate only
  transform and opacity (see the performance notes in docs/designs).
