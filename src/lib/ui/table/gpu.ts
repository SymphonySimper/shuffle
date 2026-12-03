import { gsap } from 'gsap';

/**
 * Plays a motion on the GPU: `at(t)` (t from 0 to 1 through it) is sampled
 * every SAMPLE_MS into keyframes the compositor plays by itself, blending
 * between them at the screen's own rate, so springs and bounces keep their
 * shape and the page does no work for it per frame. Sampling is the work
 * a deal does all at once (40 cards for six players), so no finer than needed.
 */
const SAMPLE_MS = 25;
export function playOnGpu(el: Element, at: (t: number) => Keyframe, ms: number): Animation {
	const n = Math.max(2, Math.ceil(ms / SAMPLE_MS));
	const frames = Array.from({ length: n + 1 }, (_, i) => ({ ...at(i / n), offset: i / n }));
	return el.animate(frames, { duration: ms, fill: 'both', easing: 'linear' });
}

/**
 * A gsap path for a plain object (`path` adds its tweens to a timeline),
 * ready for `playOnGpu`: `keys(look)` gives the frames for one element, from
 * a copy of `start` moved along the path. Its length is `ms`; `kill` it once
 * its frames are taken.
 */
export function onPath<T extends object>(
	start: T,
	path: (tl: gsap.core.Timeline, q: T) => unknown
) {
	const q = { ...start };
	const tl = gsap.timeline({ paused: true });
	path(tl, q);
	const ms = tl.duration() * 1000;
	return {
		ms,
		keys: (look: (q: T) => Keyframe) => (t: number) => {
			tl.time((t * ms) / 1000, true);
			return look(q);
		},
		kill: () => void tl.kill()
	};
}

/** An endless back-and-forth sine on the GPU, in step with other loops from `start`. */
export function loopOnGpu(el: Element, frames: Keyframe[], ms: number, start: number) {
	const a = el.animate(frames, {
		duration: ms,
		iterations: Infinity,
		direction: 'alternate',
		easing: 'cubic-bezier(0.37, 0, 0.63, 1)'
	});
	a.startTime = start;
	return a;
}
