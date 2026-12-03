import { backOut, cubicIn, cubicOut } from 'svelte/easing';
import { fade, fly, scale } from 'svelte/transition';
import { quality } from '#lib/client/quality.svelte.ts';

const ms = (n: number) => (quality.low ? 0 : n);

export const popIn = (node: Element, { delay = 0, duration = 280, start = 0.4 } = {}) =>
	scale(node, { delay, duration: ms(duration), start, easing: backOut });
export const popOut = (node: Element, { duration = 180 } = {}) =>
	scale(node, { duration: ms(duration), start: 0.85, easing: cubicIn });
export const fadeIn = (node: Element, { duration = 220 } = {}) =>
	fade(node, { duration: ms(duration), easing: cubicOut });
export const fadeOut = (node: Element, { duration = 200 } = {}) =>
	fade(node, { duration: ms(duration), easing: cubicIn });
export const driftOut = (node: Element) =>
	fly(node, { y: -14, duration: ms(260), easing: cubicIn });
export const slideUp = (
	node: Element,
	{ y = '100%' as number | string, duration = 300, opacity = 1 } = {}
) => fly(node, { y, opacity, duration: ms(duration), easing: cubicOut });
export const slideDown = (node: Element, { y = '100%' as number | string, duration = 220 } = {}) =>
	fly(node, { y, opacity: 1, duration: ms(duration), easing: cubicIn });
/** A card turning over: it opens out from its edge with its other side up. */
export const flipIn = (node: Element, { duration = 220 } = {}) => ({
	duration: ms(duration),
	easing: cubicOut,
	css: (t: number) => `transform: scaleX(${t.toFixed(3)})`
});
/** Grows out of a point on the screen (`at`, client px): the showdown out of Telly's screen. */
export function growFrom(node: Element, { at = null as [number, number] | null, duration = 460 }) {
	if (!at || quality.low) return fade(node, { duration: ms(220), easing: cubicOut });
	(node as HTMLElement).style.transformOrigin = `${at[0]}px ${at[1]}px`;
	return {
		duration,
		easing: cubicOut,
		css: (t: number) =>
			`transform: scale(${(0.06 + 0.94 * t).toFixed(4)}); opacity: ${Math.min(1, t * 2.5).toFixed(3)}`
	};
}
