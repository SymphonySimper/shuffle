<!-- A whole number that rolls to its new value instead of jumping (at once with low effects). -->
<script lang="ts">
	import { cubicOut } from 'svelte/easing';
	import { Tween } from 'svelte/motion';
	import { quality } from '#lib/client/quality.svelte.ts';

	let { value }: { value: number } = $props();

	const shown = Tween.of(() => value, {
		duration: (a, b) => (quality.low ? 0 : Math.min(700, 260 + Math.abs(b - a) * 1.5)),
		easing: cubicOut
	});
</script>

{Math.round(shown.current)}
