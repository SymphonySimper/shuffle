<!-- A chip lying flat, facing you: in the bet sheet, in flight, on the home screen. -->
<script lang="ts">
	import ChipFace from './ChipFace.svelte';

	let { d, size = 46 }: { d: number; size?: number } = $props();
</script>

<span class="chip" style:--s="{size}px"><ChipFace {d} /><span class="v">{d}</span></span>

<style>
	.chip {
		position: relative;
		flex: none;
		display: inline-grid;
		width: var(--s);
		height: var(--s);
		border-radius: 50%;
		font: calc(var(--s) * 0.33) var(--font-chunky);
		color: #fff;
		text-shadow: 0 1px 0 rgba(0, 0, 0, 0.5);
		box-shadow: 0 3px 0 rgba(0, 0, 0, 0.45);
		place-items: center;
	}
	.v {
		position: relative;
	}
</style>
