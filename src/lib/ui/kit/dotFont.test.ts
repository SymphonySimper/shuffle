import { describe, expect, it } from 'vitest';
import { CODE_ALPHABET } from '#lib/rules/client.ts';
import { dots, hasGlyph } from './dotFont';

describe('dot font', () => {
	it('can spell every table code', () => {
		expect([...CODE_ALPHABET].filter((ch) => !hasGlyph(ch))).toEqual([]);
	});

	it('lays characters out on a 5 x 7 grid with a gap between them', () => {
		const d = dots('P2');
		expect(d).toHaveLength(70);
		expect(Math.max(...d.map((p) => p.x))).toBe(10);
		// P's top row is 11110; the next character starts at column 6
		expect(d.filter((p) => p.y === 0 && p.x < 5).map((p) => p.on)).toEqual([
			true,
			true,
			true,
			true,
			false
		]);
		expect(d.find((p) => p.x === 6 && p.y === 0)?.on).toBe(false);
	});

	it('leaves unknown characters dark', () => {
		expect(dots(' ').every((p) => !p.on)).toBe(true);
	});
});
