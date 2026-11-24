<!--
	A little crow (the dealer's helper) that flies in from behind the dealer,
	lands on a pile of chips, picks it up, hops it over to where it goes,
	drops it and flies off. Stage coordinates; positioned on the flat overlay.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import { CHIP_COLOR } from './chips';
	import type { Pt } from './geometry';

	let {
		from,
		pick,
		drop,
		exit,
		chip,
		delay = 0,
		onpick,
		ondrop,
		ondone
	}: {
		/** Where it appears (behind the dealer), where the chips are, where they go, where it leaves. */
		from: Pt;
		pick: Pt;
		drop: Pt;
		exit: Pt;
		/** Denomination it carries (sets the chip colour). */
		chip: number;
		delay?: number;
		onpick?: () => void;
		ondrop?: () => void;
		ondone?: () => void;
	} = $props();

	let el = $state<HTMLElement>();
	let facing = $state<'left' | 'right'>('right');
	let mode = $state<'fly' | 'hop' | 'stand'>('fly');
	let carrying = $state(false);
	let shown = $state(false);

	const at = (p: Pt) => `translate(${p[0]}px, ${p[1]}px)`;

	onMount(() => {
		let alive = true;
		const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
		/** Flight time grows with distance, so a long trip isn't a blur. */
		const span = (a: Pt, b: Pt, perPx: number, lo: number, hi: number) =>
			Math.min(hi, Math.max(lo, Math.hypot(b[0] - a[0], b[1] - a[1]) * perPx));
		async function go(a: Pt, b: Pt, ms: number, kind: 'fly' | 'hop') {
			if (!el || !alive) return;
			// too far to hop: fly it over, low
			if (kind === 'hop' && Math.hypot(b[0] - a[0], b[1] - a[1]) > 110) kind = 'fly';
			facing = b[0] < a[0] - 2 ? 'left' : b[0] > a[0] + 2 ? 'right' : facing;
			mode = kind;
			const mid: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
			const frames =
				kind === 'fly'
					? [
							{ transform: at(a) },
							{ transform: at([mid[0], mid[1] - 26]), offset: 0.5 },
							{ transform: at(b) }
						]
					: // two little hops
						[0, 0.25, 0.5, 0.75, 1].map((t, i) => ({
							transform: at([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - (i % 2 ? 9 : 0)]),
							offset: t
						}));
			await el.animate(frames, {
				duration: ms,
				easing: kind === 'fly' ? 'cubic-bezier(.3,.6,.4,1)' : 'linear',
				fill: 'forwards'
			}).finished;
		}
		(async () => {
			await wait(delay);
			if (!alive) return;
			shown = true;
			await go(from, pick, span(from, pick, 1.7, 420, 900), 'fly');
			mode = 'stand';
			await wait(110);
			carrying = true;
			onpick?.();
			await wait(90);
			await go(pick, drop, span(pick, drop, 3, 420, 760), 'hop');
			mode = 'stand';
			await wait(70);
			carrying = false;
			ondrop?.();
			await wait(120);
			await go(drop, exit, span(drop, exit, 1.5, 420, 900), 'fly');
			ondone?.();
		})();
		return () => (alive = false);
	});
</script>

<div class="crowlet" class:shown bind:this={el} style:transform={at(from)} aria-hidden="true">
	<div class="body" class:left={facing === 'left'} class:fly={mode === 'fly'}>
		<svg viewBox="0 0 44 40">
			<!-- tail -->
			<path d="M9 21 L0 16 L2 24 L8 25 Z" fill="#120e18" />
			<!-- body and head, one round shape -->
			<ellipse cx="18" cy="22" rx="12" ry="10" fill="url(#crow-head)" />
			<circle cx="28" cy="14" r="8.5" fill="url(#crow-head)" />
			<ellipse cx="27" cy="9" rx="5" ry="2.2" fill="#8a7cd0" opacity=".35" />
			<!-- beak -->
			<path d="M34 11 Q40 12 43 15 Q39 16.5 34 16.5 Z" fill="url(#crow-beak)" />
			<path d="M34.5 15.2 L41 15" stroke="#0b080f" stroke-width=".9" stroke-linecap="round" />
			<!-- eye -->
			<circle cx="30" cy="12" r="2.4" fill="#050406" />
			<circle cx="30" cy="12" r="1.9" fill="url(#crow-eye)" />
			<circle cx="30.9" cy="11.1" r=".8" fill="#fff" />
			<!-- tiny gold bow tie -->
			<path d="M25 22 L21 19.5 L21 24.5 Z M25 22 L29 19.5 L29 24.5 Z" fill="#ffcf4a" />
			<circle cx="25" cy="22" r="1.2" fill="#d0850c" />
			<!-- wing -->
			<path class="wing" d="M9 19 Q17 12 24 19 Q18 27 10 23 Z" fill="#2a2238" />
			<!-- legs -->
			<path
				d="M16 31 L15 36 M21 31 L22 36"
				stroke="#2a2731"
				stroke-width="1.6"
				stroke-linecap="round"
			/>
			<!-- the chip it carries -->
			{#if carrying}
				<ellipse cx="18.5" cy="36" rx="7" ry="3" fill={CHIP_COLOR[chip]} />
				<ellipse cx="18.5" cy="35.2" rx="7" ry="3" fill={CHIP_COLOR[chip]} />
				<ellipse
					cx="18.5"
					cy="35.2"
					rx="5.2"
					ry="2"
					fill="none"
					stroke="#fff"
					stroke-width=".8"
					stroke-dasharray="1.6 1.6"
				/>
			{/if}
		</svg>
	</div>
</div>

<style>
	.crowlet {
		position: absolute;
		left: 0;
		top: 0;
		width: 0;
		height: 0;
		pointer-events: none;
		visibility: hidden;
	}
	.crowlet.shown {
		visibility: visible;
	}
	.body {
		position: absolute;
		width: 46px;
		height: 42px;
		margin: -38px 0 0 -23px;
		filter: drop-shadow(0 4px 3px rgba(0, 0, 0, 0.4));
	}
	.body.left {
		transform: scaleX(-1);
	}
	.body svg {
		width: 100%;
		height: 100%;
		overflow: visible;
	}
	.wing {
		transform-origin: 16px 19px;
	}
	.fly .wing {
		animation: flap 0.12s ease-in-out infinite alternate;
	}
	@keyframes flap {
		from {
			transform: rotate(18deg) translateY(-3px);
		}
		to {
			transform: rotate(-26deg) translateY(1px);
		}
	}
</style>
