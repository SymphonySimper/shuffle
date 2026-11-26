<!--
	The two piles on the felt: the draw pile under Telly and the discard pile
	in the middle, thrown on any old how. They are drawn outside the tilted 3D
	table, in the flat layer above it: each card is turned, then squashed the
	way the felt is seen, which is exactly how a thrown card lands
	(Thrown.svelte). A card with no colour of its own on top (a wild, a spin)
	wears a badge with the colour named for it. Inside the 3D table each card was its own depth-sorted
	layer, and Telly's beam re-lights the deck every frame it holds it: the
	two held an old phone to 30 fps during play (AGENTS.md, "Smooth on old
	phones").
-->
<script lang="ts">
	import { cardOf, type Color } from '#lib/rules/client.ts';
	import { LIE } from '../table/flights.svelte';
	import { project } from '../table/geometry';
	import PCard from '../table/PCard.svelte';
	import Face, { SWATCH } from './Face.svelte';
	import { DISCARD_AT, DRAW_AT, DRAW_W, messy, PILE_CARD_W } from './geometry';
	import Shape from './Shape.svelte';

	let {
		cards,
		drawCount,
		named = null,
		lit = false
	}: {
		cards: number[];
		drawCount: number;
		/** the colour to match, when the top card has none of its own */
		named?: Color | null;
		/** Telly's beam is taking cards off the deck */
		lit?: boolean;
	} = $props();
	const deckAt = $derived(project(...DRAW_AT));

	/** the draw pile: a few backs, fewer as it runs down */
	const deck = $derived(
		[0, 1, 2, 3].slice(0, Math.min(4, Math.ceil(drawCount / 20) + (drawCount ? 1 : 0))).map((i) => {
			const [x, y, k] = project(DRAW_AT[0] + i * 2, DRAW_AT[1] - i * 3);
			return { i, x, y, w: DRAW_W * k, rot: i * 3 };
		})
	);

	const placed = $derived(
		cards.map((card) => {
			const m = messy(card);
			const [x, y, k] = project(DISCARD_AT[0] + m.du, DISCARD_AT[1] + m.dv);
			return { card, x, y, w: PILE_CARD_W * k, rot: m.rot };
		})
	);
</script>

<div class="flat" aria-hidden="true">
	<div
		class="deckglow"
		class:lit
		style:transform="translate({deckAt[0]}px, {deckAt[1]}px) translate(-50%, -50%) scale(1, {LIE})"
	></div>
	{#each deck as d (d.i)}
		<div
			class="lying"
			data-tag="deck"
			style:transform="translate({d.x}px, {d.y}px) translate(-50%, -50%) scale(1, {LIE}) rotate({d.rot}deg)"
		>
			<PCard card={null} w={d.w} />
		</div>
	{/each}
	{#each placed as p, i (p.card)}
		<div
			class="lying"
			style:transform="translate({p.x}px, {p.y}px) translate(-50%, -50%) scale(1, {LIE}) rotate({p.rot}deg)"
		>
			<Face card={p.card} w={p.w} />
			{#if named && i === placed.length - 1 && cardOf(p.card).color === null}
				<div class="named" style:--w="{p.w}px" style:background={SWATCH[named]}>
					<Shape color={named} size="calc(var(--w) * 0.2)" />
				</div>
			{/if}
		</div>
	{/each}
</div>

<style>
	.flat {
		position: absolute;
		inset: 0;
		pointer-events: none;
	}
	/* the beam's glow round the deck: a fade (opacity only), not a per-frame filter */
	.deckglow {
		position: absolute;
		left: 0;
		top: 0;
		width: 86px;
		height: 96px;
		border-radius: 50%;
		background: radial-gradient(
			closest-side,
			rgba(255, 214, 120, 0.9),
			rgba(255, 160, 30, 0.45) 55%,
			rgba(255, 160, 30, 0)
		);
		opacity: 0;
		transition: opacity 0.25s ease;
	}
	.deckglow.lit {
		opacity: 1;
	}
	.lying {
		position: absolute;
		left: 0;
		top: 0;
	}
	.named {
		position: absolute;
		right: calc(var(--w) * -0.15);
		top: calc(var(--w) * -0.15);
		width: calc(var(--w) * 0.42);
		height: calc(var(--w) * 0.42);
		box-sizing: border-box;
		display: grid;
		place-items: center;
		border: calc(var(--w) * 0.04) solid #fff;
		border-radius: 50%;
		color: #fff;
		box-shadow: 0 2px 3px rgba(0, 0, 0, 0.4);
	}
</style>
