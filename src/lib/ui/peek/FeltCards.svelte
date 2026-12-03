<!--
	Everything of Peek's lying on the felt, in one flat layer above the tilted
	table (as Pile-Up's FlatPiles): the deck and the pile in the middle.
-->
<script lang="ts">
	import type { Card } from '#lib/rules/client.ts';
	import { LIE } from '../table/flights.svelte';
	import PCard from '../table/PCard.svelte';
	import { deckCards, pileCard, type FlatCard } from './geometry';

	let {
		deckCount,
		deckAway = false,
		pile,
		deckLit = false
	}: {
		deckCount: number;
		/** the deck is up in Telly's beam (gathered, shuffled) */
		deckAway?: boolean;
		/** the pile, top card last */
		pile: Card[];
		/** you can draw from the deck */
		deckLit?: boolean;
	} = $props();

	const deck = $derived(deckAway ? [] : deckCards(deckCount));
	const placed = $derived(pile.map((card) => ({ card, ...pileCard(card) })));
	const lie = (c: FlatCard) =>
		`translate(${c.x.toFixed(2)}px, ${c.y.toFixed(2)}px) translate(-50%, -50%) scale(1, ${LIE}) rotate(${c.rot.toFixed(1)}deg)`;
</script>

<div class="flat">
	{#each deck as d, i (i)}
		<div
			class="lying"
			class:glow={deckLit && i === deck.length - 1}
			style:transform={lie(d)}
			data-tag="peek-deck"
		>
			<PCard card={null} w={d.w} />
		</div>
	{/each}
	{#each placed as p (p.card)}
		<div class="lying" style:transform={lie(p)}>
			<PCard card={p.card} w={p.w} />
		</div>
	{/each}
</div>

<style>
	.flat {
		position: absolute;
		inset: 0;
		isolation: isolate;
		pointer-events: none;
	}
	.lying {
		position: absolute;
		left: 0;
		top: 0;
	}
	.glow {
		filter: drop-shadow(0 0 8px rgba(255, 190, 60, 0.9));
	}
</style>
