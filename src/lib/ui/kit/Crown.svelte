<!--
	The winner's crown: brass like the dealer TV's bezel, a ruby in the middle
	and gems on the band. Just the drawing; whoever places it floats it.
-->
<script lang="ts">
	let { size = 48 }: { size?: number } = $props();
	const id = $props.id();
</script>

<svg viewBox="0 0 64 50" width={size} height={size * (50 / 64)} aria-hidden="true">
	<defs>
		<linearGradient id="{id}-brass" x1="0" y1="0" x2="0" y2="1">
			<stop offset="0" stop-color="#fff1b8" />
			<stop offset=".45" stop-color="#ffcf4a" />
			<stop offset="1" stop-color="#d98a12" />
		</linearGradient>
		<linearGradient id="{id}-band" x1="0" y1="0" x2="0" y2="1">
			<stop offset="0" stop-color="#f0b43a" />
			<stop offset="1" stop-color="#a8650a" />
		</linearGradient>
		<radialGradient id="{id}-ruby" cx=".4" cy=".35" r=".7">
			<stop offset="0" stop-color="#ff9aa8" />
			<stop offset=".45" stop-color="#ff3d5a" />
			<stop offset="1" stop-color="#9c0f26" />
		</radialGradient>
	</defs>
	<!-- the points -->
	<path
		d="M9 38 L5 14 L20 26 L32 7 L44 26 L59 14 L55 38 Z"
		fill="url(#{id}-brass)"
		stroke="#8f5d0e"
		stroke-width="2.6"
		stroke-linejoin="round"
	/>
	<!-- a shine down the left face -->
	<path d="M10 33 L8 20 L17 27 Z" fill="#fff" opacity=".45" />
	<!-- balls on the tips -->
	<g fill="#fff1b8" stroke="#8f5d0e" stroke-width="2.2">
		<circle cx="5" cy="13" r="3.6" />
		<circle cx="32" cy="6.5" r="4" />
		<circle cx="59" cy="13" r="3.6" />
	</g>
	<!-- the ruby -->
	<ellipse
		cx="32"
		cy="27"
		rx="4.2"
		ry="5.2"
		fill="url(#{id}-ruby)"
		stroke="#6e0a1a"
		stroke-width="1.6"
	/>
	<circle cx="30.6" cy="25" r="1.2" fill="#fff" opacity=".8" />
	<!-- the band and its gems -->
	<rect
		x="7"
		y="35"
		width="50"
		height="10"
		rx="3.5"
		fill="url(#{id}-band)"
		stroke="#8f5d0e"
		stroke-width="2.4"
	/>
	<rect x="10" y="37" width="44" height="2" rx="1" fill="#fff" opacity=".35" />
	<g stroke="#0b5a34" stroke-width="1.2">
		<circle cx="19" cy="40" r="2.6" fill="#3fd68a" />
		<circle cx="45" cy="40" r="2.6" fill="#3fd68a" />
	</g>
	<path
		d="M32 36.2 L35.6 40 L32 43.8 L28.4 40 Z"
		fill="#ff3d5a"
		stroke="#6e0a1a"
		stroke-width="1.2"
	/>
</svg>
