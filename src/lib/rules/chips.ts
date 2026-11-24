export const DENOMS = [5, 10, 25, 50] as const;
export const SMALLEST = 5;
export type Chips = [number, number, number, number];

export const noChips = (): Chips => [0, 0, 0, 0];
export const valueOf = (c: Chips): number => c.reduce((sum, n, i) => sum + n * DENOMS[i]!, 0);
export const countOf = (c: Chips): number => c.reduce((a, b) => a + b, 0);
export const add = (a: Chips, b: Chips): Chips => a.map((n, i) => n + b[i]!) as Chips;

export function sub(a: Chips, b: Chips): Chips {
	const out = a.map((n, i) => n - b[i]!) as Chips;
	if (out.some((n) => n < 0)) throw new Error('chip subtraction below zero');
	return out;
}

export const isSubset = (part: Chips, of: Chips): boolean =>
	part.every((n, i) => n >= 0 && n <= of[i]!);
export const isValidAmount = (amount: number): boolean =>
	Number.isInteger(amount) && amount >= 0 && amount % SMALLEST === 0;

export function fromAmount(amount: number): Chips {
	if (!isValidAmount(amount)) throw new Error(`amount ${amount} is not a multiple of ${SMALLEST}`);
	const out = noChips();
	let rest = amount;
	for (let i = DENOMS.length - 1; i >= 0; i--) {
		out[i] = Math.floor(rest / DENOMS[i]!);
		rest -= out[i]! * DENOMS[i]!;
	}
	return out;
}

export function choosePayment(stack: Chips, amount: number): Chips | null {
	const total = valueOf(stack);
	if (amount > total) return null;
	if (amount === 0) return noChips();
	const units = total / SMALLEST;
	const best = new Array<number>(units + 1).fill(Infinity);
	const pick: (Chips | null)[] = new Array(units + 1).fill(null);
	best[0] = 0;
	pick[0] = noChips();
	for (let d = 0; d < DENOMS.length; d++) {
		const step = DENOMS[d]! / SMALLEST;
		for (let k = 0; k < stack[d]!; k++) {
			for (let s = units; s >= step; s--) {
				const prev = s - step;
				if (best[prev]! + 1 < best[s]! && pick[prev] && pick[prev]![d]! < stack[d]!) {
					best[s] = best[prev]! + 1;
					const next = [...pick[prev]!] as Chips;
					next[d]!++;
					pick[s] = next;
				}
			}
		}
	}
	for (let s = amount / SMALLEST; s <= units; s++) if (pick[s]) return pick[s]!;
	return null;
}

export interface Payment {
	tossed: Chips;
	change: Chips;
	stackAfter: Chips;
	received: Chips;
}

export function pay(stack: Chips, amount: number, tossed?: Chips): Payment | null {
	if (!isValidAmount(amount)) return null;
	const chosen = tossed ?? choosePayment(stack, amount);
	if (!chosen || !isSubset(chosen, stack) || valueOf(chosen) < amount) return null;
	const over = valueOf(chosen) - amount;
	const change = fromAmount(over);
	const stackAfter = add(sub(stack, chosen), change);
	const received = over === 0 ? chosen : fromAmount(amount);
	return { tossed: chosen, change, stackAfter, received };
}

export function takeFrom(inventory: Chips, amount: number): { given: Chips; remaining: Chips } {
	if (amount > valueOf(inventory)) throw new Error('inventory too small');
	const exact = choosePayment(inventory, amount);
	if (exact && valueOf(exact) === amount) return { given: exact, remaining: sub(inventory, exact) };
	return { given: fromAmount(amount), remaining: fromAmount(valueOf(inventory) - amount) };
}

export const DEFAULT_STARTING_CHIPS: Chips = [4, 4, 4, 4];
