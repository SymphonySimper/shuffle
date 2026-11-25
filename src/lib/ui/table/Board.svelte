<!-- The five board cards on the felt, with empty slots for those still to come. -->
<script lang="ts">
	import type { Card } from '#lib/rules/client.ts';
	import { BOARD_IN, FLIP_GAP } from './dealing.svelte';
	import { BOARD, BOARD_W, DECK } from './geometry';
	import PCard from './PCard.svelte';

	let {
		cards,
		out,
		lit
	}: {
		cards: Card[];
		/** how many have been dealt out on screen so far */
		out: number;
		/** at a showdown: in the winning hand or not */
		lit: (c: Card) => 'win' | 'lose' | null;
	} = $props();
</script>

{#each BOARD as [u, v], i (i)}
	{#if cards[i] !== undefined && i < out}
		{@const c = cards[i]!}
		<PCard
			card={c}
			w={BOARD_W}
			{u}
			{v}
			enter={BOARD_IN + (i < 3 ? i * FLIP_GAP : 0)}
			from={[DECK[0] - u, DECK[1] - v]}
			win={lit(c) === 'win'}
			lose={lit(c) === 'lose'}
			tag="board{i}"
		/>
	{:else}
		<div class="slot" style:left="{u}px" style:top="{v}px"></div>
	{/if}
{/each}

<style>
	.slot {
		position: absolute;
		width: 50px;
		height: 70px;
		border-radius: 7px;
		transform: translate(-50%, -50%);
		border: 2px dashed rgba(255, 230, 160, 0.28);
		background: rgba(0, 0, 0, 0.14);
	}
</style>
