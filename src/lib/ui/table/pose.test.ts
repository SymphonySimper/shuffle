import { gsap } from 'gsap';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Poses } from './pose';

let clock = 1000;
vi.spyOn(performance, 'now').mockImplementation(() => clock);
afterEach(() => void (clock = 1000));

/** What gsap itself gives for the same tween, `ms` in. */
function gsapAt(from: number, vars: gsap.TweenVars, ms: number) {
	const q = { v: from };
	const tw = gsap.to(q, { ...vars, paused: true });
	tw.totalTime(ms / 1000, true);
	tw.kill();
	return q.v;
}

describe('Poses moves like gsap', () => {
	const cases: [string, gsap.TweenVars][] = [
		['default ease', { v: 10, duration: 0.5 }],
		['elastic', { v: -16, duration: 1, ease: 'elastic.out(1.4,.22)' }],
		['bounce', { v: -22, duration: 0.65, ease: 'bounce.out' }],
		['yoyo', { v: 30, duration: 0.11, yoyo: true, repeat: 15, ease: 'sine.inOut' }],
		['yoyo, even repeats', { v: 14, duration: 0.12, yoyo: true, repeat: 12 }]
	];
	for (const [name, vars] of cases)
		it(name, () => {
			const p = new Poses();
			const { v, ...opts } = vars;
			p.to({ antL: v as number, ...(opts as object) });
			for (let ms = 0; ms <= 2000; ms += 17)
				expect(p.value('antL', 1000 + ms)).toBeCloseTo(gsapAt(0, vars, ms), 6);
		});

	it('waits out a delay, then starts from where it is', () => {
		const p = new Poses();
		p.set({ leanX: 5 });
		p.to({ leanX: 15, duration: 1, delay: 0.5, ease: 'power2.inOut' });
		expect(p.value('leanX', 1400)).toBe(5);
		expect(p.value('leanX', 2000)).toBeCloseTo(10, 6);
		expect(p.value('leanX', 2500)).toBe(15);
	});

	it('a new move takes over from where the last one has got to', () => {
		const p = new Poses();
		p.to({ hop: -20, duration: 1, ease: 'none' });
		clock = 1500;
		p.to({ hop: 0, duration: 1, ease: 'none' });
		expect(p.value('hop', 1500)).toBeCloseTo(-10, 6);
		expect(p.value('hop', 2000)).toBeCloseTo(-5, 6);
		expect(p.at(3000).hop).toBe(0);
	});

	it('stop holds where it is', () => {
		const p = new Poses();
		p.to({ zoom: 2, duration: 1, ease: 'none' });
		clock = 1250;
		p.stop(['zoom']);
		clock = 5000;
		expect(p.at().zoom).toBeCloseTo(1.25, 6);
	});
});
