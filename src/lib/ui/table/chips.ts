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
 * Split chips into a few messy stacks around a centre point: one stack per
 * denomination (capped in height), the overflow scattered as loose chips.
 */
export function pilesAround(chips: number[], [cu, cv]: [number, number], seed = 1): Pile[] {
	if (!chips.length) return [];
	const rnd = seeded(seed);
	const groups = new Map<number, number[]>();
	for (const d of chips) groups.set(d, [...(groups.get(d) ?? []), d]);
	const piles: Pile[] = [];
	const spots: [number, number][] = [
		[-16, -4],
		[14, -2],
		[-2, 12],
		[26, 12],
		[-28, 12],
		[4, -16]
	];
	let k = 0;
	for (const [, list] of groups) {
		const tall = list.slice(0, 7);
		const [du, dv] = spots[k++ % spots.length]!;
		piles.push({ u: cu + du, v: cv + dv, chips: tall });
		for (const d of list.slice(7, 13)) {
			const a = rnd() * Math.PI * 2;
			piles.push({ u: cu + Math.cos(a) * 34, v: cv + Math.sin(a) * 22, chips: [d] });
		}
	}
	return piles;
}
