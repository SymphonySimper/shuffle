import { gsap } from 'gsap';

/**
 * Plays a motion on the GPU: `at(t)` (t from 0 to 1 through it) is sampled
 * into keyframes that the compositor plays by itself, so the page does no work
 * for it per frame. Writing a transform from script every frame instead makes
 * Chrome redo its layers for the whole page each frame (unless the transform
 * is a plain move), which held live poker on a Moto G52 under 70 fps.
 * Sampled every frame at 60 Hz, so springs and bounces keep their shape.
 */
export function playOnGpu(el: Element, at: (t: number) => Keyframe, ms: number): Animation {
	const n = Math.max(2, Math.ceil(ms / 16));
	const frames = Array.from({ length: n + 1 }, (_, i) => ({ ...at(i / n), offset: i / n }));
	return el.animate(frames, { duration: ms, fill: 'forwards', easing: 'linear' });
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
