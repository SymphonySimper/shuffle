<!--
	A player picking up their two dealt cards: a floating glove comes down over
	the pair lying on the felt, grips it, carries it to the player and fans it
	into their hand, then floats off. With `toss`, the reverse without a glove:
	a folded hand is thrown back onto the felt and fades.

	It is drawn in two layers so the cards can slip behind the player's tile
	while the glove stays in front: render it once with layer="cards" (under
	the tiles) and once with layer="glove" (over them), with the same props.
	Positions are stage px from `anchor`; each card is placed by its bottom
	centre (see HeldCard in geometry.ts).
-->
<script lang="ts">
	import Glove from './Glove.svelte';
	import PCard from './PCard.svelte';
	import type { HeldCard, Pt } from './geometry';

	/** A card lying on the felt, as seen on screen: squashed by the tilt (sy < sx). */
	export interface Lying extends HeldCard {
		sx: number;
		sy: number;
	}

	let {
		layer,
		anchor,
		from,
		to,
		w,
		glove = 0,
		delay = 0,
		duration = 950,
		toss = false,
		ondone
	}: {
		layer: 'cards' | 'glove';
		anchor: Pt;
		/** The pair on the felt. */
		from: [Lying, Lying];
		/** The pair in hand. */
		to: [HeldCard, HeldCard];
		/** Width of a held card. */
		w: number;
		/** Glove width (0: no glove). */
		glove?: number;
		delay?: number;
		duration?: number;
		toss?: boolean;
		ondone?: () => void;
	} = $props();

	type Pose = { x: number; y: number; rot: number; sx: number; sy: number };
	const css = (p: Pose) =>
		`translate(${p.x}px, ${p.y}px) rotate(${p.rot}deg) scale(${p.sx}, ${p.sy})`;
	const held = (c: HeldCard): Pose => ({ ...c, sx: 1, sy: 1 });
	/** Centre of a card placed by its bottom centre. */
	const centre = (p: Pose): Pt => {
		const a = (p.rot * Math.PI) / 180;
		const half = 0.7 * w * p.sy;
		return [p.x + Math.sin(a) * half, p.y - Math.cos(a) * half];
	};
	const mean = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

	// The path, shared by both layers so the glove stays on the cards.
	const T = { landed: 0.24, gripped: 0.32, arrived: 0.78, fanned: 0.9 };
	const ease = 'cubic-bezier(.4,0,.2,1)';
	function cardFrames(i: 0 | 1): Keyframe[] {
		const start: Pose = from[i];
		const lifted: Pose = { ...start, y: start.y - 5, sy: start.sx };
		const end = held(to[i]);
		if (toss)
			return [
				{ transform: css(end), opacity: 1, easing: 'ease-out' },
				{ transform: css({ ...end, y: end.y - 10 }), opacity: 1, offset: 0.3, easing: 'ease-in' },
				{ transform: css(start), opacity: 0 }
			];
		const [mx, my] = mean([to[0].x, to[0].y], [to[1].x, to[1].y]);
		const lean = (to[0].rot + to[1].rot) / 2;
		const carried: Pose = { x: mx + (i ? 3 : -3), y: my, rot: lean + (i ? 3 : -3), sx: 1, sy: 1 };
		return [
			{ transform: css(start), offset: 0, easing: ease },
			{ transform: css(start), offset: T.landed, easing: ease },
			{ transform: css(lifted), offset: T.gripped, easing: ease },
			{ transform: css(carried), offset: T.arrived, easing: ease },
			{ transform: css(end), offset: T.fanned, easing: ease },
			{ transform: css(end), offset: 1 }
		];
	}
	function gloveFrames(): { hand: Keyframe[]; fingers: Keyframe[] } {
		const at = (p: Pt, dy = 0, o = 1, s = 1) => ({
			transform: `translate(${p[0]}px, ${p[1] + dy}px) scale(${s})`,
			opacity: o,
			easing: ease
		});
		const start = mean(centre(from[0]), centre(from[1]));
		const lifted: Pt = [start[0], start[1] - 5];
		const [mx, my] = mean([to[0].x, to[0].y], [to[1].x, to[1].y]);
		const lean = (to[0].rot + to[1].rot) / 2;
		const carried = centre({ x: mx, y: my, rot: lean, sx: 1, sy: 1 });
		const end = mean(centre(held(to[0])), centre(held(to[1])));
		return {
			hand: [
				{ ...at(start, -34, 0, 0.8), offset: 0 },
				{ ...at(start, -8), offset: 0.16 },
				{ ...at(start), offset: T.landed },
				{ ...at(lifted), offset: T.gripped },
				{ ...at(carried), offset: T.arrived },
				{ ...at(end, 3), offset: 0.86 },
				{ ...at(end, 3), offset: T.fanned },
				{ ...at(end, -30, 0, 0.9), offset: 1 }
			],
			fingers: [
				{ transform: 'scaleY(1)', offset: 0 },
				{ transform: 'scaleY(1)', offset: T.landed },
				{ transform: 'scaleY(.68)', offset: T.gripped - 0.01 },
				{ transform: 'scaleY(.68)', offset: 0.86 },
				{ transform: 'scaleY(1)', offset: T.fanned },
				{ transform: 'scaleY(1)', offset: 1 }
			]
		};
	}

	let cardEls = $state<HTMLElement[]>([]);
	let gloveEl = $state<HTMLElement>();
	$effect(() => {
		const opts: KeyframeAnimationOptions = { duration, delay, fill: 'both' };
		if (layer === 'cards') {
			const anims = ([0, 1] as const).map((i) => cardEls[i]!.animate(cardFrames(i), opts));
			anims[1]!.onfinish = () => ondone?.();
			return () => anims.forEach((a) => a.cancel());
		}
		if (!gloveEl) return;
		const { hand, fingers } = gloveFrames();
		const a = gloveEl.animate(hand, opts);
		const f = gloveEl.querySelector('.fingers')?.animate(fingers, opts);
		return () => (a.cancel(), f?.cancel());
	});
</script>

{#if layer === 'cards'}
	{#each [0, 1] as i (i)}
		<div
			class="pc"
			bind:this={cardEls[i]}
			style:left="{anchor[0]}px"
			style:top="{anchor[1]}px"
			style:width="{w}px"
			style:height="{w * 1.4}px"
			style:margin="{-w * 1.4}px 0 0 {-w / 2}px"
		>
			<PCard card={null} {w} />
		</div>
	{/each}
{:else if glove > 0 && !toss}
	<div
		class="gl"
		bind:this={gloveEl}
		style:left="{anchor[0]}px"
		style:top="{anchor[1]}px"
		style:margin="{-glove * (64 / 56) * 0.72}px 0 0 {-glove / 2}px"
	>
		<Glove size={glove} />
	</div>
{/if}

<style>
	.pc,
	.gl {
		position: absolute;
		pointer-events: none !important;
	}
	.pc {
		transform-origin: 50% 100%;
		filter: drop-shadow(0 3px 3px rgba(0, 0, 0, 0.45));
	}
	.gl {
		transform-origin: 50% 72%;
	}
</style>
