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
		kick: ['M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4', 'M9 17l-5-5 5-5', 'M4 12h11'],
		skip: ['M5 5l9 7-9 7z', 'M19 5v14'],
		flag: ['M5 21V4', 'M5 4h12l-2.5 4.5L17 13H5'],
		leave: ['M9 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h3', 'M15 17l5-5-5-5', 'M20 12H9'],
		/** interest climbing */
		rising: ['M4 17l6-6 4 4 6-7', 'M15 8h5v5'],
		/** chips going back */
		payback: [
			'M12 4c3.9 0 7 1.3 7 3s-3.1 3-7 3-7-1.3-7-3 3.1-3 7-3z',
			'M5 7v5c0 1.7 3.1 3 7 3s7-1.3 7-3V7',
			'M9 20l-3-2 3-2',
			'M6 18h9'
		],
		pencil: ['M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z', 'M13.5 6.5l4 4'],
		/** the showdown's results */
		trophy: [
			'M7 4h10v5a5 5 0 0 1-10 0z',
			'M17 5h3v2a3 3 0 0 1-3 3',
			'M7 5H4v2a3 3 0 0 0 3 3',
			'M12 14v4',
			'M8 20h8'
		],
		smile: [
			'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z',
			'M8.5 14.5c1.8 2 5.2 2 7 0',
			'M9 10h.01',
			'M15 10h.01'
		]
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
