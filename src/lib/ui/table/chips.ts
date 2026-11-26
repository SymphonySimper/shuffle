import { DENOMS, type Chips } from '#lib/rules/client.ts';

export const CHIP_COLOR: Record<number, string> = {
	5: '#d81f36',
	10: '#2560c8',
	25: '#178a4f',
	50: '#2a1f33'
};

export function chipList(chips: Chips): number[] {
	const out: number[] = [];
	for (let i = DENOMS.length - 1; i >= 0; i--)
		for (let n = 0; n < chips[i]!; n++) out.push(DENOMS[i]!);
	return out;
}

export function looksLike(amount: number): number[] {
	const out: number[] = [];
	for (const d of [50, 25, 10, 5]) while (amount >= d) (out.push(d), (amount -= d));
	return out;
}

export function seeded(seed: number) {
	let s = (Math.abs(Math.floor(seed)) % 2147483646) + 1;
	return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

export interface Pile {
	u: number;
	v: number;
	chips: number[];
}

export function without(chips: Chips, amount: number): number[] | null {
	const left = [...chips];
	for (let i = DENOMS.length - 1; i >= 0 && amount > 0; i--)
		while (amount >= DENOMS[i]! && left[i]! > 0) {
			left[i]!--;
			amount -= DENOMS[i]!;
		}
	return amount === 0 ? chipList(left as unknown as Chips) : null;
}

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

/** A player's stack beside their seat: up to four short columns, one per denomination. */
export function stackColumns(stack: Chips) {
	const cols = DENOMS.map((d, i) => ({ d, n: Math.min(stack[i]!, 8) })).filter((c) => c.n > 0);
	return cols.map((c, i) => ({
		d: c.d,
		chips: Array<number>(c.n).fill(c.d),
		du: cols.length === 1 ? 0 : i % 2 ? 9 : -9,
		dv: cols.length <= 2 ? 0 : i < 2 ? -9 : 9
	}));
}

/** A chip's radius and thickness, in table units, as `ChipStack` draws it. */
export const CHIP_R = 15;
export const CHIP_T = 4;

/** The shadow a pile of `n` chips casts on the felt: its size and how far it falls. */
export function chipCast(n: number) {
	const m = Math.min(n, 8);
	return { s: 32 + n * 1.4, x: 2 + m * 0.9, y: 4 + m * 1.7, a: 0.6 - m * 0.02 };
}
