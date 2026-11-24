<!--
	The app's line icons: round-capped strokes in the current colour, the same
	style as the menu tiles. Use these, not emoji, for anything decorative
	(emoji are for what players send each other).
-->
<script lang="ts" module>
	const PATHS = {
		back: ['M15 5l-7 7 7 7'],
		lock: [
			'M6 11h12a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1z',
			'M8 11V7a4 4 0 0 1 8 0v4'
		],
		unlock: [
			'M6 11h12a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1z',
			'M8 11V7a4 4 0 0 1 7.5-2'
		],
		/** Out the door: someone being voted off. */
		kick: ['M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4', 'M9 17l-5-5 5-5', 'M4 12h11'],
		/** Skip forward: someone's turn being skipped. */
		skip: ['M5 5l9 7-9 7z', 'M19 5v14'],
		/** The chequered flag: ending the game. */
		flag: ['M5 21V4', 'M5 4h12l-2.5 4.5L17 13H5']
	} satisfies Record<string, string[]>;
	export type IconName = keyof typeof PATHS;
</script>

<script lang="ts">
	let {
		name,
		size = 20,
		stroke = 2.4
	}: { name: IconName; size?: number; stroke?: number } = $props();
</script>

<svg
	viewBox="0 0 24 24"
	width={size}
	height={size}
	fill="none"
	stroke="currentColor"
	stroke-width={stroke}
	stroke-linecap="round"
	stroke-linejoin="round"
	aria-hidden="true"
>
	{#each PATHS[name] as d (d)}<path {d} />{/each}
</svg>
