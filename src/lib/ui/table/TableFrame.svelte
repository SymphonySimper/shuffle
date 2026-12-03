<!--
	The frame a game's table sits in: the stage scaled to fit the room the
	page leaves it (`Stage`), whatever covers the table from outside the stage
	(`over`: the way back to the round's end), and your bar under it.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { STAGE_W } from './geometry';
	import type { Stage } from './stage.svelte';

	let {
		stage,
		children,
		before,
		over,
		dock,
		...data
	}: {
		stage: Stage;
		/** the stage: the felt and everything over it, in stage px */
		children: Snippet;
		/** under everything (Lights) */
		before?: Snippet;
		over?: Snippet;
		dock?: Snippet;
		/** data-* attributes the e2e tests read */
		[attr: `data-${string}`]: string | number | undefined;
	} = $props();
</script>

<div class="wrap" style:view-transition-name="felt" {...data}>
	{@render before?.()}
	<div class="box" bind:clientWidth={stage.boxW} bind:clientHeight={stage.boxH}>
		<div
			class="stage"
			bind:this={stage.el}
			style:width="{STAGE_W}px"
			style:height="{stage.height}px"
			style:transform="translate({stage.offX}px, {stage.offY}px) scale({stage.scale})"
		>
			{@render children()}
		</div>
		{@render over?.()}
	</div>
	{@render dock?.()}
</div>

<style>
	.wrap {
		position: relative;
		isolation: isolate;
		flex: 1;
		min-height: 0;
		display: flex;
		flex-direction: column;
	}
	.box {
		position: relative;
		flex: 1;
		min-width: 0;
		min-height: 0;
		/* seat hit areas reach past the edge; clip so nothing can scroll the lounge sideways */
		overflow-x: clip;
	}
	.stage {
		position: absolute;
		left: 0;
		top: 0;
		transform-origin: 0 0;
	}
</style>
