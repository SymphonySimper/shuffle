// Pile-Up's deck: 160 cards, each known by its index (0..159) into DECK.
// Four colours (each with its own shape on the card) and wild cards with none.

export const COLORS = ['red', 'gold', 'green', 'blue'] as const;
export type Color = (typeof COLORS)[number];

export type Kind =
	'number' | 'skip' | 'reverse' | 'skipAll' | 'dump' | 'draw' | 'wild' | 'wildDraw' | 'spin';

export interface PileCard {
	/** null for the wild cards */
	color: Color | null;
	kind: Kind;
	/** the number on a number card, or how many a draw card makes you take */
	n: number;
}

/** Per colour: two of each number, and the action cards. */
const PER_COLOR: [Kind, number, number][] = [
	...Array.from({ length: 10 }, (_, n) => ['number', n, 2] as [Kind, number, number]),
	['skip', 0, 3],
	['reverse', 0, 3],
	['skipAll', 0, 2],
	['dump', 0, 3],
	['draw', 2, 2],
	['draw', 4, 2]
];
const WILDS: [Kind, number, number][] = [
	['wild', 0, 4],
	['wildDraw', 6, 4],
	['wildDraw', 10, 4],
	['spin', 0, 8]
];

export const DECK: readonly PileCard[] = [
	...COLORS.flatMap((color) =>
		PER_COLOR.flatMap(([kind, n, copies]) =>
			Array.from({ length: copies }, () => ({ color, kind, n }))
		)
	),
	...WILDS.flatMap(([kind, n, copies]) =>
		Array.from({ length: copies }, () => ({ color: null, kind, n }))
	)
];
export const DECK_SIZE = DECK.length;

export const cardOf = (id: number): PileCard => DECK[id]!;
export const isWild = (id: number) => cardOf(id).color === null;
/** How many a draw card makes the next player take (0 for any other card). */
export const drawValue = (id: number): number => {
	const c = cardOf(id);
	return c.kind === 'draw' || c.kind === 'wildDraw' ? c.n : 0;
};
/** Two cards with the same face, whatever their colour (a 7 on a 7, a skip on a skip). */
export const sameFace = (a: number, b: number): boolean => {
	const x = cardOf(a);
	const y = cardOf(b);
	return x.color !== null && y.color !== null && x.kind === y.kind && x.n === y.n;
};
/** The ids of every card, in deck order. */
export const allCards = (): number[] => Array.from({ length: DECK_SIZE }, (_, i) => i);
/** The first card of a kind and colour, for tests and dev pages. */
export function find(kind: Kind, color: Color | null, n = 0, skip = 0): number {
	let seen = 0;
	for (let i = 0; i < DECK_SIZE; i++) {
		const c = DECK[i]!;
		if (c.kind === kind && c.color === color && c.n === n && seen++ === skip) return i;
	}
	throw new Error(`no ${color ?? 'wild'} ${kind} ${n}`);
}
