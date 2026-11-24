import { describe, expect, it } from 'vitest';
import { RIM, ME_SLOT, project, rimAt, slotsFor, type Slot } from './geometry';

const seats = (...n: number[]) => n.map((seat) => ({ userId: `p${seat}`, seat }));
const onScreen = (s: Slot) => project(...s.avatar);
/** Where along the rim a seat sits, clockwise from the top centre (0 .. RIM). */
function rimPos(s: Slot): number {
	let best = 0;
	let d = Infinity;
	for (let r = 0; r < RIM; r += 1) {
		const { at, out } = rimAt(r);
		const e = Math.hypot(at[0] + out[0] * 10 - s.avatar[0], at[1] + out[1] * 10 - s.avatar[1]);
		if (e < d) [d, best] = [e, r];
	}
	return best;
}

describe('slotsFor', () => {
	for (const playing of [true, false])
		for (let n = 2; n <= 8; n++) {
			const all = seats(...Array.from({ length: n }, (_, i) => i));
			const m = slotsFor(all, playing ? 0 : null);
			const list = [...m.values()];

			it(`${playing ? 'player' : 'spectator'}, ${n} seated: everyone on the rim, nobody touching`, () => {
				expect(m.size).toBe(playing ? n - 1 : n);
				for (let i = 0; i < list.length; i++)
					for (let j = i + 1; j < list.length; j++) {
						const [ax, ay] = onScreen(list[i]!);
						const [bx, by] = onScreen(list[j]!);
						expect(Math.hypot(ax - bx, ay - by)).toBeGreaterThan(64);
					}
			});
			it(`${playing ? 'player' : 'spectator'}, ${n} seated: the dealer's spot${playing ? ' and yours stay' : ' stays'} clear`, () => {
				for (const s of list) {
					const r = rimPos(s);
					expect(Math.min(r, RIM - r)).toBeGreaterThan(100);
					if (playing) expect(Math.abs(r - RIM / 2)).toBeGreaterThan(180);
				}
			});
		}

	it('keeps the real clockwise order, starting from your left', () => {
		const m = slotsFor(seats(5, 1, 2, 7), 5);
		// from your left (bottom left, going up), so rim position runs from the bottom
		const fromBottom = (r: number) => (r - RIM / 2 + RIM) % RIM;
		const byRim = [...m.entries()]
			.sort((a, b) => fromBottom(rimPos(a[1])) - fromBottom(rimPos(b[1])))
			.map(([id]) => id);
		expect(byRim).toEqual(['p7', 'p1', 'p2']);
	});
	it('puts a lone opponent across the table, by the dealer', () => {
		const [s] = [...slotsFor(seats(0, 3), 0).values()];
		expect(s!.avatar[1]).toBeLessThan(80);
	});
	it('fills the bottom of the table for a spectator', () => {
		const list = [...slotsFor(seats(0, 1, 2, 3, 4), null).values()];
		expect(Math.max(...list.map((s) => s.avatar[1]))).toBeGreaterThan(ME_SLOT.cards[1]);
	});
});
