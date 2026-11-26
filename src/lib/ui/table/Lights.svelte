<!--
	The lights going down round the table: for someone all in, and for Telly's
	loan offer (half way, for those watching someone else get it). The lounge's
	card-back pattern dims with them (layout.css, `data-lights`).
-->
<script lang="ts">
	import { quality } from '#lib/client/quality.svelte.ts';

	let { down = false, half = false }: { down?: boolean; half?: boolean } = $props();
</script>

<div
	class="lights"
	class:down
	class:half
	class:calm={quality.low}
	data-lights={down ? 'down' : 'up'}
	data-calm={quality.low || undefined}
></div>

<style>
	.lights {
		position: fixed;
		inset: 0;
		opacity: 0;
		pointer-events: none;
		background: radial-gradient(
			ellipse 66% 50% at 50% 47%,
			rgba(10, 0, 16, 0) 0%,
			rgba(10, 0, 16, 0.3) 58%,
			rgba(6, 0, 10, 0.85) 100%
		);
		transition: opacity 0.8s ease;
	}
	.down {
		opacity: 1;
		transition: opacity 1.4s ease 0.6s;
	}
	.down.half {
		opacity: 0.6;
	}
	.calm {
		transition: none;
	}
</style>
