<!-- Telly over the table, and the spot on his screen that pokes him. -->
<script lang="ts">
	import { DEALER_NAME } from '#lib/rules/client.ts';
	import { TV_PIVOT, type Dealer } from './dealer.svelte';
	import Tv from './Tv.svelte';

	let { dealer }: { dealer: Dealer } = $props();
</script>

<Tv {dealer} />
<button
	class="poke"
	aria-label="Poke {DEALER_NAME}"
	style:left="{TV_PIVOT[0]}px"
	style:top="{TV_PIVOT[1] - 6}px"
	onclick={() => dealer.poke()}
></button>

<style>
	.poke {
		position: absolute;
		width: 96px;
		height: 86px;
		margin: -43px 0 0 -48px;
		border-radius: 22px;
		pointer-events: auto;
		cursor: pointer;
	}
</style>
