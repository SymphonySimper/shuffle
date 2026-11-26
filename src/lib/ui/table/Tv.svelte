<!--
	Telly, the floating TV. He moves every frame, so he is built from flat
	pictures the GPU only moves: the set, each antenna and his shadow are drawn
	once and carried by CSS transforms. Moving him by rewriting the SVG instead
	repainted all of him every frame (Moto G52: live poker held to 62 fps).
	Only a new face or a fade (red screen, flash, the beam's tip) repaints him.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import { IDLE, TV_PIVOT, type Dealer } from './dealer.svelte';
	import { FACE_H, FACE_W, litDots } from './faces';

	let { dealer }: { dealer: Dealer } = $props();

	/** where he turns and squashes, in the drawing's own units (px) */
	const PX = 200;
	const PY = 162;
	const SQUASH_Y = 194;
	const SCR: [number, number] = [200, 160];
	const P = 3.7;
	const dot = (x: number, y: number) => [SCR[0] - 7 * P + x * P, SCR[1] - 4 * P + y * P] as const;
	const all = Array.from({ length: FACE_W * FACE_H }, (_, i) =>
		dot(i % FACE_W, Math.floor(i / FACE_W))
	);
	const lit = $derived(
		litDots(dealer.screen ?? dealer.count ?? dealer.face).map(([x, y]) => dot(x, y))
	);

	type Box = { x: number; y: number; w: number; h: number };
	/** the drawing is offset so his pivot lands on TV_PIVOT */
	const OX = TV_PIVOT[0] - PX;
	const OY = TV_PIVOT[1] - PY;
	/** each flat part's box, in drawing units; children are placed inside BODY */
	const BODY: Box = { x: 150, y: 94, w: 100, h: 118 };
	const SET: Box = { x: 152, y: 126, w: 96, h: 86 };
	const ANT_L: Box = { x: 164, y: 102, w: 26, h: 36 };
	const ANT_R: Box = { x: 210, y: 96, w: 30, h: 42 };
	const SHADOW: Box = { x: 176, y: 230, w: 48, h: 12 };
	const vb = (b: Box) => `${b.x} ${b.y} ${b.w} ${b.h}`;
	const at = (b: Box, o: [number, number]) =>
		`left:${b.x - o[0]}px;top:${b.y - o[1]}px;width:${b.w}px;height:${b.h}px`;
	const IN_BODY: [number, number] = [BODY.x, BODY.y];
	/** the bob's shadow shrinks as he rises */
	const shrink = (bob: number) => Math.max(10 / 24, 1 + bob / 14);

	let float = $state<HTMLDivElement>();
	let body = $state<HTMLDivElement>();
	let antL = $state<HTMLDivElement>();
	let antR = $state<HTMLDivElement>();
	let swayL = $state<HTMLDivElement>();
	let swayR = $state<HTMLDivElement>();
	let tipsL = $state<HTMLDivElement>();
	let tipsR = $state<HTMLDivElement>();
	let pulseL = $state<SVGSVGElement>();
	let pulseR = $state<SVGSVGElement>();
	let shadow = $state<HTMLDivElement>();
	let breathe = $state<SVGSVGElement>();
	let tip = $state<SVGCircleElement>();
	let glow = $state<SVGRectElement>();
	let red = $state<SVGGElement>();

	/**
	 * His idle float runs on the GPU: endless animations started at the
	 * dealer's idleStart, so `dealer.idleBob()` knows where he is. Low effects:
	 * he holds still.
	 */
	$effect(() => {
		if (dealer.calm || !float) return;
		const ease = 'cubic-bezier(0.37, 0, 0.63, 1)'; // a sine in and out
		const loop = (el: Element | undefined, frames: Keyframe[], ms: number) => {
			const a = el?.animate(frames, {
				duration: ms,
				iterations: Infinity,
				direction: 'alternate',
				easing: ease
			});
			if (a) a.startTime = dealer.idleStart;
			return a;
		};
		const turn = (deg: number) => [
			{ transform: 'rotate(0deg)' },
			{ transform: `rotate(${deg}deg)` }
		];
		const pulse = [{ opacity: 0.3 }, { opacity: 1 }];
		const running = [
			loop(float, [{ transform: 'none' }, { transform: `translateY(${IDLE.bob}px)` }], IDLE.bobMs),
			loop(
				breathe,
				[{ transform: 'none' }, { transform: `scaleX(${shrink(IDLE.bob).toFixed(3)})` }],
				IDLE.bobMs
			),
			loop(swayL, turn(IDLE.sway), IDLE.swayMs),
			loop(swayR, turn(-IDLE.sway), IDLE.swayMs),
			loop(pulseL, pulse, 1083),
			loop(pulseR, pulse, 1083)
		];
		return () => running.forEach((a) => a?.cancel());
	});

	onMount(() => {
		// Write only what changed: idle, nothing changes and the page does no work
		// for him. A transform that isn't a plain move makes Chrome re-sort every
		// layer on the page, so it must not change every frame.
		const was = new Map<object, string>();
		const style = (el: HTMLElement | undefined, k: 'transform' | 'opacity', v: string) => {
			if (!el || was.get(el) === v) return;
			was.set(el, v);
			el.style[k] = v;
		};
		const attr = (el: SVGElement | undefined, v: string) => {
			if (!el || was.get(el) === v) return;
			was.set(el, v);
			el.setAttribute('opacity', v);
		};
		return dealer.onFrame(() => {
			const p = dealer.pose;
			const x = p.dx + p.leanX;
			style(
				body,
				'transform',
				`translate(${(x + PX).toFixed(2)}px, ${(p.hop + p.leanY + PY).toFixed(2)}px) rotate(${(p.tilt + p.spin + p.leanT).toFixed(2)}deg) translate(0, ${SQUASH_Y - PY}px) scale(${((2 - p.sq) * p.zoom).toFixed(3)}, ${(p.sq * p.zoom).toFixed(3)}) translate(-${PX}px, -${SQUASH_Y}px)`
			);
			style(antL, 'transform', `rotate(${p.antL.toFixed(2)}deg)`);
			style(antR, 'transform', `rotate(${p.antR.toFixed(2)}deg)`);
			const tips = p.red.toFixed(2);
			style(tipsL, 'opacity', tips);
			style(tipsR, 'opacity', tips);
			const cx = x + (p.tilt + p.leanT) * 0.8;
			style(
				shadow,
				'transform',
				`translateX(${cx.toFixed(1)}px) scaleX(${shrink(p.hop).toFixed(3)})`
			);
			attr(red, tips);
			attr(tip, p.tip.toFixed(2));
			attr(glow, p.flash.toFixed(2));
		});
	});
</script>

<div class="tv" aria-hidden="true">
	<div
		bind:this={shadow}
		class="shadow"
		style={at(SHADOW, [-OX, -OY])}
		style:transform-origin="{PX - SHADOW.x}px {SHADOW.h / 2}px"
	>
		<svg bind:this={breathe} viewBox={vb(SHADOW)}>
			<defs>
				<radialGradient id="tv-shadow">
					<stop offset="0" stop-color="#05010a" />
					<stop offset=".55" stop-color="#05010a" stop-opacity=".6" />
					<stop offset="1" stop-color="#05010a" stop-opacity="0" />
				</radialGradient>
			</defs>
			<ellipse cx="200" cy="236" rx="24" ry="6" fill="url(#tv-shadow)" opacity=".3" />
		</svg>
	</div>
	<div bind:this={float} class="float" style={at(BODY, [-OX, -OY])}>
		<div bind:this={body} class="body" style:transform-origin="{-BODY.x}px {-BODY.y}px">
			<div
				bind:this={antL}
				class="ant"
				style={at(ANT_L, IN_BODY)}
				style:transform-origin="{186 - ANT_L.x}px {134 - ANT_L.y}px"
			>
				<div bind:this={swayL} class="fill">
					<svg viewBox={vb(ANT_L)}>
						<path
							d="M186 134 L176 114"
							stroke="url(#tv-brass)"
							stroke-width="2"
							stroke-linecap="round"
						/>
						<circle cx="176" cy="114" r="3.2" fill="url(#tv-brass)" />
						<circle bind:this={tip} cx="176" cy="114" r="9" fill="url(#tv-tip)" opacity="0" />
					</svg>
					<div bind:this={tipsL} class="tips">
						<svg bind:this={pulseL} viewBox={vb(ANT_L)}>
							<circle cx="176" cy="114" r="10" fill="url(#tv-redtip)" />
							<circle cx="176" cy="114" r="3.2" fill="#ff5a6e" />
						</svg>
					</div>
				</div>
			</div>
			<div
				bind:this={antR}
				class="ant"
				style={at(ANT_R, IN_BODY)}
				style:transform-origin="{214 - ANT_R.x}px {134 - ANT_R.y}px"
			>
				<div bind:this={swayR} class="fill">
					<svg viewBox={vb(ANT_R)}>
						<path
							d="M214 134 L226 110"
							stroke="url(#tv-brass)"
							stroke-width="2"
							stroke-linecap="round"
						/>
						<circle cx="226" cy="110" r="3.2" fill="#ff5a6e" />
						<circle cx="226" cy="110" r="8" fill="url(#tv-red)" />
					</svg>
					<div bind:this={tipsR} class="tips">
						<svg bind:this={pulseR} viewBox={vb(ANT_R)}>
							<circle cx="226" cy="110" r="12" fill="url(#tv-redtip)" />
						</svg>
					</div>
				</div>
			</div>
			<svg class="set" viewBox={vb(SET)} style={at(SET, IN_BODY)}>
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
					<!-- soft glows as gradients, not blur filters -->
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
				</defs>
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
			</svg>
		</div>
	</div>
</div>

<style>
	.tv {
		position: absolute;
		left: 0;
		top: 0;
		width: 412px;
		height: 200px;
		pointer-events: none;
	}
	.shadow,
	.float,
	.ant,
	.set {
		position: absolute;
	}
	/* every part fills its box, and each box is drawn round all of it */
	.body,
	.fill,
	.tips,
	svg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}
	.set {
		inset: auto;
	}
	/* each moving part is its own layer, so moving it redraws nothing:
	   the GPU just places the picture again */
	.shadow,
	.body,
	.ant {
		will-change: transform;
	}
	.tips {
		opacity: 0;
		will-change: opacity;
	}
</style>
