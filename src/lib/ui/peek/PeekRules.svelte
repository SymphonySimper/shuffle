<!-- Peek's rules: how a round goes, what the cards do and count, loans and votes, for this table. -->
<script lang="ts">
	import { IDLE_END_MS, peekGuide, peekRules, type PeekSettings } from '#lib/rules/client.ts';
	import Sheet from '../kit/Sheet.svelte';
	import PCard from '../table/PCard.svelte';

	let { settings, onclose }: { settings: PeekSettings; onclose: () => void } = $props();
	const rules = $derived(peekRules(settings));
	const guide = peekGuide();
</script>

<Sheet title="Peek" {onclose}>
	{#each rules.slice(0, 1) as part (part.title)}
		<h3>{part.title}</h3>
		<ul>
			{#each part.lines as line (line)}<li>{line}</li>{/each}
		</ul>
	{/each}
	{#each guide as part (part.title)}
		<h3>{part.title}</h3>
		{#each part.rows as row (row.name)}
			<div class="row">
				<span class="cards">
					{#each row.cards as c, i (c)}
						<span style:rotate="{(i - (row.cards.length - 1) / 2) * 8}deg">
							<PCard card={c} w={34} />
						</span>
					{/each}
				</span>
				<span class="text"><b>{row.name}</b>{row.line}</span>
			</div>
		{/each}
	{/each}
	{#each rules.slice(1) as part (part.title)}
		<h3>{part.title}</h3>
		<ul>
			{#each part.lines as line (line)}<li>{line}</li>{/each}
		</ul>
	{/each}
	<h3>VOTES</h3>
	<ul>
		<li>
			Anyone seated can vote to skip a player who has waited 60 seconds, kick someone, end the game
			or lock the door. The game ends by itself after {IDLE_END_MS / 3_600_000} hours with no play.
		</li>
	</ul>
</Sheet>

<style>
	h3 {
		margin: 14px 0 4px;
		font: 13px var(--font-chunky);
		letter-spacing: 1.4px;
		color: rgba(255, 207, 74, 0.75);
	}
	ul {
		margin: 0;
		padding-left: 18px;
		font: 600 14px/1.45 var(--font-body);
		color: rgba(246, 234, 210, 0.8);
	}
	.row {
		display: flex;
		align-items: center;
		gap: 14px;
		padding: 6px 0;
	}
	.cards {
		flex: none;
		width: 84px;
		display: flex;
		justify-content: center;
	}
	.cards > span + span {
		margin-left: -14px;
	}
	.text {
		font: 600 13px/1.3 var(--font-body);
		color: rgba(246, 234, 210, 0.72);
	}
	.text b {
		display: block;
		font: 16px var(--font-chunky);
		color: #fff;
	}
</style>
