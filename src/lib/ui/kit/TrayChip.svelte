<!-- A flat chip seen from above, the same look as your tray. -->
<script lang="ts">
	import { CHIP_COLOR } from '../table/chips';
	let {
		d,
		size = 46,
		count = null
	}: { d: number; size?: number; count?: number | null } = $props();
</script>

<span class="chip" style:--c={CHIP_COLOR[d]} style:--s="{size}px">
	<span class="v">{d}</span>
	{#if count !== null}<em>{count}</em>{/if}
</span>

<style>
	.chip {
		width: var(--s);
		height: var(--s);
		border-radius: 50%;
		position: relative;
		display: inline-grid;
		place-items: center;
		flex: none;
		font: calc(var(--s) * 0.33) var(--font-chunky);
		color: #fff;
		text-shadow: 0 1px 0 rgba(0, 0, 0, 0.5);
		background: var(--c);
		box-shadow: 0 3px 0 rgba(0, 0, 0, 0.45);
	}
	.chip::before {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: 50%;
		background: repeating-conic-gradient(
			from 8deg,
			rgba(255, 255, 255, 0.92) 0 18deg,
			transparent 18deg 60deg
		);
		mask: radial-gradient(circle, transparent 60%, #000 62% 88%, transparent 90%);
	}
	.chip::after {
		content: '';
		position: absolute;
		inset: calc(var(--s) * 0.24);
		border-radius: 50%;
		border: 1.5px solid rgba(255, 255, 255, 0.55);
	}
	.v {
		position: relative;
		z-index: 1;
	}
	em {
		position: absolute;
		right: -6px;
		bottom: -6px;
		z-index: 2;
		min-width: 18px;
		font: 12px/17px var(--font-chunky);
		font-style: normal;
		text-align: center;
		background: #fff6e6;
		color: #1a0f14;
		border-radius: 9px;
		padding: 0 4px;
		box-shadow: 0 2px 0 #c6b48f;
		text-shadow: none;
	}
</style>
