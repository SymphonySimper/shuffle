<!--
	Everything of Peek's lying on the felt, in one flat layer above the tilted
	table (as Pile-Up's FlatPiles): the deck and the pile in the middle, and the
	four in front of each other player, face down unless you're shown one. A
	card someone is looking at lifts and glows; when your power reaches
	someone's cards, theirs take taps. At the round's end each four shows its
	total once it has turned up.
-->
<script lang="ts" module>
	import type { Card } from '#lib/rules/client.ts';
	import type { Pt } from '../table/geometry';
	import type { FlatCard } from './geometry';

	export interface Four {
		userId: string;
		name: string;
		cards: FlatCard[];
		/** face up on your screen: a look you were given, or the round's end */
		faces: (Card | null)[];
		/** the slot being looked at or swapped right now */
		lit: number | null;
		pickable: boolean;
		/** at the round's end, once turned up: the total, and where it shows */
		total: { value: number; at: Pt; low: boolean } | null;
	}
</script>

<script lang="ts">
	import { LIE } from '../table/flights.svelte';
	import PCard from '../table/PCard.svelte';
	import { flipIn } from '../motion';
	import { deckCards, pileCard } from './geometry';
	import Total from './Total.svelte';

	let {
		deckCount,
		deckAway = false,
		pile,
		fours,
		deckLit = false,
		onpick
	}: {
		deckCount: number;
		/** the deck is up in Telly's beam (gathered, shuffled) */
		deckAway?: boolean;
		/** the pile, top card last */
		pile: Card[];
		fours: Four[];
		/** you can draw from the deck */
		deckLit?: boolean;
		onpick: (userId: string, slot: number) => void;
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
	{#each fours as f (f.userId)}
		{#each f.cards as c, slot (slot)}
			{@const lit = f.lit === slot}
			{@const face = f.faces[slot] ?? null}
			<div class="lying" class:up={lit} style:transform={lie(c)} style:z-index={Math.round(c.y)}>
				{#key face}
					<div class="turn" in:flipIn>
						{#if f.pickable}
							<button
								class="pick"
								aria-label="{f.name}'s card {slot + 1}"
								onclick={() => onpick(f.userId, slot)}
							>
								<PCard card={face} w={c.w} win />
							</button>
						{:else}
							<PCard card={face} w={c.w} win={lit} />
						{/if}
					</div>
				{/key}
			</div>
		{/each}
		{#if f.total}
			<Total at={f.total.at} value={f.total.value} low={f.total.low} />
		{/if}
	{/each}
</div>

<style>
	.flat {
		position: absolute;
		inset: 0;
		/* the cards sort among themselves, under the seats */
		isolation: isolate;
		pointer-events: none;
	}
	.lying {
		position: absolute;
		left: 0;
		top: 0;
		transition: translate 0.25s cubic-bezier(0.3, 1.4, 0.5, 1);
	}
	.up {
		translate: 0 -10px;
	}
	.glow {
		filter: drop-shadow(0 0 8px rgba(255, 190, 60, 0.9));
	}
	.pick {
		display: block;
		padding: 0;
		border: 0;
		background: none;
		pointer-events: auto;
		cursor: pointer;
		/* a bigger finger target than the card */
		margin: -8px;
		padding: 8px;
	}
</style>
