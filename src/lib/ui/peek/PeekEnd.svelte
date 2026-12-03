<!--
	Peek's end of a round, on the round-end screen every game shares
	(`RoundEnd`): who knocked, then everyone's four turned up with their
	total, lowest first, the winners gold with a round won each.
-->
<script lang="ts">
	import PCard from '../table/PCard.svelte';
	import RoundEnd, { type RoundEndAction, type RoundEndVoter } from '../table/RoundEnd.svelte';
	import type { PeekRow } from './lineup';

	let {
		no,
		knocker,
		rows,
		...rest
	}: {
		no: number;
		/** who knocked, as the table calls them */
		knocker: string | null;
		rows: PeekRow[];
		voters: RoundEndVoter[];
		action: RoundEndAction;
		dealAt: number | null;
		from?: [number, number] | null;
		bubbles: Map<string, { id: string; char: string }>;
		onaction: () => void;
		onleave: () => void;
		seated: boolean;
		onemote?: ((emote: string) => void) | null;
	} = $props();

	const byId = $derived(new Map(rows.map((r) => [r.userId, r])));
	const split = $derived(rows.filter((r) => r.won).length > 1);
</script>

<RoundEnd {no} title="ROUND OVER" label="Round over" next="NEXT ROUND" {rows} {...rest}>
	{#snippet top()}
		<p class="who">
			{#if knocker}<b>
					{knocker === 'You' ? 'YOU' : knocker.toUpperCase()} KNOCKED
				</b>{' · '}{/if}{split ? 'a tie: everyone on it wins' : 'lowest total wins the round'}
		</p>
	{/snippet}
	{#snippet side(row, tight)}
		{@const r = byId.get(row.userId)!}
		{#if r.cards}
			<span class="four">
				{#each r.cards as c, i (i)}
					<span class="c"><PCard card={c} w={tight ? 20 : 23} /></span>
				{/each}
			</span>
			<span class="total">{r.total}</span>
		{/if}
	{/snippet}
</RoundEnd>

<style>
	.who {
		flex: none;
		margin: 4px 0 0;
		text-align: center;
		font: 600 14px/1.3 var(--font-body);
		color: rgba(246, 234, 210, 0.78);
	}
	.who b {
		font: 14px var(--font-chunky);
		letter-spacing: 1px;
		color: #ffcf4a;
	}
	.four {
		flex: none;
		display: flex;
	}
	.c + .c {
		margin-left: -9px;
	}
	.total {
		flex: none;
		min-width: 30px;
		text-align: center;
		font: 22px var(--font-chunky);
		color: var(--row-ink);
	}
</style>
