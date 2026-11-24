<!--
	The dealer's avatar: a close-up of the TV's screen (walnut rim, brass bezel,
	glass) showing one of its dot-matrix faces. No white outline, unlike the
	players' tiles: he is not a player.
-->
<script lang="ts">
	import { FACE_H, FACE_W, litDots, type Face } from './faces';

	let { face = 'idle', size = 34 }: { face?: Face; size?: number } = $props();

	// Unique gradient ids, so several avatars on one page never share them.
	const id = $props.id();
	const P = 3.4;
	const at = (x: number, y: number) => [32 - 7 * P + x * P, 33 - 4 * P + y * P] as const;
	const all = Array.from({ length: FACE_W * FACE_H }, (_, i) =>
		at(i % FACE_W, Math.floor(i / FACE_W))
	);
	const lit = $derived(litDots(face).map(([x, y]) => at(x, y)));
</script>

<svg
	class="dealer-avatar"
	viewBox="0 0 64 64"
	width={size}
	height={size}
	role="img"
	aria-label="The dealer"
>
	<defs>
		<linearGradient id="{id}-wood" x1="0" y1="0" x2="0" y2="1">
			<stop offset="0" stop-color="#8a5130" />
			<stop offset=".5" stop-color="#5e3119" />
			<stop offset="1" stop-color="#3a1c0c" />
		</linearGradient>
		<linearGradient id="{id}-brass" x1="0" y1="0" x2="0" y2="1">
			<stop offset="0" stop-color="#ffe9a0" />
			<stop offset=".5" stop-color="#d9a234" />
			<stop offset="1" stop-color="#8f5d0e" />
		</linearGradient>
		<linearGradient id="{id}-glass" x1="0" y1="0" x2="0" y2="1">
			<stop offset="0" stop-color="#1a1424" />
			<stop offset="1" stop-color="#07050b" />
		</linearGradient>
		<radialGradient id="{id}-dot">
			<stop offset=".35" stop-color="#ffbf3c" stop-opacity=".55" />
			<stop offset="1" stop-color="#ffbf3c" stop-opacity="0" />
		</radialGradient>
	</defs>
	<rect width="64" height="64" rx="14" fill="url(#{id}-wood)" />
	<rect
		x="4"
		y="4"
		width="56"
		height="56"
		rx="10"
		fill="url(#{id}-glass)"
		stroke="url(#{id}-brass)"
		stroke-width="2.6"
	/>
	<g fill="#ffbf3c" opacity=".09">
		{#each all as [x, y], i (i)}<circle cx={x} cy={y} r={P * 0.38} />{/each}
	</g>
	<g fill="url(#{id}-dot)">
		{#each lit as [x, y], i (i)}<circle cx={x} cy={y} r={P * 1.05} />{/each}
	</g>
	<g fill="#ffbf3c">
		{#each lit as [x, y], i (i)}<circle cx={x} cy={y} r={P * 0.45} />{/each}
	</g>
	<path d="M9 8 H40 Q26 20 8 24 V12 Q8 8 12 8 Z" fill="#fff" opacity=".06" />
</svg>

<style>
	.dealer-avatar {
		flex: none;
		display: block;
		filter: drop-shadow(0 2px 0 rgba(0, 0, 0, 0.4));
	}
</style>
