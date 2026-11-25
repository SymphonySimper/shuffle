<!--
	The reactions players send, popped up above the button that opened it.
	Put it next to that button inside a positioned box.
-->
<script lang="ts">
	import { popIn, popOut } from '../motion';
	import { EMOJI } from './emotes';

	let { onpick }: { onpick: (emote: string) => void } = $props();
</script>

<div class="picker" in:popIn={{ start: 0.6 }} out:popOut>
	{#each Object.entries(EMOJI) as [k, v] (k)}
		<button onclick={() => onpick(k)}>{v}</button>
	{/each}
</div>

<style>
	.picker {
		position: absolute;
		z-index: 5;
		right: 0;
		bottom: calc(100% + 10px);
		transform-origin: 100% 100%;
		display: grid;
		grid-template-columns: repeat(4, 44px);
		gap: 4px;
		padding: 8px;
		border-radius: 16px;
		background: rgba(24, 8, 30, 0.96);
	}
	button {
		font-size: 26px;
	}
</style>
