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
  `/dev/table`, `/dev/loading`, `/dev/error`, `/dev/results`, `/dev/votes`
  (each file's top comment lists its options).
- Table, rules or backend change: `just games` plays real 2, 4 and 6 player
  games on mixed devices and checks every screen after every move.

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

## The look (`tests/design.test.ts`)

Every screen is built from the same few pieces, so none drifts into its own
style. The test fails when one does.

- **Lounge**: every screen's `<main>` has the `lounge` background (plum, soft
  rays) and one centred `column` (`layout.css`: `--column` wide, `--gutter`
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
  A style block copied into a second component fails the test: share a
  component or a variable instead. Line icons are paths in `kit/Icon`.
- **No god components**: a `.svelte` file over 800 lines fails the test.
  Split logic into `.svelte.ts` modules and parts into components, the way
  `Table` is split across `table/` (`stage`, `chipMoves`, `dealing`, ...).
- **Browser storage** goes through `client/stored.ts`, never `localStorage`.
- **Motion**: animate only `transform` and `opacity`; every effect has a
  low-effects version (`quality.low`) that holds still.
