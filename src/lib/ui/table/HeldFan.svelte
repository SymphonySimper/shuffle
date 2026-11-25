<!-- Another player's two cards, face down in their hand by their seat. -->
<script lang="ts">
	import { HELD_W, heldFan, type Pt } from './geometry';
	import PCard from './PCard.svelte';

	let { at, side, acting = false }: { at: Pt; side: -1 | 1; acting?: boolean } = $props();
</script>

<div class="held" class:acting style:left="{at[0]}px" style:top="{at[1]}px">
	{#each heldFan(side) as c, i (i)}
		<div
			class="card"
			style:width="{HELD_W}px"
			style:height="{HELD_W * 1.4}px"
			style:margin="{-HELD_W * 1.4}px 0 0 {-HELD_W / 2}px"
			style:transform="translate({c.x}px, {c.y}px) rotate({c.rot}deg)"
		>
			<PCard card={null} w={HELD_W} />
		</div>
	{/each}
</div>

<style>
	.held {
		position: absolute;
		width: 0;
		height: 0;
		transition: transform 0.25s cubic-bezier(0.3, 1.4, 0.5, 1);
	}
	.acting {
		transform: translateY(-12px);
	}
	.card {
		position: absolute;
		left: 0;
		top: 0;
		transform-origin: 50% 100%;
		filter: drop-shadow(0 3px 3px rgba(0, 0, 0, 0.45));
	}
</style>
