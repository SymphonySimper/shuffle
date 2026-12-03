// Where Peek's cards sit: the deck and the pile side by side in the middle of
// the felt (the two places a turn draws from), yours in a row along the
// bottom, and the card in play held up in Telly's beam under him. Everyone
// else's four stay in their hands, off the table, until a power brings them
// onto your plate or into the beam.
import { project, STAGE_H, STAGE_W, type Pt } from '../table/geometry';

/** the deck and the pile, on the felt */
export const DECK_AT: Pt = [129, 230];
export const PILE_AT: Pt = [191, 230];
/** one size for both, so they read as the two choices of a turn */
export const MIDDLE_W = 48;
/** your four, upright along the bottom of the stage, clear of the line over your bar */
export const MINE_W = 62;
/** how far a card lifts when it's picked or in play: yours, and a row's */
export const MINE_LIFT = 16;
export const ROW_LIFT = 10;
export const MINE_GAP = 10;
export const MINE_Y = STAGE_H - 66;
/** the card in play, held up in the beam under Telly */
export const HELD_AT: Pt = [STAGE_W / 2, 226];
export const HELD_W = 56;

/** Your four, left to right, on the stage. */
export const mineAt = (slot: number): Pt => [
	STAGE_W / 2 + (slot - 1.5) * (MINE_W + MINE_GAP),
	MINE_Y + Math.abs(slot - 1.5) * 3
];
export const mineRot = (slot: number) => (slot - 1.5) * 2.5;

/** A card lying on the felt: where it shows on the stage, how wide, turned how. */
export interface FlatCard {
	x: number;
	y: number;
	w: number;
	rot: number;
}

function flatAt(u: number, v: number, w: number, rot: number): FlatCard {
	const [x, y, k] = project(u, v);
	return { x, y, w: w * k, rot };
}

/** A row of someone else's four: where each card's middle is, and how wide they show. */
export interface Row {
	at: Pt[];
	w: number;
}

/** Your power's plate: it slides up over the bottom of the table, with who to pick along its top and their four in a column over each of yours. */
export const PLATE_TOP = 272;
export const PLATE_TABS_Y = PLATE_TOP + 46;
export const plateRow = (): Row => ({
	at: [0, 1, 2, 3].map((slot) => [mineAt(slot)[0], MINE_Y - 153]),
	w: MINE_W
});

/** Someone's four in Telly's beam on the open felt under the pile, for everyone: someone else's swap or power, or the round's end. */
export const BEAM_W = 46;
export const beamRow = (): Row => ({
	at: [0, 1, 2, 3].map((slot) => [STAGE_W / 2 + (slot - 1.5) * (BEAM_W + 12), 405]),
	w: BEAM_W
});

/** A card flying to or from a seat (theirs aren't on the table): small, at the avatar. */
export const SEAT_W = 22;

/** The pile, a little untidy: each card keeps the same skew wherever it shows. */
export function pileCard(card: number): FlatCard {
	const r = ((card * 2654435761) >>> 0) / 4294967296;
	return flatAt(
		PILE_AT[0] + (r - 0.5) * 8,
		PILE_AT[1] + ((r * 7) % 6) - 3,
		MIDDLE_W,
		(r - 0.5) * 30
	);
}

/** The deck: a few backs, fewer as it runs down. */
export const deckCards = (count: number): FlatCard[] =>
	[0, 1, 2]
		.slice(0, count ? Math.min(3, Math.ceil(count / 12)) : 0)
		.map((i) => flatAt(DECK_AT[0] + i * 0.6, DECK_AT[1] - i * 2.4, MIDDLE_W, i * 2 - 2));

/** The deck's top card on the stage, and how wide it shows. */
export function deckSpot(): { at: Pt; w: number } {
	const [x, y, k] = project(...DECK_AT);
	return { at: [x, y], w: MIDDLE_W * k };
}
export function pileSpot(): { at: Pt; w: number } {
	const [x, y, k] = project(...PILE_AT);
	return { at: [x, y], w: MIDDLE_W * k };
}
