import { describe, expect, it } from 'vitest';
import { ago, clock, dayHeading } from './time';

const now = new Date(2026, 10, 24, 21, 0).getTime(); // Tue 24 Nov 2026, 9 pm local
const at = (d: number, h: number, m = 0, y = 2026, mo = 10) => new Date(y, mo, d, h, m).getTime();

describe('time labels', () => {
	it('says roughly how long ago', () => {
		expect(ago(now - 20_000, now)).toBe('Just now');
		expect(ago(now - 12 * 60_000, now)).toBe('12m ago');
		expect(ago(at(24, 18), now)).toBe('3h ago');
		expect(ago(at(23, 23), now)).toBe('Yesterday');
		expect(ago(at(20, 12), now)).toBe('Fri');
		expect(ago(at(2, 12), now)).toBe('2 Nov');
		expect(ago(at(2, 12, 0, 2025), now)).toBe('2 Nov 2025');
	});

	it('heads each day and gives a clock time', () => {
		expect(dayHeading(at(24, 1), now)).toBe('Today');
		expect(dayHeading(at(23, 1), now)).toBe('Yesterday');
		expect(dayHeading(at(20, 1), now)).toBe('Fri 20 Nov');
		expect(clock(at(24, 21, 41))).toBe('9:41 pm');
		expect(clock(at(24, 9, 5))).toBe('9:05 am');
	});
});
