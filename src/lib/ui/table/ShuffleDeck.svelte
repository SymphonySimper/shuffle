<!--
	A deck the dealer's beam shuffles in the air (the moves are in ../shuffles.ts).
	On the table it plays one shuffle: the deck rises off the felt (lying flat,
	squashed, to standing), shuffles, and settles back down. On the wait screen
	it loops, a different shuffle each time. Stage coordinates; it reports
	where the beam should hold it, and its cards (which glow in the beam), via
	`onready`.
-->
<script lang="ts" module>
	/** Seconds a one-off shuffle adds round its moves: rising, and settling back. */
	export const RISE_S = 0.28;
	export const SETTLE_S = 0.24;

	import type { ShuffleName as Name } from '../shuffles';
	/** The last shuffle played, so the next one (even on the next deck) is a different one. */
	let last: Name | null = null;
</script>

<script lang="ts">
	import { gsap } from 'gsap';
	import { onMount } from 'svelte';
	import { HOLD, rest, SHUFFLES, type Deck, type ShuffleName } from '../shuffles';
	import type { Pt } from './geometry';
	import PCard from './PCard.svelte';

	let {
		at,
		size = 46,
		lie = 1,
		hover,
		zoom = 1,
		loop = false,
		still = false,
		seconds = 1.4,
		count = 8,
		only,
		onready,
		onlook,
		ondone
	}: {
		/** Where the deck sits (stage px). */
		at: Pt;
		/** Card width (stage px). */
		size?: number;
		/** How squashed it looks lying on the felt (1: not at all). */
		lie?: number;
		/** Where it is shuffled, up in the air (stage px; default: where it sits). */
		hover?: Pt;
		/** How much bigger it looks up there (brought closer). */
		zoom?: number;
		/** Keep shuffling (the wait screen) instead of shuffling once. */
		loop?: boolean;
		/** Don't shuffle at all (low effects). */
		still?: boolean;
		/** How long one shuffle's moves take, when shuffling once. */
		seconds?: number;
		count?: number;
		/** Play just this shuffle. */
		only?: ShuffleName;
		onready?: (deck: { aim: () => Pt; cards: () => Element[] }) => void;
		/** The shuffle is happening over towards this stage x (for the TV to lean). */
		onlook?: (x: number) => void;
		ondone?: () => void;
	} = $props();

	const W = 46;
	const els: HTMLElement[] = [];
	let box = $state<HTMLElement>();

	function pick(): ShuffleName {
		if (only) return only;
		const names = (Object.keys(SHUFFLES) as ShuffleName[]).filter((n) => n !== last);
		return (last = names[Math.floor(Math.random() * names.length)]!);
	}

	onMount(() => {
		const k = size / W;
		const deck: Deck = {
			els,
			order: els.map((_, i) => i),
			focus: { ...HOLD },
			track: null,
			look: (x) => onlook?.((gsap.getProperty(box!, 'x') as number) + x * k)
		};
		deck.order.forEach((e, i) => gsap.set(els[e]!, { x: 0, y: rest(i), zIndex: i }));
		gsap.set(box!, { x: at[0], y: at[1], scaleX: k, scaleY: k * lie, transformOrigin: '0 0' });
		const num = (p: string) => gsap.getProperty(box!, p) as number;
		onready?.({
			aim: () => {
				const t = deck.track;
				const [x, y] = t
					? [gsap.getProperty(t, 'x') as number, (gsap.getProperty(t, 'y') as number) - 30]
					: [deck.focus.x, deck.focus.y];
				return [num('x') + x * num('scaleX'), num('y') + y * num('scaleY')];
			},
			// one glow round the whole deck (eight glowing cards would pile up into a blob),
			// or round the one card the beam is flicking over
			cards: () => (deck.track ? [deck.track] : [box!])
		});

		let tl: gsap.core.Timeline | null = null;
		if (still) {
			if (!loop) ondone?.();
		} else if (loop) {
			const next = () => {
				tl = SHUFFLES[pick()](deck);
				tl.to({}, { duration: 0.45 }).call(next);
			};
			next();
		} else {
			const moves = SHUFFLES[pick()](deck);
			moves.timeScale(moves.duration() / seconds);
			tl = gsap
				.timeline({ onComplete: () => ondone?.() })
				.to(box!, {
					x: (hover ?? at)[0],
					y: (hover ?? at)[1],
					scaleX: k * zoom,
					scaleY: k * zoom,
					duration: RISE_S,
					ease: 'back.out(1.4)'
				})
				.add(moves)
				.to(box!, {
					x: at[0],
					y: at[1],
					scaleX: k,
					scaleY: k * lie,
					duration: SETTLE_S,
					ease: 'power2.in'
				});
		}
		return () => {
			tl?.kill();
			gsap.killTweensOf([...els, deck.focus, box]);
		};
	});
</script>

<div class="deck" bind:this={box} aria-hidden="true">
	{#each { length: count }, i (i)}
		<div class="card" bind:this={els[i]}><PCard card={null} w={W} /></div>
	{/each}
</div>

<style>
	.deck {
		position: absolute;
		left: 0;
		top: 0;
		pointer-events: none !important;
	}
	.card {
		position: absolute;
		width: 46px;
		margin: -32px 0 0 -23px;
		filter: drop-shadow(0 1px 1px rgba(10, 0, 18, 0.22));
		will-change: transform;
	}
</style>
