<!--
	The deck on the felt, by the dealer. Low effects shuffles it here with a
	quick riffle; otherwise ShuffleDeck lifts it into the air and it is gone
	from the felt meanwhile.
-->
<script lang="ts">
	import { quality } from '#lib/client/quality.svelte.ts';
	import { DECK } from './geometry';
	import Lie from './Lie.svelte';
	import PCard from './PCard.svelte';

	let { shuffling }: { shuffling: boolean } = $props();
</script>

{#if shuffling && quality.low}
	<Lie u={DECK[0]} v={DECK[1]}>
		{#each [0, 1, 2] as i (i)}
			{#each ['l', 'r'] as side (side)}
				<div class="riffle {side}" style:--i={i}>
					<PCard card={null} w={40} />
				</div>
			{/each}
		{/each}
	</Lie>
{:else if !shuffling}
	{#each [0, 1, 2] as i (i)}
		<Lie u={DECK[0] + i * 2} v={DECK[1] - i * 3} depth={DECK[1]}>
			<PCard card={null} w={40} u={0} v={0} rot={i * 3} tag="deck" />
		</Lie>
	{/each}
{/if}

<style>
	.riffle {
		position: absolute;
		left: 0;
		top: 0;
		width: 40px;
		margin: -28px 0 0 -20px;
		animation: riffle-l 0.475s ease-in-out 2;
		animation-delay: calc(var(--i) * 30ms);
	}
	.riffle.r {
		animation-name: riffle-r;
	}
	@keyframes riffle-l {
		0% {
			transform: translate(0, calc(var(--i) * -3px));
		}
		35%,
		55% {
			transform: translate(-26px, calc(var(--i) * -2px + 4px)) rotate(-12deg);
		}
		100% {
			transform: translate(0, calc(var(--i) * -3px));
		}
	}
	@keyframes riffle-r {
		0% {
			transform: translate(0, calc(var(--i) * -3px - 1px));
		}
		35%,
		55% {
			transform: translate(26px, calc(var(--i) * -2px + 4px)) rotate(12deg);
		}
		100% {
			transform: translate(0, calc(var(--i) * -3px - 1px));
		}
	}
</style>
