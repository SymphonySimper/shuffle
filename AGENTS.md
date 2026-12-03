# Working on shuffle

Card games with friends, built for phones. Read [README.md](README.md) for the
layout and commands, and [docs/designs/shuffle.md](docs/designs/shuffle.md)
for how the game, the dealer and the backend are meant to work.

## Before you call it done

- `just check` (types), `just test` (rules, backend, and the boundary and look
  tests below), `pnpm format`.
- UI change: see it, don't assume it. Run `just dev-local` and screenshot the
  changed screen in headless Chromium (`playwright-core` with the system
  `chromium`) at phone size (390 x 844), zoomed in on what changed, and run
  `just sizes` (every size in `e2e/devices.ts`, 320 px phones to desktop;
  it fails if a page scrolls sideways). Check its rare states too: error,
  empty, signed out, low effects. Dev pages show parts on their own:
  `/dev/table`, `/dev/pile`, `/dev/peek`, `/dev/loading`, `/dev/error`, `/dev/results`,
  `/dev/votes` (each file's top comment lists its options).
- Table, rules or backend change: `just games` (poker), `just pile`
  (Pile-Up) and `just peek` (Peek) play real 2, 4 and 6 player games on
  mixed devices and check every screen after every move.
- Anything drawn on the table or animated: `just gpu` (see "Smooth on old
  phones").

## Boundaries (`tests/boundaries.test.ts`)

- `src/lib/rules/` is pure: no Convex, Svelte or app imports.
- Browser code imports rules only through `src/lib/rules/client.ts`.

## Any screen

Built for phones, not for one phone. Older Android phones must run it
smoothly, but no layout is sized to a device: the table is a logical stage
scaled to fit (`table/geometry.ts`), positions outside it are measured from
the DOM, and widths come from `--column` / `--sheet` / `--gutter` in
`layout.css`. Text and buttons shrink with `clamp()` rather than wrap or
overflow.

Every device gets the same layout: no sideways or tablet variants. A screen
smaller than `MIN_SCREEN` (`table/screen.ts`, about a phone held sideways)
gets the "Not enough room" notice from the root layout instead.

## Smooth on old phones

The bar is a 2022 budget phone (a Moto G52, Adreno 610 GPU, 90 Hz screen):
90 fps. What drops frames there is rarely one big thing: it is the GPU and
the browser's own work per frame (re-sorting layers, offscreen passes,
raster), and it is the same in every Chromium browser (Chrome, Brave, ...):
compare on one device before blaming a browser.

- **No 3D parts.** Inside the tilted table (`preserve-3d`) every element
  is its own layer, depth-sorted and drawn offscreen on every frame
  anything moves, and something always moves (Telly floats). Chips built
  from 3D slices made 815 layers and held the table to 10 fps; even one
  picture per pile inside it made 36 offscreen passes a frame. What lies on
  the felt goes in Felt's `lying`, drawn flat above the table: `table/Lie`
  places and squashes it where the camera sees it; `ChipPile` stands one
  flat picture there, drawn with `upright()` (`table/geometry.ts`),
  perspective included. Inside a flat picture detail is free (gradients,
  masks, SVG): it is drawn once and reused. `tests/design.test.ts` keeps
  `preserve-3d` to `Felt` (Pile-Up's direction arrows, drawn the size of the felt)
  and `MyCards`.
- **Script doesn't move things frame by frame.** Any transform written from
  script, even a plain move, makes Chrome re-sort every layer on the page
  that frame (it skips that only for an element already running a Web
  Animation), and changing an SVG attribute repaints the whole SVG. Play a
  motion as a Web Animation the GPU runs by itself (`table/gpu.ts`: sample
  the path, gsap only keeps the time), loop endless motion the same way
  (Telly's float), and write a style only when it changes. Telly's pose is
  planned moves (`table/pose.ts`), handed to the GPU whole by `follow`;
  move him with `dealer.poses`, never by writing his styles. Telly rewritten
  as an SVG every frame, and flights moved by gsap, held live poker to 62
  fps.
- **Still means still.** When nothing moves, the page must not draw: the
  dealer's frame loop runs only while it has something to draw, waits are
  timers (`dealer.later`), not gsap delayed calls or endless timelines
  (either keeps gsap's ticker, and a page frame, running every refresh), and
  endless loops animate a `<div>`, never an `<svg>` element (Android Chrome
  then wakes the page every frame). A still table went from 1.2 s of CPU a
  second on a Moto G52 to 0.7 s.
- **Many small parts are one picture.** Each element and each transform
  inside an SVG is more for Chrome to re-sort every frame: a chip pile is
  one SVG with its faces flattened into paths (`ChipStack`), which took live
  poker from 73 to 78 fps. The beam is drawn in a worker
  (`BeamLayer`, `OffscreenCanvas`). A card built from elements is
  rasterized again whenever one appears or anything under it changes:
  Pile-Up's faces are painted once per face and size
  (`pile/faceArt.svelte.ts`) and shown as `<img>`s, encoded in idle time
  and warmed for the whole deck when the table opens. A canvas is always a
  layer of its own: a hand of canvases took the compositor seven times as
  long a frame as the same faces as images. Keep sizes few (whole pixels,
  one size for the pile) or each card paints its own face.
- **Things that move get their own layer** (`will-change: transform`, or a
  running Web Animation), or everything they overlap is redrawn with them.
  Telly without one held an 8-player Pile-Up table to 55 fps.
- **No per-frame filters.** A filter that changes is redrawn, blur and all:
  the beam's glow on what it holds steps through three brightnesses, and
  moving cards get painted shadows, not `drop-shadow`.
- **Give a flat picture a box round all of it.** When it has a 3D transform,
  headless Chromium clips it to its own box (a 0x0 box drew chips as lines).
- **Measure.** `just gpu` counts the layers on each screen (needs
  `just dev-local`; fails over 120, prints what makes them). `CPU=4 just gpu`
  (6 for a low-tier phone) also slows the CPU as DevTools does, lifts the
  frame cap and fails a page whose p99 frame misses 90 Hz (11 ms): the main
  thread's part, without a phone. With an Android
  phone on adb (`adb devices`, unlocked), `just gpu-phone` measures real
  frame rates and dropped frames on a production build that keeps the dev
  pages (`PHONE_BROWSER=com.brave.browser` for Brave; the dev build drops
  frames of its own, and a plain build leaves the dev pages blank). Never
  drive the phone through Playwright to measure: attached, it slows the
  phone's drawing (16 fps where the page runs at 60).

## The look (`tests/design.test.ts`)

Every screen is built from the same few pieces, so none drifts into its own
style. The test fails when one does.

- **Lounge**: every screen's `<main>` has the `lounge` background (plum, an
  even card-back lattice with no focal point) and one centred `column` (`layout.css`: `--column` wide, `--gutter`
  sides). Sheets are `--sheet` wide.
- **Top bar**: a page reached from home starts with `kit/TopBar` (back button,
  title in yellow capitals).
- **Notice**: any full screen that tells you something instead of showing a
  page (an error, a table you can't get into, a new version, an in-app
  browser) is `kit/Notice`: Telly floating with a face that fits (`cry` when
  something broke, `meh` when it isn't there), a heading, a line, the buttons.
- **Buttons**: big buttons are the `btn-*` styles in `src/routes/layout.css`:
  `btn-brass` the main action, `btn-ghost` the way out, `btn-white` Google,
  `btn-red` leave, `btn-green` done; add `btn-long` when the label is too
  long for the button. Labels in capitals. Don't restyle a
  button in a page; the poker action bar (`Dock`) is the one exception.
- **Codes**: a table code is always on `kit/CodeSign` (the LED sign), never
  plain text.
- **Sign-in**: `SignInBar` at the bottom of the screen, wherever you sign in.
- **Icons**: decoration is drawn (`kit/Icon` line icons, or SVG like
  `kit/Crown`), never emoji. Emoji are only for reactions players send.
- **The dealer** is Telly, the floating TV with an amber dot-matrix face
  (`table/faces.ts`). No hands, gloves or creatures; an amber beam does the
  work.
- **Type and colour**: Lilita One (`--font-chunky`) for headings, labels and
  numbers; Nunito (`--font-body`) for sentences. Headings yellow `#ffcf4a`
  with a `#a8650a` drop; body text cream at 75-85%; cards
  `rgba(24, 8, 30, 0.88)` with 20px corners.
- **Styles stay scoped**: a component's CSS styles only its own markup. No
  `:global` or `!important`: to change how a child looks, give it a prop or
  read a `--custom-property` the parent sets (`Avatar`'s `--avatar-ring`).
- **Nothing twice**: before writing a style or a piece of markup, look in
  `kit/` (`Sheet`, `MenuSheet` + `Tile`, `IconButton`, `BottomBar`, `Faces`,
  `Switch`, `Icon`, `ChipFace`, `TrayChip`) and `layout.css` (`--chip-*`).
  A game's table sits in `table/TableFrame` with `table/Telly`; a bar
  without a bet sheet is `table/DockBar`. A style block copied into a second
  component fails the test: share a component or a variable instead. Line icons are paths in `kit/Icon`.
- **No god components**: a `.svelte` file over 800 lines fails the test.
  Split logic into `.svelte.ts` modules and parts into components, the way
  `Table` is split across `table/` (`stage`, `chipMoves`, `dealing`, ...).
- **Browser storage** goes through `client/stored.ts`, never `localStorage`.
- **Motion**: animate only `transform` and `opacity`; every effect has a
  low-effects version (`quality.low`) that holds still.
