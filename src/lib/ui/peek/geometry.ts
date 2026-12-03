// Where Peek's cards sit: the deck under Telly (poker's), the pile beside the
// pot, each player's four in a 2 x 2 on the felt in front of their seat, yours
// in a row along the bottom, and the card in play held up in Telly's beam.
// The pile and the card in play keep to the middle, clear of every seat's four.
import { project, STAGE_H, STAGE_W, type Pt } from '../table/geometry';
import type { Slot } from '../table/geometry';

/** the pile, on the felt */
export const PILE_AT: Pt = [122, 165];
export const PILE_W = 42;
/** the deck's cards on the felt */
export const DECK_W = 40;
/** one of someone else's four, on the felt */
export const GRID_W = 24;
/** your four, upright along the bottom of the stage */
export const MINE_W = 62;
export const MINE_GAP = 10;
export const MINE_Y = STAGE_H - 52;
/** the card in play, held up over the felt */
export const HELD_AT: Pt = [236, 276];
export const HELD_W = 50;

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

/** Someone else's four, 2 x 2 in front of their seat: top row 0 1, bottom row 2 3. */
export function gridOf(slot: Slot): FlatCard[] {
	const [cu, cv] = slot.cards;
	const t = (slot.rot * Math.PI) / 180;
	return [
		[-13, -17],
		[13, -17],
		[-13, 17],
		[13, 17]
	].map(([dx, dy]) =>
		flatAt(
			cu + dx! * Math.cos(t) - dy! * Math.sin(t),
			cv + dx! * Math.sin(t) + dy! * Math.cos(t),
			GRID_W,
			slot.rot
		)
	);
}

/** The pile, a little untidy: each card keeps the same skew wherever it shows. */
export function pileCard(card: number): FlatCard {
	const r = ((card * 2654435761) >>> 0) / 4294967296;
	return flatAt(PILE_AT[0] + (r - 0.5) * 8, PILE_AT[1] + ((r * 7) % 6) - 3, PILE_W, (r - 0.5) * 36);
}

/** The deck under Telly: a few backs, fewer as it runs down. */
export const deckCards = (count: number): FlatCard[] =>
	[0, 1, 2]
		.slice(0, count ? Math.min(3, Math.ceil(count / 12)) : 0)
		.map((i) => flatAt(160 + i * 2, 40 - i * 3, DECK_W, i * 3));
