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
