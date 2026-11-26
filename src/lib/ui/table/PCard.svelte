<script lang="ts">
	import { gsap } from 'gsap';
	import { onMount } from 'svelte';
	import { quality } from '#lib/client/quality.svelte.ts';
	import { rankOf, suitOf, type Card } from '#lib/rules/client.ts';
	import { onPath, playOnGpu } from './gpu';

	let {
		card,
		w = 48,
		u,
		v,
		rot = 0,
		win = false,
		lose = false,
		enter,
		from,
		tag
	}: {
		card: Card | null;
		w?: number;
		u?: number;
		v?: number;
		rot?: number;
		win?: boolean;
		lose?: boolean;
		enter?: number;
		from?: [number, number];
		tag?: string;
	} = $props();

	/** Suits drawn as shapes (24 x 24), so every suit is the same size whatever fonts the phone has. */
	const SUIT_PATH = {
		h: 'M12 21.5C10.6 20.2 2 13.6 2 7.9 2 4.6 4.5 2.3 7.4 2.3c2 0 3.6 1.1 4.6 2.7 1-1.6 2.6-2.7 4.6-2.7 2.9 0 5.4 2.3 5.4 5.6 0 5.7-8.6 12.3-10 13.6z',
		d: 'M12 1.5 20.5 12 12 22.5 3.5 12z',
		s: 'M12 1.5c1.6 3.2 9.5 8.2 9.5 13.3 0 3-2.4 5-4.9 5-1.7 0-3-.8-3.8-2l.9 4.7h-3.4l.9-4.7c-.8 1.2-2.1 2-3.8 2-2.5 0-4.9-2-4.9-5C2.5 9.7 10.4 4.7 12 1.5z',
		c: 'M12 2c2.6 0 4.6 2 4.6 4.5 0 1-.3 1.9-.9 2.7a4.5 4.5 0 1 1-2.2 7.6l.9 4.7h-4.8l.9-4.7a4.5 4.5 0 1 1-2.2-7.6 4.4 4.4 0 0 1-.9-2.7C7.4 4 9.4 2 12 2z'
	} as const;
	const LABEL: Record<number, string> = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
	const rank = $derived(card === null ? '' : (LABEL[rankOf(card)] ?? String(rankOf(card))));
	const suit = $derived(card === null ? '' : SUIT_PATH[suitOf(card)]);
	const red = $derived(card !== null && (suitOf(card) === 'h' || suitOf(card) === 'd'));
	const placed = $derived(u !== undefined && v !== undefined);

	let el = $state<HTMLElement>();
	let down = $state(false);
	onMount(() => {
		if (enter === undefined || !placed || !el || quality.low) return;
		const node = el;
		down = card !== null;
		const [fx, fy] = from ?? [0, 0];
		type Pos = { x: number; y: number; rot: number; sx: number; sy: number };
		const look = (q: Pos) => ({
			transform: `translate(-50%, -50%) translate(${q.x.toFixed(2)}px, ${q.y.toFixed(2)}px) rotate(${q.rot.toFixed(2)}deg) scale(${q.sx.toFixed(4)}, ${q.sy.toFixed(4)})`
		});
		const start: Pos = { x: fx, y: fy, rot: rot - 10, sx: 1, sy: 1 };
		// slides off the deck, then turns over (face up half way)
		const along = onPath(start, (tl, q) =>
			tl
				.to(q, { x: 0, y: 0, rot, duration: 0.26, ease: 'power3.out' })
				.to(q, { sx: 0, sy: 1.08, duration: 0.12, ease: 'power2.in' })
				.to(q, { sx: 1, sy: 1, duration: 0.3, ease: 'back.out(2)' })
		);
		node.style.visibility = 'hidden';
		let motion: Animation | undefined;
		const go = gsap.delayedCall(enter / 1000, () => {
			node.style.visibility = '';
			motion = playOnGpu(node, along.keys(look), along.ms);
			// ends where its own style has it, which takes over again
			motion.onfinish = () => motion?.cancel();
			along.kill();
		});
		const turn = gsap.delayedCall(enter / 1000 + 0.38, () => void (down = false));
		return () => {
			go.kill();
			turn.kill();
			motion?.cancel();
			along.kill();
		};
	});
	const faceUp = $derived(card !== null && !down);
</script>

<div
	bind:this={el}
	class="card"
	class:placed
	class:face={faceUp}
	class:back={!faceUp}
	class:win
	class:lose
	data-tag={tag}
	style:--w="{w}px"
	style:left={placed ? `${u}px` : undefined}
	style:top={placed ? `${v}px` : undefined}
	style:transform={placed ? `translate(-50%,-50%) rotate(${rot}deg)` : undefined}
	style:color={red ? '#d81f36' : '#1d1520'}
>
	{#if faceUp}
		<div class="idx">
			<b>{rank}</b><svg class="mini" viewBox="0 0 24 24" aria-hidden="true">
				<path d={suit} fill="currentColor" />
			</svg>
		</div>
		<svg class="pip" viewBox="0 0 24 24" aria-hidden="true">
			<path d={suit} fill="currentColor" />
		</svg>
	{/if}
</div>

<style>
	.card {
		width: var(--w);
		height: calc(var(--w) * 1.4);
		border-radius: calc(var(--w) * 0.14);
		position: relative;
		pointer-events: none;
	}
	.placed {
		position: absolute;
	}
	.face {
		background: linear-gradient(170deg, #fffdf6, #f1e6d0);
		border: 1px solid #e2d3b4;
		box-shadow:
			0 1px 0 #b8a580,
			0 5px 9px rgba(0, 0, 0, 0.4);
	}
	.face::before {
		content: '';
		position: absolute;
		inset: 3px;
		border-radius: calc(var(--w) * 0.1);
		border: 1px solid rgba(120, 90, 40, 0.18);
	}
	.idx {
		position: absolute;
		left: calc(var(--w) * 0.1);
		top: calc(var(--w) * 0.06);
		text-align: center;
		line-height: 0.9;
	}
	.idx b {
		display: block;
		font: calc(var(--w) * 0.44) / 1 var(--font-chunky);
	}
	.idx .mini {
		display: block;
		width: calc(var(--w) * 0.26);
		height: calc(var(--w) * 0.26);
		margin: 1px auto 0;
	}
	.pip {
		position: absolute;
		left: 63%;
		top: 67%;
		width: calc(var(--w) * 0.44);
		height: calc(var(--w) * 0.44);
		transform: translate(-50%, -50%);
	}
	.back {
		background:
			radial-gradient(
				circle at 50% 50%,
				#ffcf4a 0 calc(var(--w) * 0.19),
				#1b2a6b calc(var(--w) * 0.2) calc(var(--w) * 0.25),
				#ffcf4a calc(var(--w) * 0.26) calc(var(--w) * 0.28),
				transparent calc(var(--w) * 0.29)
			),
			repeating-linear-gradient(45deg, rgba(255, 207, 74, 0.22) 0 1.5px, transparent 1.5px 7px),
			repeating-linear-gradient(-45deg, rgba(255, 207, 74, 0.22) 0 1.5px, transparent 1.5px 7px),
			linear-gradient(160deg, #2a3f9a, #16225a);
		border: calc(var(--w) * 0.06) solid #fff6e6;
		box-shadow:
			0 1px 0 #a8987a,
			0 5px 9px rgba(0, 0, 0, 0.4);
	}
	.back::after {
		content: 'S';
		position: absolute;
		left: 50%;
		top: 50%;
		transform: translate(-50%, -52%);
		font: calc(var(--w) * 0.27) / 1 var(--font-chunky);
		color: #1b2a6b;
	}
	.win {
		box-shadow:
			0 0 0 2px #ffd23a,
			0 0 16px 5px rgba(255, 205, 60, 0.8),
			0 5px 9px rgba(0, 0, 0, 0.4);
	}
	.lose {
		filter: brightness(0.55) saturate(0.6);
	}
</style>
