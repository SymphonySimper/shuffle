<script lang="ts" module>
	export const RISE_S = 0.28;
	export const SETTLE_S = 0.24;

	import type { ShuffleName as Name } from '../shuffles';
	import type { Pt } from './geometry';

	/** What the beam holding the deck follows; `cover` is what is drawn over its tip. */
	export interface ShuffleBeam {
		aim: () => Pt;
		cards: () => Element[];
		cover: () => Pt[][];
	}
	let last: Name | null = null;
</script>

<script lang="ts">
	import { gsap } from 'gsap';
	import { onMount } from 'svelte';
	import { HOLD, rest, SHUFFLES, type Deck, type ShuffleName } from '../shuffles';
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
		at: Pt;
		size?: number;
		lie?: number;
		hover?: Pt;
		zoom?: number;
		loop?: boolean;
		still?: boolean;
		seconds?: number;
		count?: number;
		only?: ShuffleName;
		onready?: (deck: ShuffleBeam) => void;
		onlook?: (x: number) => void;
		ondone?: () => void;
	} = $props();

	const W = 46;
	const H = W * 1.4;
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
			front: [],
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
			cards: () => (deck.track ? [deck.track] : [box!]),
			cover: () => {
				if (!deck.front.length) return [];
				const [bx, by, kx, ky] = ['x', 'y', 'scaleX', 'scaleY'].map(num) as number[];
				return deck.front.map((c) => {
					const [x, y, r, sx] = ['x', 'y', 'rotation', 'scaleX'].map(
						(p) => gsap.getProperty(c, p) as number
					) as number[];
					const cos = Math.cos((r * Math.PI) / 180);
					const sin = Math.sin((r * Math.PI) / 180);
					return [
						[-1, -1],
						[1, -1],
						[1, 1],
						[-1, 1]
					].map(([u, v]): Pt => {
						const px = (u! * W * sx) / 2;
						const py = (v! * H) / 2;
						return [bx + (x + px * cos - py * sin) * kx, by + (y + px * sin + py * cos) * ky];
					});
				});
			}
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
		pointer-events: none;
	}
	.card {
		position: absolute;
		width: 46px;
		margin: -32px 0 0 -23px;
		filter: drop-shadow(0 1px 1px rgba(10, 0, 18, 0.22));
		will-change: transform;
	}
</style>
