<!--
	A Pile-Up card, face up: cream card stock (like the poker cards) round a
	panel in the card's colour, its colour's shape faint behind a big number or
	drawn icon, the corners repeated top left and bottom right. Wild cards are
	plum with the four colours' shapes. Painted once per face and size
	(faceArt.svelte.ts); `w` is the card's width.
-->
<script lang="ts" module>
	import type { Color } from '#lib/rules/client.ts';

	export const SWATCH: Record<Color, string> = {
		red: '#e8364b',
		gold: '#ffb21e',
		green: '#17a35e',
		blue: '#2f6fe0'
	};
</script>

<script lang="ts">
	import { cardOf } from '#lib/rules/client.ts';
	import { cardScale, drawFace, faceOf, type Look } from './faceArt.svelte';

	let { card, w = 64 }: { card: number | Look; w?: number } = $props();

	const look = $derived(typeof card === 'number' ? cardOf(card) : card);
	const scale = cardScale();
	const face = $derived(faceOf(look, w, scale()));
</script>

<div class="card" style:--w="{w}px">
	{#if face.src}
		<img
			src={face.src}
			alt=""
			style:left="{-face.x}px"
			style:top="{-face.y}px"
			style:width="{face.w}px"
			style:height="{face.h}px"
		/>
	{:else}
		<canvas {@attach (el) => drawFace(el, look, w, scale())}></canvas>
	{/if}
</div>

<style>
	.card {
		position: relative;
		width: var(--w);
		height: calc(var(--w) * 1.42);
	}
	/* reaches past the card for its shadow, which mustn't take a tap meant for the card under it */
	canvas,
	img {
		position: absolute;
		pointer-events: none;
	}
	/* the face reaches past the card for its shadow: not held to its box like other images */
	img {
		max-width: none;
	}
</style>
