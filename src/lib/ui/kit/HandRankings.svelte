<!-- Poker hands, best first, each shown with five example cards; cards that don't count are dimmed. -->
<script lang="ts">
	import PCard from '../table/PCard.svelte';

	const SUITS = 'cdhs';
	const RANKS: Record<string, number> = { T: 10, J: 11, Q: 12, K: 13, A: 14 };
	/** "Ah" -> card number (suit * 13 + rank - 2). Display only. */
	const card = (s: string) => SUITS.indexOf(s[1]!) * 13 + ((RANKS[s[0]!] ?? Number(s[0])) - 2);

	const HANDS: { name: string; tip: string; cards: string[]; counts: number }[] = [
		{
			name: 'Royal flush',
			tip: 'A K Q J 10, all one suit',
			cards: ['Ah', 'Kh', 'Qh', 'Jh', 'Th'],
			counts: 5
		},
		{
			name: 'Straight flush',
			tip: 'Five in a row, one suit',
			cards: ['Th', '9h', '8h', '7h', '6h'],
			counts: 5
		},
		{
			name: 'Four of a kind',
			tip: 'Four of the same rank',
			cards: ['Ah', 'Ac', 'Ad', 'As', 'Kh'],
			counts: 4
		},
		{
			name: 'Full house',
			tip: 'Three of a kind plus a pair',
			cards: ['Ah', 'Ac', 'Ad', 'Ks', 'Kh'],
			counts: 5
		},
		{
			name: 'Flush',
			tip: 'Any five of one suit',
			cards: ['Kc', 'Tc', '8c', '7c', '5c'],
			counts: 5
		},
		{
			name: 'Straight',
			tip: 'Five in a row, any suits',
			cards: ['Th', '9c', '8d', '7s', '6h'],
			counts: 5
		},
		{
			name: 'Three of a kind',
			tip: 'Three of the same rank',
			cards: ['Ah', 'Ad', 'Ac', 'Ks', 'Qh'],
			counts: 3
		},
		{
			name: 'Two pair',
			tip: 'Two different pairs',
			cards: ['Ah', 'Ac', 'Kd', 'Ks', '7h'],
			counts: 4
		},
		{ name: 'Pair', tip: 'Two of the same rank', cards: ['Ah', 'Ac', 'Kd', 'Js', '7h'], counts: 2 },
		{
			name: 'High card',
			tip: 'Nothing else: highest card plays',
			cards: ['Ah', 'Kc', 'Qd', '9s', '7h'],
			counts: 1
		}
	];
</script>

<ol class="hands">
	{#each HANDS as h, i (h.name)}
		<li>
			<div class="title"><b>{i + 1}</b><span>{h.name}</span><small>{h.tip}</small></div>
			<div class="cards">
				{#each h.cards as c, j (c)}
					<div class:off={j >= h.counts}><PCard card={card(c)} w={42} /></div>
				{/each}
			</div>
		</li>
	{/each}
</ol>

<style>
	.hands {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 12px;
	}
	li {
		padding: 10px 12px 12px;
		border-radius: 16px;
		background: rgba(255, 255, 255, 0.05);
		border: 1.5px solid rgba(255, 255, 255, 0.08);
	}
	.title {
		display: flex;
		align-items: baseline;
		gap: 8px;
		margin-bottom: 8px;
	}
	.title b {
		font: 18px/1 var(--font-chunky);
		color: #ffcf4a;
		width: 20px;
	}
	.title span {
		font: 18px/1 var(--font-chunky);
		letter-spacing: 0.3px;
	}
	.title small {
		margin-left: auto;
		font: 800 11px var(--font-body);
		color: rgba(255, 255, 255, 0.6);
		text-align: right;
	}
	.cards {
		display: flex;
		gap: 6px;
		padding-left: 28px;
	}
	.off {
		filter: brightness(0.45) saturate(0.4);
	}
</style>
