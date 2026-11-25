// The hand under a mouse, like the macOS Dock: the cards near the pointer grow
// and rise, the nearest most, and the others slide aside to make room.

/** how much bigger the card right under the pointer gets */
const BOOST = 0.55;
/** how far (stage px) the growth reaches either side of the pointer */
const REACH = 80;
/** how far the card under the pointer rises, on top of growing */
const RISE = 18;

export interface Mag {
	scale: number;
	/** sideways, to make room for the cards growing beside it */
	dx: number;
	rise: number;
	/** 0 to 1: how close the pointer is (the nearest card stands up straight) */
	near: number;
}

const NONE: Mag = { scale: 1, dx: 0, rise: 0, near: 0 };

/** For cards at `xs` (their centres) of width `w`, with the pointer at `at` (or away). */
export function magnify(xs: number[], w: number, at: number | null): Mag[] {
	if (at === null) return xs.map(() => NONE);
	const near = xs.map((x) => Math.exp(-2.2 * ((x - at) / REACH) ** 2));
	const grown = near.map((n) => w * BOOST * n);
	return xs.map((x, i) => ({
		scale: 1 + BOOST * near[i]!,
		// every card that grows pushes the others away from it by half its growth
		dx: grown.reduce((sum, g, j) => (j === i ? sum : sum + Math.sign(x - xs[j]!) * g * 0.5), 0),
		rise: RISE * near[i]!,
		near: near[i]!
	}));
}
