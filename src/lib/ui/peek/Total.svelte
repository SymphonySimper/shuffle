<!-- A four's total at the round's end, by the cards: gold for the lowest. -->
<script lang="ts">
	import type { Pt } from '../table/geometry';
	import { fadeOut, popIn } from '../motion';

	let { at, value, low = false }: { at: Pt; value: number; low?: boolean } = $props();
</script>

<span
	class="total"
	class:low
	style:left="{at[0]}px"
	style:top="{at[1]}px"
	in:popIn
	out:fadeOut|global={{ duration: 120 }}
>
	{value}
</span>

<style>
	.total {
		position: absolute;
		z-index: 900;
		translate: -50% -50%;
		min-width: 30px;
		padding: 2px 8px;
		border-radius: 12px;
		text-align: center;
		background: rgba(24, 8, 30, 0.9);
		border: 1.5px solid rgba(255, 233, 176, 0.4);
		color: #fff3d6;
		font: 16px/1.2 var(--font-chunky);
		letter-spacing: 0.5px;
	}
	.low {
		background: linear-gradient(#ffe066, #ffb21e);
		border-color: #fff1b8;
		color: #3a1d00;
		box-shadow: 0 0 14px rgba(255, 200, 70, 0.7);
	}
</style>
