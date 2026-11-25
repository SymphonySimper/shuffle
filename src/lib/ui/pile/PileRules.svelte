<!-- Pile-Up's rules: how a round goes, then every card and what it does, for this table's settings. -->
<script lang="ts">
	import { cardGuide, HAND_SIZE, IDLE_END_MS, type PileSettings } from '#lib/rules/client.ts';
	import Sheet from '../kit/Sheet.svelte';
	import PCard from '../table/PCard.svelte';
	import Face from './Face.svelte';

	let { settings, onclose }: { settings: PileSettings; onclose: () => void } = $props();
	const guide = $derived(cardGuide(settings));
</script>

<Sheet title="Pile-Up" {onclose}>
	<p class="lead">
		Everyone gets {HAND_SIZE}. Match the colour or the number on the pile. Empty your hand first, or
		be the last one in, to win the round.
	</p>
	{#each guide as part (part.title)}
		<h3>{part.title}</h3>
		{#each part.rows as row (row.name)}
			<div class="row">
				<div class="cards">
					{#if row.cards.length}
						{#each row.cards as c, i (i)}
							<span class="c" style:rotate="{(i - (row.cards.length - 1) / 2) * 7}deg">
								<Face card={c} w={38} />
							</span>
						{/each}
					{:else}
						<span class="c"><PCard card={null} w={36} /></span>
						<span class="c" style:rotate="8deg"><PCard card={null} w={36} /></span>
						<span class="limit">{settings.outAt}</span>
					{/if}
				</div>
				<div class="text"><b>{row.name}</b><span>{row.line}</span></div>
			</div>
		{/each}
	{/each}
	<h3>VOTES</h3>
	<p class="lead">
		Anyone seated can vote to skip a player who has waited 60 seconds, kick someone, end the game or
		lock the door. The game ends by itself after {IDLE_END_MS / 3_600_000} hours with no play.
	</p>
</Sheet>

<style>
	.lead {
		margin: 0 0 10px;
		font: 600 14px/1.4 var(--font-body);
		color: rgba(246, 234, 210, 0.8);
	}
	h3 {
		margin: 12px 0 2px;
		font: 13px var(--font-chunky);
		letter-spacing: 1.4px;
		color: rgba(255, 207, 74, 0.75);
	}
	.row {
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 7px 0;
	}
	.row + .row {
		border-top: 1px solid rgba(255, 255, 255, 0.05);
	}
	.cards {
		position: relative;
		flex: none;
		width: 96px;
		height: 58px;
		display: flex;
		align-items: center;
		justify-content: center;
	}
	.c {
		margin: 0 -9px;
	}
	.limit {
		position: absolute;
		right: 4px;
		bottom: -2px;
		min-width: 28px;
		height: 28px;
		border-radius: 14px;
		display: grid;
		place-items: center;
		font: 15px/1 var(--font-chunky);
		color: #fff;
		background: linear-gradient(#ff5a6a, #d0213a);
		box-shadow: 0 0 0 2.5px rgba(20, 6, 26, 0.95);
	}
	.text b {
		display: block;
		font: 16px var(--font-chunky);
		letter-spacing: 0.3px;
		color: #fff;
	}
	.text span {
		display: block;
		font: 600 12.5px/1.3 var(--font-body);
		color: rgba(246, 234, 210, 0.72);
	}
</style>
