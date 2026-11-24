/**
 * Chip looks and how to lay chips out on the felt. Display only: the server
 * decides what is paid; this just draws an amount as believable chips.
 */
import { DENOMS, type Chips } from '#lib/rules/client.ts';

export const CHIP_COLOR: Record<number, string> = {
	5: '#d81f36',
	10: '#2560c8',
	25: '#178a4f',
	50: '#2a1f33'
};

/** Chip counts -> a flat list of denominations, biggest first. */
export function chipList(chips: Chips): number[] {
	const out: number[] = [];
	for (let i = DENOMS.length - 1; i >= 0; i--)
		for (let n = 0; n < chips[i]!; n++) out.push(DENOMS[i]!);
	return out;
}

/** An amount drawn with the fewest chips (50s first). Display only. */
export function looksLike(amount: number): number[] {
	const out: number[] = [];
	for (const d of [50, 25, 10, 5]) while (amount >= d) (out.push(d), (amount -= d));
	return out;
}

/** Deterministic pseudo-random numbers, so a stack looks the same every render. */
export function seeded(seed: number) {
	let s = (Math.abs(Math.floor(seed)) % 2147483646) + 1;
	return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

export interface Pile {
	u: number;
	v: number;
	chips: number[];
}

/**
 * The chips actually in a pile, less `amount` of them (taken biggest first):
 * the pot's real chips without the bets still on their way in. Null when that
 * amount can't be taken out exactly.
 */
export function without(chips: Chips, amount: number): number[] | null {
	const left = [...chips];
	for (let i = DENOMS.length - 1; i >= 0 && amount > 0; i--)
		while (amount >= DENOMS[i]! && left[i]! > 0) {
			left[i]!--;
			amount -= DENOMS[i]!;
		}
	return amount === 0 ? chipList(left as unknown as Chips) : null;
}

/** Where the pot's stacks go round its centre, nearest first (table px). */
const SPOTS: [number, number][] = [
	[-16, -4],
	[14, -2],
	[-2, 12],
	[28, 12],
	[-30, 12],
	[4, -16],
	[-34, -8],
	[38, -4],
	[14, 24],
	[-18, 26],
	[-48, 2],
	[50, 8]
];
/**
 * Lay chips out as messy stacks around a centre point: each denomination in
 * stacks of up to 8, so a pot of many small chips spreads out instead of
 * being swapped for fewer big ones. Past the last spot, chips aren't drawn.
 */
export function pilesAround(chips: number[], [cu, cv]: [number, number], seed = 1): Pile[] {
	if (!chips.length) return [];
	const rnd = seeded(seed);
	const groups = new Map<number, number[]>();
	for (const d of chips) groups.set(d, [...(groups.get(d) ?? []), d]);
	const piles: Pile[] = [];
	for (const [, list] of groups)
		for (let i = 0; i < list.length && piles.length < SPOTS.length; i += 8) {
			const [du, dv] = SPOTS[piles.length]!;
			piles.push({
				u: cu + du + (rnd() - 0.5) * 4,
				v: cv + dv + (rnd() - 0.5) * 3,
				chips: list.slice(i, i + 8)
			});
		}
	return piles;
}
