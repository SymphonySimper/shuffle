<!-- Over a broke player's seat: how long Telly's loan offer has left. -->
<script lang="ts">
	import { DEALER_NAME } from '#lib/rules/client.ts';
	import { fadeIn, fadeOut } from '../motion';
	import type { Pt } from './geometry';

	let { at, until }: { at: Pt; until: number } = $props();
</script>

<div
	class="clock"
	aria-label="{DEALER_NAME} is waiting on a loan"
	style:left="{at[0]}px"
	style:top="{at[1] - 48}px"
	style:--ms="{Math.max(0, until - Date.now())}ms"
	in:fadeIn
	out:fadeOut
>
	<i></i>
</div>

<style>
	.clock {
		position: absolute;
		width: 48px;
		height: 6px;
		margin-left: -24px;
		border-radius: 3px;
		overflow: hidden;
		background: rgba(60, 6, 18, 0.85);
		box-shadow: 0 0 0 2px rgba(22, 8, 24, 0.9);
	}
	i {
		position: absolute;
		inset: 0;
		background: #ff5a6e;
		transform-origin: left;
		animation: drain var(--ms) linear forwards;
	}
	@keyframes drain {
		to {
			transform: scaleX(0);
		}
	}
</style>
