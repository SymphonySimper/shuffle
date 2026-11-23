import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
	add,
	choosePayment,
	countOf,
	fromAmount,
	isSubset,
	pay,
	sub,
	takeFrom,
	valueOf,
	type Chips
} from './chips';

const chips = fc.tuple(
	fc.integer({ min: 0, max: 12 }),
	fc.integer({ min: 0, max: 12 }),
	fc.integer({ min: 0, max: 12 }),
	fc.integer({ min: 0, max: 12 })
) as fc.Arbitrary<Chips>;

describe('chip bank', () => {
	it('fromAmount gives the fewest chips', () => {
		expect(fromAmount(85)).toEqual([0, 1, 1, 1]);
		expect(fromAmount(0)).toEqual([0, 0, 0, 0]);
		expect(() => fromAmount(7)).toThrow();
	});

	it('pays exactly with three tens instead of overpaying with a 25', () => {
		expect(choosePayment([0, 3, 1, 0], 30)).toEqual([0, 3, 0, 0]);
	});

	it('overpays by the smallest amount when no exact payment exists', () => {
		// Only 50s: paying 15 overpays to 50.
		expect(choosePayment([0, 0, 0, 2], 15)).toEqual([0, 0, 0, 1]);
		// 25 + 10 + 10: paying 40 -> exact impossible (35 or 45), pick 45.
		expect(valueOf(choosePayment([0, 2, 1, 0], 40)!)).toBe(45);
	});

	it('returns null when the stack is too small', () => {
		expect(choosePayment([1, 0, 0, 0], 10)).toBeNull();
	});

	it('pay returns change and keeps value', () => {
		const r = pay([0, 0, 0, 1], 15)!;
		expect(r.tossed).toEqual([0, 0, 0, 1]);
		expect(valueOf(r.change)).toBe(35);
		expect(valueOf(r.received)).toBe(15);
		expect(valueOf(r.stackAfter)).toBe(35);
	});

	it('pay rejects tossed chips not in the stack or worth too little', () => {
		expect(pay([1, 0, 0, 0], 5, [0, 1, 0, 0])).toBeNull();
		expect(pay([2, 0, 0, 0], 10, [1, 0, 0, 0])).toBeNull();
	});

	it('property: paying conserves value and never exceeds the stack', () => {
		fc.assert(
			fc.property(chips, fc.integer({ min: 0, max: 200 }), (stack, units) => {
				const amount = units * 5;
				const r = pay(stack, amount);
				if (amount > valueOf(stack)) return r === null;
				if (!r) return false;
				return (
					isSubset(r.tossed, stack) &&
					valueOf(r.received) === amount &&
					valueOf(r.stackAfter) === valueOf(stack) - amount
				);
			})
		);
	});

	it('property: an exact payment is found whenever one exists', () => {
		fc.assert(
			fc.property(chips, chips, (stack, subset) => {
				const part = subset.map((n, i) => Math.min(n, stack[i]!)) as Chips;
				const amount = valueOf(part);
				const r = choosePayment(stack, amount)!;
				return valueOf(r) === amount && countOf(r) <= countOf(part);
			})
		);
	});

	it('property: takeFrom gives the exact amount', () => {
		fc.assert(
			fc.property(chips, fc.integer({ min: 0, max: 1000 }), (inv, n) => {
				const amount = Math.min(valueOf(inv), n * 5);
				const { given, remaining } = takeFrom(inv, amount);
				return valueOf(given) === amount && valueOf(remaining) === valueOf(inv) - amount;
			})
		);
	});

	it('sub throws below zero, add adds', () => {
		expect(add([1, 2, 3, 4], [1, 1, 1, 1])).toEqual([2, 3, 4, 5]);
		expect(() => sub([0, 0, 0, 0], [1, 0, 0, 0])).toThrow();
	});
});
