<script lang="ts">
	import { onMount } from 'svelte';
	import { TV_PIVOT, type Dealer } from './dealer.svelte';
	import { FACE_H, FACE_W, litDots } from './faces';

	let { dealer }: { dealer: Dealer } = $props();

	const PX = 200;
	const PY = 162;
	const SCR: [number, number] = [200, 160];
	const P = 3.7;
	const dot = (x: number, y: number) => [SCR[0] - 7 * P + x * P, SCR[1] - 4 * P + y * P] as const;
	const all = Array.from({ length: FACE_W * FACE_H }, (_, i) =>
		dot(i % FACE_W, Math.floor(i / FACE_W))
	);
	const lit = $derived(
		litDots(dealer.screen ?? dealer.count ?? dealer.face).map(([x, y]) => dot(x, y))
	);

	let body = $state<SVGGElement>();
	let antL = $state<SVGGElement>();
	let antR = $state<SVGGElement>();
	let tip = $state<SVGCircleElement>();
	let glow = $state<SVGRectElement>();
	let shadow = $state<SVGEllipseElement>();
	let red = $state<SVGGElement>();
	const tips: SVGCircleElement[] = $state([]);

	onMount(() =>
		dealer.onFrame(() => {
			const p = dealer.pose;
			const bob = (dealer.calm ? 0 : p.bob) + p.hop;
			const sway = dealer.calm ? 0 : p.sway;
			body?.setAttribute(
				'transform',
				`translate(${(p.dx + p.leanX).toFixed(2)} ${(bob + p.leanY).toFixed(2)}) rotate(${(p.tilt + p.spin + p.leanT).toFixed(2)} ${PX} ${PY}) translate(200 194) scale(${((2 - p.sq) * p.zoom).toFixed(3)} ${(p.sq * p.zoom).toFixed(3)}) translate(-200 -194)`
			);
			red?.setAttribute('opacity', p.red.toFixed(3));
			const pulse = dealer.calm ? 1 : 0.65 + 0.35 * Math.sin(dealer.clock * 2.9);
			for (const t of tips) t?.setAttribute('opacity', (p.red * pulse).toFixed(3));
			antL?.setAttribute('transform', `rotate(${(p.antL + sway).toFixed(2)} 186 134)`);
			antR?.setAttribute('transform', `rotate(${(p.antR - sway).toFixed(2)} 214 134)`);
			tip?.setAttribute('opacity', p.tip.toFixed(3));
			glow?.setAttribute('opacity', p.flash.toFixed(3));
			shadow?.setAttribute('rx', Math.max(10, 24 * (1 + bob / 14)).toFixed(1));
			shadow?.setAttribute('cx', (200 + p.dx + p.leanX + (p.tilt + p.leanT) * 0.8).toFixed(1));
		})
	);
</script>

<svg class="tv" viewBox="0 0 412 200" aria-hidden="true">
	<defs>
		<linearGradient id="tv-wood" x1="0" y1="0" x2="0" y2="1">
			<stop offset="0" stop-color="#8a5130" />
			<stop offset=".5" stop-color="#5e3119" />
			<stop offset="1" stop-color="#3a1c0c" />
		</linearGradient>
		<linearGradient id="tv-brass" x1="0" y1="0" x2="0" y2="1">
			<stop offset="0" stop-color="#ffe9a0" />
			<stop offset=".5" stop-color="#d9a234" />
			<stop offset="1" stop-color="#8f5d0e" />
		</linearGradient>
		<linearGradient id="tv-glass" x1="0" y1="0" x2="0" y2="1">
			<stop offset="0" stop-color="#1a1424" />
			<stop offset="1" stop-color="#07050b" />
		</linearGradient>
		<!-- soft glows as gradients, not blur filters: the TV moves every frame -->
		<radialGradient id="tv-dot">
			<stop offset=".35" stop-color="#ffbf3c" stop-opacity=".55" />
			<stop offset="1" stop-color="#ffbf3c" stop-opacity="0" />
		</radialGradient>
		<radialGradient id="tv-tip">
			<stop offset="0" stop-color="#ffc54a" />
			<stop offset="1" stop-color="#ffc54a" stop-opacity="0" />
		</radialGradient>
		<radialGradient id="tv-evildot">
			<stop offset=".35" stop-color="#ff5a6e" stop-opacity=".6" />
			<stop offset="1" stop-color="#ff5a6e" stop-opacity="0" />
		</radialGradient>
		<radialGradient id="tv-red">
			<stop offset="0" stop-color="#ff5a6e" stop-opacity=".6" />
			<stop offset="1" stop-color="#ff5a6e" stop-opacity="0" />
		</radialGradient>
		<linearGradient id="tv-redglass" x1="0" y1="0" x2="0" y2="1">
			<stop offset="0" stop-color="#4a0a16" />
			<stop offset="1" stop-color="#1c0208" />
		</linearGradient>
		<radialGradient id="tv-redtip">
			<stop offset="0" stop-color="#ff5a6e" stop-opacity=".9" />
			<stop offset="1" stop-color="#ff5a6e" stop-opacity="0" />
		</radialGradient>
		<radialGradient id="tv-shadow">
			<stop offset="0" stop-color="#05010a" />
			<stop offset=".55" stop-color="#05010a" stop-opacity=".6" />
			<stop offset="1" stop-color="#05010a" stop-opacity="0" />
		</radialGradient>
	</defs>
	<g transform="translate({TV_PIVOT[0] - PX} {TV_PIVOT[1] - PY})">
		<ellipse
			bind:this={shadow}
			cx="200"
			cy="236"
			rx="24"
			ry="6"
			fill="url(#tv-shadow)"
			opacity=".3"
		/>
		<g bind:this={body}>
			<g bind:this={antL}>
				<path
					d="M186 134 L176 114"
					stroke="url(#tv-brass)"
					stroke-width="2"
					stroke-linecap="round"
				/>
				<circle cx="176" cy="114" r="3.2" fill="url(#tv-brass)" />
				<circle bind:this={tip} cx="176" cy="114" r="9" fill="url(#tv-tip)" opacity="0" />
				<circle bind:this={tips[0]} opacity="0" cx="176" cy="114" r="10" fill="url(#tv-redtip)" />
				<circle bind:this={tips[1]} opacity="0" cx="176" cy="114" r="3.2" fill="#ff5a6e" />
			</g>
			<g bind:this={antR}>
				<path
					d="M214 134 L226 110"
					stroke="url(#tv-brass)"
					stroke-width="2"
					stroke-linecap="round"
				/>
				<circle cx="226" cy="110" r="3.2" fill="#ff5a6e" />
				<circle cx="226" cy="110" r="8" fill="url(#tv-red)" />
				<circle bind:this={tips[2]} opacity="0" cx="226" cy="110" r="12" fill="url(#tv-redtip)" />
			</g>
			<rect x="155" y="131" width="90" height="65" rx="15" fill="#0a0212" opacity=".3" />
			<g>
				<rect x="156" y="130" width="88" height="64" rx="14" fill="url(#tv-wood)" />
				<path
					d="M170 131 H230"
					stroke="#b47a4c"
					stroke-width="1.4"
					opacity=".6"
					stroke-linecap="round"
				/>
				<rect
					x="161"
					y="135"
					width="78"
					height="52"
					rx="10"
					fill="none"
					stroke="url(#tv-brass)"
					stroke-width="2.4"
				/>
			</g>
			<rect x="164" y="138" width="72" height="46" rx="8" fill="url(#tv-glass)" />
			<g bind:this={red} opacity="0">
				<rect x="164" y="138" width="72" height="46" rx="8" fill="url(#tv-redglass)" />
			</g>
			<rect
				bind:this={glow}
				x="164"
				y="138"
				width="72"
				height="46"
				rx="8"
				fill="#ffbf3c"
				opacity="0"
			/>
			<g fill={dealer.evil ? '#ff5a6e' : '#ffbf3c'} opacity={dealer.evil ? 0.14 : 0.09}>
				{#each all as [x, y], i (i)}<circle cx={x} cy={y} r={P * 0.38} />{/each}
			</g>
			<g fill={dealer.evil ? 'url(#tv-evildot)' : 'url(#tv-dot)'}>
				{#each lit as [x, y], i (i)}<circle cx={x} cy={y} r={P * 1.05} />{/each}
			</g>
			<g fill={dealer.evil ? '#ff5a6e' : '#ffbf3c'}>
				{#each lit as [x, y], i (i)}<circle cx={x} cy={y} r={P * 0.43} />{/each}
			</g>
			<path
				d="M172 140 H208.6 Q192.8 153.6 166 159.2 V146 Q166 140 172 140 Z"
				fill="#fff"
				opacity=".07"
			/>
			<rect x="186" y="188.5" width="28" height="3.4" rx="1.7" fill="url(#tv-brass)" />
			<g transform="translate(200 201) scale(.95)">
				<path d="M-2.5 0 Q-9 -7 -15 -6 Q-17.5 0 -15 6 Q-9 7 -2.5 0 Z" fill="#120d18" />
				<path d="M2.5 0 Q9 -7 15 -6 Q17.5 0 15 6 Q9 7 2.5 0 Z" fill="#120d18" />
				<path
					d="M-12.5 -3.4 Q-8 -4.4 -4 -1.4 M12.5 -3.4 Q8 -4.4 4 -1.4"
					stroke="#4d4366"
					stroke-width="1.1"
					fill="none"
					stroke-linecap="round"
				/>
				<rect
					x="-3.6"
					y="-4"
					width="7.2"
					height="8"
					rx="2.6"
					fill="#120d18"
					stroke="#4d4366"
					stroke-width=".6"
				/>
			</g>
		</g>
	</g>
</svg>

<style>
	.tv {
		position: absolute;
		left: 0;
		top: 0;
		width: 412px;
		height: 200px;
		overflow: visible;
		/* his own layer: he moves every frame, and without it whatever sits under
		   him (top seats, their cards, the deck) is redrawn with him (55 -> 90 fps
		   on a Moto G52 at an 8-player table) */
		will-change: transform;
		pointer-events: none;
	}
</style>
