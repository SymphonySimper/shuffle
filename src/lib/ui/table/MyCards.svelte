<!--
	Your two cards, in your hand at the bottom of the table. Hold them to peek
	(they flip up toward you; the page darkens round them, see `peeking`), flick
	them up to fold: they spring back while `ask` checks you mean it. Until you
	have flicked once, a hint says so on your turn.
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import { readStored, writeStored } from '#lib/client/stored.ts';
	import { play } from '#lib/client/sound.svelte.ts';
	import type { Card } from '#lib/rules/client.ts';
	import Icon from '../kit/Icon.svelte';
	import { fadeIn, fadeOut } from '../motion';
	import { HAND, HAND_FAN, HAND_W, MY_CARDS, project, type Pt } from './geometry';
	import PCard from './PCard.svelte';

	let {
		hole,
		hand,
		held,
		shown,
		hidden,
		canFold,
		hint,
		rise = 0,
		lit,
		scale,
		toScreen,
		ask,
		onfold,
		peeking = $bindable(false),
		peekAt = $bindable([0, 0])
	}: {
		hole: Card[];
		/** the hand number: a new hand brings the cards back after a flick */
		hand: number;
		/** picked up after the deal (they lie on the felt until then) */
		held: boolean;
		/** turned face up for everyone */
		shown: boolean;
		/** on show in the showdown instead */
		hidden: boolean;
		/** your turn: a flick folds */
		canFold: boolean;
		/** room for the fold hint */
		hint: boolean;
		/** raised this far (stage px) to float over the bet sheet's top edge */
		rise?: number;
		lit: (c: Card) => 'win' | 'lose' | null;
		scale: number;
		toScreen: (p: Pt) => Pt;
		/** after a flick: do you really fold? */
		ask: () => Promise<boolean>;
		/** Fold. Rejects if the fold doesn't go through, and the cards come back. */
		onfold: () => Promise<unknown>;
		/** you're holding them up to look: the page darkens round `peekAt` (screen px) */
		peeking?: boolean;
		peekAt?: Pt;
	} = $props();

	const [x, y] = HAND;
	const FLICK_KEY = 'shuffle:flick-fold';
	let knowsFlick = $state(readStored(FLICK_KEY) === '1');
	let fling: { y0: number; t0: number; peek: ReturnType<typeof setTimeout> } | null = null;
	let flingAt = $state<Pt>([0, 0]);
	let dragging = $state(false);
	let flung = $state(false);

	$effect(() => {
		void hand;
		untrack(() => {
			flung = false;
			flingAt = [0, 0];
		});
	});

	function down(e: PointerEvent) {
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		peekAt = toScreen([x, y - 40 - rise]);
		const peek = setTimeout(() => {
			peeking = true;
			play('peek', { volume: 0.3 });
		}, 90);
		fling = { y0: e.clientY, t0: performance.now(), peek };
	}
	function move(e: PointerEvent) {
		if (!fling) return;
		const dy = e.clientY - fling.y0;
		if (dy > -8) return;
		clearTimeout(fling.peek);
		peeking = false;
		dragging = true;
		flingAt = [0, dy / scale];
	}
	async function up(e: PointerEvent) {
		if (!fling) return;
		clearTimeout(fling.peek);
		const dy = e.clientY - fling.y0;
		const speed = dy / Math.max(1, performance.now() - fling.t0);
		fling = null;
		peeking = false;
		dragging = false;
		const flick = dy < -70 * scale || (dy < -24 && speed < -0.45);
		flingAt = [0, 0];
		if (!flick || !canFold) return;
		knowsFlick = true;
		writeStored(FLICK_KEY, '1');
		if (!(await ask()) || !canFold) return;
		const [fx, fy] = project(...MY_CARDS);
		flingAt = [fx - x, fy - (y - 50) + rise];
		flung = true;
		onfold().catch(() => {
			flung = false;
			flingAt = [0, 0];
		});
	}
</script>

{#if held}
	<div
		class="mine"
		class:peek={peeking}
		class:shown
		class:hidden
		class:dragging
		class:flung
		style:translate="{flingAt[0]}px {flingAt[1] - rise}px"
		style:left="{x}px"
		style:top="{y}px"
	>
		{#each hole as c, i (c)}
			{@const f = HAND_FAN[i]!}
			<div
				class="hold"
				style:width="{HAND_W}px"
				style:height="{HAND_W * 1.4}px"
				style:--hand-w="{HAND_W}px"
				style:margin="{-HAND_W * 1.4}px 0 0 {-HAND_W / 2}px"
				style:transform="translate({f.x}px, {f.y}px) rotate({f.rot}deg)"
			>
				<div class="c">
					<div class="side"><PCard card={null} w={HAND_W} /></div>
					<div class="side front">
						<PCard card={c} w={HAND_W} win={lit(c) === 'win'} lose={lit(c) === 'lose'} />
					</div>
				</div>
			</div>
		{/each}
	</div>
{/if}
{#if canFold && hint && !knowsFlick}
	<div class="hint" style:left="{x - 80}px" style:top="{y - 36 - rise}px" in:fadeIn out:fadeOut>
		<span class="up"><Icon name="up" size={14} stroke={2.6} /></span>FLICK CARDS UP TO FOLD
	</div>
{/if}
<div
	class="zone"
	role="button"
	tabindex="-1"
	aria-label="Hold to see your cards"
	style:left="{x - 72}px"
	style:top="{y - 86 - rise}px"
	onpointerdown={down}
	onpointermove={move}
	onpointerup={up}
	onpointercancel={up}
	oncontextmenu={(e) => e.preventDefault()}
></div>

<style>
	.mine {
		position: absolute;
		z-index: 3;
		width: 0;
		height: 0;
		transition:
			transform 0.14s ease-out 0.08s,
			opacity 0.3s,
			translate 0.3s cubic-bezier(0.3, 1.4, 0.5, 1);
	}
	.dragging {
		transition: none;
	}
	.flung {
		opacity: 0;
		transition:
			translate 0.28s cubic-bezier(0.3, 0.6, 0.5, 1),
			opacity 0.2s ease-in 0.12s;
	}
	.hidden {
		opacity: 0;
	}
	.peek {
		transform: translateY(-30px);
		transition: transform 0.12s ease-out;
	}
	.hold {
		position: absolute;
		left: 0;
		top: 0;
		transform-origin: 50% 100%;
		perspective: 500px;
	}
	.c {
		position: absolute;
		inset: 0;
		transform-style: preserve-3d;
		transition: transform 0.12s cubic-bezier(0.4, 0, 0.6, 1);
	}
	.peek .c {
		transition-duration: 0.16s;
		transition-delay: 0.03s;
	}
	/* the shadow is painted with each card, not a filter: a filter is
	   redrawn, blur and all, every frame anything moves near your hand */
	.side {
		position: absolute;
		inset: 0;
		backface-visibility: hidden;
		border-radius: calc(var(--hand-w) * 0.14);
		box-shadow: 0 6px 8px rgba(0, 0, 0, 0.5);
	}
	.front {
		transform: rotateY(180deg);
	}
	.peek .c,
	.shown .c {
		transform: rotateY(180deg);
	}
	.peek .front {
		filter: brightness(0.9) sepia(0.12);
	}
	.hint {
		position: absolute;
		transform: translate(-100%, -50%);
		display: flex;
		align-items: center;
		gap: 5px;
		padding: 6px 10px 6px 8px;
		border-radius: 12px;
		background: rgba(24, 8, 30, 0.88);
		font: 800 11px/1 var(--font-body);
		letter-spacing: 0.5px;
		color: rgba(255, 246, 230, 0.85);
		white-space: nowrap;
	}
	.up {
		display: grid;
		color: #ff8a96;
	}
	.zone {
		position: absolute;
		width: 132px;
		height: 120px;
		outline: none;
		touch-action: none;
		pointer-events: auto;
	}
</style>
