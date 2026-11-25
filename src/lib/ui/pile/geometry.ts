// Where Pile-Up's things lie on the felt (felt coordinates, like table/geometry.ts)
// and where your hand sits on the stage.
import { DECK, STAGE_H, STAGE_W, type Pt } from '../table/geometry';

/** the draw pile, under Telly where poker's deck sits: he does all the card handling */
export const DRAW_AT: Pt = DECK;
export const DRAW_W = 44;
/** the middle of the felt */
export const RING = { c: [160, 268] as Pt };

/**
 * The line round the felt that shows which way play goes: painted parallel to
 * the rail like poker's all-in inlay (the felt is a 320 x 560 stadium).
 */
export const TRACK = { inset: 24, w: 320, h: 560 };
const TR = TRACK.w / 2 - TRACK.inset;
const SIDE = TRACK.h - TRACK.w;
const QUARTER = (Math.PI * TR) / 2;
export const TRACK_LEN = 4 * QUARTER + 2 * SIDE;

/** A point on the track, `s` along it clockwise from the top middle, and which way it runs there (degrees). */
export function trackAt(s: number): { x: number; y: number; along: number } {
	s = ((s % TRACK_LEN) + TRACK_LEN) % TRACK_LEN;
	const cx = TRACK.w / 2;
	const top = TRACK.w / 2;
	const bottom = TRACK.h - TRACK.w / 2;
	const arc = (cy: number, from: number, d: number) => {
		const a = from + d / TR;
		return {
			x: cx + TR * Math.cos(a),
			y: cy + TR * Math.sin(a),
			along: ((a + Math.PI / 2) * 180) / Math.PI
		};
	};
	if (s < QUARTER) return arc(top, -Math.PI / 2, s);
	s -= QUARTER;
	if (s < SIDE) return { x: cx + TR, y: top + s, along: 90 };
	s -= SIDE;
	if (s < 2 * QUARTER) return arc(bottom, 0, s);
	s -= 2 * QUARTER;
	if (s < SIDE) return { x: cx - TR, y: bottom - s, along: 270 };
	return arc(top, Math.PI, s - SIDE);
}
/** the discard pile, in the middle of the ring */
export const DISCARD_AT: Pt = RING.c;
export const PILE_CARD_W = 66;
/** the running total of a pile-up */
export const PENDING_AT: Pt = [160, 410];
/** the cards a spin flipped, laid out in a row */
export const FLIPS_AT: Pt = [160, 392];

/**
 * Where a card lies on the discard pile: a little off the middle and turned,
 * the same for a card every time, so the pile looks thrown and stays put.
 */
export function messy(card: number): { du: number; dv: number; rot: number } {
	let h = Math.imul(card + 1, 2654435761) >>> 0;
	const r = () => {
		h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
		return h / 4294967296 - 0.5;
	};
	return { du: r() * 24, dv: r() * 20, rot: r() * 56 };
}

/** Your hand: a fan along the bottom of the stage. */
export const HAND_CARD_W = 58;
/** the bottom of your cards */
export const HAND_Y = STAGE_H - 10;
/** the fan stays between the two seats at the bottom corners */
const HAND_SPAN = STAGE_W - 150;

export interface Fanned {
	x: number;
	y: number;
	rot: number;
}

/** Spread n cards across the stage, wider apart when there are few. */
export function fan(n: number): Fanned[] {
	const room = HAND_SPAN - HAND_CARD_W;
	const step = n > 1 ? Math.min(44, room / (n - 1)) : 0;
	const tilt = Math.min(2.5, 24 / Math.max(1, n));
	const mid = (n - 1) / 2;
	return Array.from({ length: n }, (_, i) => {
		const d = i - mid;
		return { x: STAGE_W / 2 + d * step, y: HAND_Y + d * d * (step / 46) * 1.1, rot: d * tilt };
	});
}
