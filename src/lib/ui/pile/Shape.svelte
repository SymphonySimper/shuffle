<!--
	Each colour's shape, so a colour can be told apart without seeing colour:
	red a circle, gold a triangle, green a square, blue a diamond. Filled in the
	current text colour.
-->
<script lang="ts" module>
	import type { Color } from '#lib/rules/client.ts';

	export const SHAPE_PATHS: Record<Color, string> = {
		red: 'M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20z',
		gold: 'M12 2.6L22.4 21H1.6z',
		green: 'M5.5 2.5h13a3 3 0 0 1 3 3v13a3 3 0 0 1-3 3h-13a3 3 0 0 1-3-3v-13a3 3 0 0 1 3-3z',
		blue: 'M12 .8L23.2 12 12 23.2.8 12z'
	};
</script>

<script lang="ts">
	let { color, size = '1em' }: { color: Color; size?: string } = $props();
</script>

<svg viewBox="0 0 24 24" style:width={size} style:height={size} aria-hidden="true">
	<path d={SHAPE_PATHS[color]} fill="currentColor" stroke="currentColor" stroke-linejoin="round" />
</svg>

<style>
	svg {
		display: block;
		flex: none;
	}
</style>
