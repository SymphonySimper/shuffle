<script lang="ts">
	import { parseCard } from '#lib/rules/client.ts';
	import PCard from '../table/PCard.svelte';

	const HANDS: { name: string; tip: string; cards: string[]; counts: number }[] = [
		{
			name: 'Royal flush',
			tip: 'A-K-Q-J-10, one suit',
			cards: ['Ah', 'Kh', 'Qh', 'Jh', 'Th'],
			counts: 5
		},
		{
			name: 'Straight flush',
			tip: 'In a row, one suit',
			cards: ['Th', '9h', '8h', '7h', '6h'],
			counts: 5
		},
		{
			name: 'Four of a kind',
			tip: 'Four the same',
			cards: ['Ah', 'Ac', 'Ad', 'As', 'Kh'],
			counts: 4
		},
		{ name: 'Full house', tip: 'Three + a pair', cards: ['Ah', 'Ac', 'Ad', 'Ks', 'Kh'], counts: 5 },
		{ name: 'Flush', tip: 'Any five, one suit', cards: ['Kc', 'Tc', '8c', '7c', '5c'], counts: 5 },
		{ name: 'Straight', tip: 'Five in a row', cards: ['Th', '9c', '8d', '7s', '6h'], counts: 5 },
		{
			name: 'Three of a kind',
			tip: 'Three the same',
			cards: ['Ah', 'Ad', 'Ac', 'Ks', 'Qh'],
			counts: 3
		},
		{ name: 'Two pair', tip: 'Two pairs', cards: ['Ah', 'Ac', 'Kd', 'Ks', '7h'], counts: 4 },
		{ name: 'Pair', tip: 'Two the same', cards: ['Ah', 'Ac', 'Kd', 'Js', '7h'], counts: 2 },
		{
			name: 'High card',
			tip: 'Highest card plays',
			cards: ['Ah', 'Kc', 'Qd', '9s', '7h'],
			counts: 1
		}
	];
</script>

<ol class="hands">
	{#each HANDS as h, i (h.name)}
		<li>
			<b class="n">{i + 1}</b>
			<span class="title"><span>{h.name}</span><small>{h.tip}</small></span>
			<span class="cards">
				{#each h.cards as c, j (c)}
					<span class:off={j >= h.counts}><PCard card={parseCard(c)} w={27} /></span>
				{/each}
			</span>
		</li>
	{/each}
</ol>

<style>
	.hands {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 4px;
	}
	li {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 6px 10px 6px 8px;
		border-radius: 14px;
		background: rgba(255, 255, 255, 0.05);
	}
	li:nth-child(odd) {
		background: rgba(255, 255, 255, 0.025);
	}
	.n {
		width: 16px;
		text-align: center;
		font: 15px var(--font-chunky);
		color: #ffcf4a;
		flex: none;
	}
	.title {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
	}
	.title span {
		font: 15px/1.1 var(--font-chunky);
		letter-spacing: 0.2px;
		color: #fff;
		white-space: nowrap;
	}
	.title small {
		font: 700 10.5px/1.3 var(--font-body);
		color: rgba(255, 255, 255, 0.55);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.cards {
		display: flex;
		gap: 3px;
		flex: none;
	}
	.off {
		filter: brightness(0.45) saturate(0.4);
	}
</style>
