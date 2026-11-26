<!-- Every line icon in the app: 24 x 24, stroked in the current text colour. -->
<script lang="ts" module>
	export const ICON_PATHS = {
		back: ['M15 5l-7 7 7 7'],
		up: ['M12 19V5', 'M6 11l6-6 6 6'],
		/** "view all", forward */
		chevron: ['M9 6l6 6-6 6'],
		arrow: ['M5 12h14', 'M13 6l6 6-6 6'],
		menu: ['M5 7h14', 'M5 12h14', 'M5 17h14'],
		close: ['M6 6l12 12', 'M18 6L6 18'],
		check: ['M5 12l5 5 9-10'],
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
		share: ['M4 12v7h16v-7', 'M12 3v12', 'M7 8l5-5 5 5'],
		vote: ['M9 11l3 3 8-8', 'M20 12v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9'],
		/** a stack of chips: the loan */
		coins: [
			'M12 3c3.9 0 7 1.3 7 3s-3.1 3-7 3-7-1.3-7-3 3.1-3 7-3z',
			'M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6',
			'M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6'
		],
		pause: ['M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z', 'M10 9v6', 'M14 9v6'],
		watch: [
			'M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12z',
			'M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6z'
		],
		shield: ['M12 3l7 3v6c0 4.5-3 7.7-7 9-4-1.3-7-4.5-7-9V6z', 'M9 12l2 2 4-4'],
		book: ['M4 5a2 2 0 0 1 2-2h12v16H6a2 2 0 0 0-2 2z', 'M8 7h6', 'M8 11h6'],
		keyboard: [
			'M5 6h14a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3z',
			'M6 10h.01M10 10h.01M14 10h.01M18 10h.01',
			'M8 15h8'
		],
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
		/** Pile-Up's action cards: skip all loops back to you; dump is a stack of cards spilling out */
		skipCard: ['M12 3.5a8.5 8.5 0 1 0 0 17a8.5 8.5 0 1 0 0-17z', 'M6 18L18 6'],
		reverse: ['M4 9.5h13.5', 'M14 5.5l4 4-4 4', 'M20 15.5H6.5', 'M10 11.5l-4 4 4 4'],
		skipAll: [
			'M12 7.5a4.5 4.5 0 1 0 0 9a4.5 4.5 0 1 0 0-9z',
			'M8.9 15.1l6.2-6.2',
			'M18.17 4.65A9.6 9.6 0 1 1 4.14 6.49',
			'M3.84 9.88L4.14 6.49L1.06 7.93'
		],
		dump: [
			'M6.4 14.3H4.3a1.5 1.5 0 0 1 -1.5 -1.5V3.3a1.5 1.5 0 0 1 1.5 -1.5H11.3a1.5 1.5 0 0 1 1.5 1.5V5.4',
			'M10.0 17.9H7.9a1.5 1.5 0 0 1 -1.5 -1.5V6.9a1.5 1.5 0 0 1 1.5 -1.5H14.899999999999999a1.5 1.5 0 0 1 1.5 1.5V9.0',
			'M11.5 9h7.0a1.5 1.5 0 0 1 1.5 1.5v9.5a1.5 1.5 0 0 1 -1.5 1.5h-7.0a1.5 1.5 0 0 1 -1.5 -1.5v-9.5a1.5 1.5 0 0 1 1.5 -1.5z'
		],
		swap: ['M4 8h15', 'M15 4l4 4-4 4', 'M20 16H5', 'M9 12l-4 4 4 4'],
		pass: ['M20 12a8 8 0 1 1-3-6.2', 'M18 2.5v4h-4'],
		/** a draw card: two cards, one behind */
		drawCard: [
			'M3 7h10a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1z',
			'M7 3h12a2 2 0 0 1 2 2v12'
		],
		smile: [
			'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z',
			'M8.5 14.5c1.8 2 5.2 2 7 0',
			'M9 10h.01',
			'M15 10h.01'
		]
	} satisfies Record<string, string[]>;
	export type IconName = keyof typeof ICON_PATHS;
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
	{#each ICON_PATHS[name] as d (d)}<path {d} />{/each}
</svg>

<style>
	svg {
		flex: none;
	}
</style>
