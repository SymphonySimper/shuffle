<!--
	A player's two dealt cards going from the felt into their hand: they sit a
	moment, lift, travel to the player and fan out (the dealer's beam holds
	them on the way; Table.svelte drives it along the same path, see
	PICK_PATH). With `toss`, the reverse: a folded hand is thrown back onto
	the felt and fades.

	Draw it under the seat tiles so the cards slip behind the player's tile.
	Positions are stage px from `anchor`; each card is placed by its bottom
	centre (see HeldCard in geometry.ts).
-->
<script module lang="ts">
	import type { HeldCard } from './geometry';

	/** A card lying on the felt, as seen on screen: squashed by the tilt (sy < sx). */
	export interface Lying extends HeldCard {
		sx: number;
		sy: number;
	}
	/** When, as a fraction of the pickup, the pair has landed, been lifted, carried and fanned. */
	export const PICK_PATH = { landed: 0.24, gripped: 0.32, arrived: 0.78, fanned: 0.9 };
</script>

<script lang="ts">
	import PCard from './PCard.svelte';
	import type { Pt } from './geometry';

	let {
		anchor,
		from,
		to,
		w,
		delay = 0,
		duration = 950,
		toss = false,
		ondone
	}: {
		anchor: Pt;
		/** The pair on the felt. */
		from: [Lying, Lying];
		/** The pair in hand. */
		to: [HeldCard, HeldCard];
		/** Width of a held card. */
		w: number;
		delay?: number;
		duration?: number;
		toss?: boolean;
		ondone?: () => void;
	} = $props();

	type Pose = { x: number; y: number; rot: number; sx: number; sy: number };
	const css = (p: Pose) =>
		`translate(${p.x}px, ${p.y}px) rotate(${p.rot}deg) scale(${p.sx}, ${p.sy})`;
	const held = (c: HeldCard): Pose => ({ ...c, sx: 1, sy: 1 });
	const mean = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
	const T = PICK_PATH;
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
	let cardEls = $state<HTMLElement[]>([]);
	$effect(() => {
		const opts: KeyframeAnimationOptions = { duration, delay, fill: 'both' };
		const anims = ([0, 1] as const).map((i) => cardEls[i]!.animate(cardFrames(i), opts));
		anims[1]!.onfinish = () => ondone?.();
		return () => anims.forEach((a) => a.cancel());
	});
</script>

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

<style>
	.pc {
		position: absolute;
		pointer-events: none !important;
		transform-origin: 50% 100%;
		filter: drop-shadow(0 3px 3px rgba(0, 0, 0, 0.45));
	}
</style>
