// Where Peek's cards sit: the deck and the pile side by side in the middle of
// the felt (the two places a turn draws from), the pot under them, each other
// player's four in a 2 x 2 on the felt in front of their seat, yours in a row
// along the bottom, and the card in play held up in Telly's beam under him.
import { project, STAGE_H, STAGE_W, type Pt } from '../table/geometry';
import type { Slot } from '../table/geometry';

/** the deck and the pile, on the felt */
export const DECK_AT: Pt = [129, 230];
export const PILE_AT: Pt = [191, 230];
/** one size for both, so they read as the two choices of a turn */
export const MIDDLE_W = 48;
/** one of someone else's four, on the felt, at a table of up to four others (smaller with more) */
export const GRID_W = 32;
const gridScale = (others: number) => (others <= 4 ? 1 : others <= 5 ? 0.8 : 0.74);
/** your four, upright along the bottom of the stage, clear of the line over your bar */
export const MINE_W = 62;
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

/**
 * Someone else's four, 2 x 2 in front of their seat, upright to you so every
 * card reads the same way (top row 0 1, bottom row 2 3), with a slight turn
 * toward the seat; smaller at a full table. `others`: how many seats it
 * shares the table with.
 */
export function gridOf(slot: Slot, others: number): FlatCard[] {
	const [cu, cv] = gridMid(slot);
	const k = gridScale(others);
	const rot = slot.rot * 0.08;
	return [
		[-18, -24],
		[18, -24],
		[-18, 24],
		[18, 24]
	].map(([dx, dy]) => flatAt(cu + k * dx!, cv + k * dy!, GRID_W * k, rot));
}

/** Straight in from the seat (poker's cards sit off to one side): between its stack and its bet. */
const gridMid = (slot: Slot): Pt => [
	slot.stack[0] + (slot.bet[0] - slot.stack[0]) * 0.7,
	slot.stack[1] + (slot.bet[1] - slot.stack[1]) * 0.7
];

/** The middle of someone's four on the stage, and a spot just past it toward the middle of the felt. */
export function gridEdge(slot: Slot): { mid: Pt; out: Pt } {
	const [x, y] = project(...gridMid(slot));
	const [cx, cy] = project(160, 280);
	const d = Math.hypot(cx - x, cy - y) || 1;
	return { mid: [x, y], out: [x + ((cx - x) / d) * 40, y + ((cy - y) / d) * 40] };
}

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
