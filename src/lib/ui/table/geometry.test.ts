import { describe, expect, it } from 'vitest';
import { slotsFor } from './geometry';

const seats = (...n: number[]) => n.map((seat) => ({ userId: `p${seat}`, seat }));

describe('slotsFor', () => {
	it('puts a lone opponent at the far end', () => {
		expect([...slotsFor(seats(0, 3), 0)]).toEqual([['p3', 4]]);
	});
	it('spreads two opponents to the far corners, in clockwise order from your left', () => {
		expect([...slotsFor(seats(5, 1, 2), 5)]).toEqual([
			['p1', 3],
			['p2', 5]
		]);
	});
	it('fills every rim spot at a full table', () => {
		const m = slotsFor(seats(0, 1, 2, 3, 4, 5, 6, 7), 2);
		expect([...m.values()]).toEqual([1, 2, 3, 4, 5, 6, 7]);
		expect(m.get('p3')).toBe(1);
		expect(m.get('p1')).toBe(7);
	});
	it('shows every seated player to a spectator, who has no dock', () => {
		expect([...slotsFor(seats(0, 4), null)]).toEqual([
			['p0', 3],
			['p4', 5]
		]);
	});
});
