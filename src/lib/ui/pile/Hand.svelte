<!--
	Your Pile-Up hand, fanned along the bottom of the stage. On your turn the
	cards you can play stand up and the rest dim. Tap one to lift it, then tap
	it again or flick it up to play it.
-->
<script lang="ts" module>
	import { cardOf, COLORS } from '#lib/rules/client.ts';

	const KINDS = [
		'number',
		'skip',
		'reverse',
		'skipAll',
		'dump',
		'draw',
		'wild',
		'wildDraw',
		'spin'
	];
	/** By colour, then what kind of card, then number: wilds at the end. */
	const SAY: Record<string, string> = {
		skip: 'skip',
		reverse: 'turn back',
		skipAll: 'skip all',
		dump: 'dump',
		draw: 'draw',
		wild: 'wild',
		wildDraw: 'wild draw',
		spin: 'spin'
	};
	/** "red 7", "blue draw 4", "wild draw 10" */
	export function nameOf(id: number): string {
		const c = cardOf(id);
		const what = c.kind === 'number' ? String(c.n) : SAY[c.kind]!;
		const n = c.kind === 'draw' || c.kind === 'wildDraw' ? ` ${c.n}` : '';
		return [c.color, what].filter(Boolean).join(' ') + n;
	}
	export const sortHand = (hand: number[]) =>
		[...hand].sort((a, b) => {
			const x = cardOf(a);
			const y = cardOf(b);
			const cx = x.color ? COLORS.indexOf(x.color) : 9;
			const cy = y.color ? COLORS.indexOf(y.color) : 9;
			return cx - cy || KINDS.indexOf(x.kind) - KINDS.indexOf(y.kind) || x.n - y.n || a - b;
		});
</script>

<script lang="ts">
	import { quality } from '#lib/client/quality.svelte.ts';
	import Icon from '../kit/Icon.svelte';
	import { fadeIn, fadeOut } from '../motion';
	import Face from './Face.svelte';
	import { fan, HAND_CARD_W, HAND_Y } from './geometry';

	let {
		hand,
		playable,
		turn,
		selected = $bindable(null),
		hint = null,
		onplay
	}: {
		hand: number[];
		/** what you may play right now (empty when it isn't your turn) */
		playable: number[];
		turn: boolean;
		selected?: number | null;
		hint?: string | null;
		onplay: (card: number) => void;
	} = $props();

	const sorted = $derived(sortHand(hand));
	const spots = $derived(fan(sorted.length));
	const ok = $derived(new Set(playable));

	let press: { card: number; y: number; flicked: boolean } | null = null;
	function down(e: PointerEvent, card: number) {
		press = { card, y: e.clientY, flicked: false };
	}
	function move(e: PointerEvent) {
		if (!press || press.flicked || !ok.has(press.card)) return;
		if (press.y - e.clientY > 36) {
			press.flicked = true;
			selected = null;
			onplay(press.card);
		}
	}
	function tap(card: number) {
		if (press?.flicked) return void (press = null);
		press = null;
		if (!ok.has(card)) return;
		if (selected === card) {
			selected = null;
			onplay(card);
		} else selected = card;
	}
</script>

<svelte:window onpointermove={move} />

{#if hint}
	<div class="hint" style:top="{HAND_Y - HAND_CARD_W * 1.42 - 52}px" in:fadeIn out:fadeOut>
		<span class="up"><Icon name="up" size={14} stroke={2.6} /></span>{hint}
	</div>
{/if}

{#each sorted as card, i (card)}
	{@const s = spots[i]!}
	{@const lift = selected === card ? 30 : turn && ok.has(card) ? 14 : 0}
	<button
		class="card"
		class:ok={turn && ok.has(card)}
		class:dim={turn && !ok.has(card)}
		class:picked={selected === card}
		class:calm={quality.low}
		style:width="{HAND_CARD_W}px"
		style:transform="translate(calc({s.x}px - 50%), calc({s.y - lift}px - 100%)) rotate({s.rot}deg)"
		aria-label={nameOf(card)}
		data-card={card}
		data-rot={s.rot}
		onpointerdown={(e) => down(e, card)}
		onclick={() => tap(card)}
	>
		<Face {card} w={HAND_CARD_W} />
	</button>
{/each}

<style>
	.card {
		position: absolute;
		left: 0;
		top: 0;
		padding: 0;
		border-radius: 10px;
		transform-origin: 50% 100%;
		touch-action: none;
		pointer-events: auto;
		transition:
			transform 0.2s cubic-bezier(0.3, 1.4, 0.5, 1),
			opacity 0.2s;
	}
	.card.calm {
		transition: none;
	}
	.card.dim::after {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: inherit;
		background: rgba(20, 6, 26, 0.5);
	}
	.card.ok {
		box-shadow:
			0 0 0 2.5px #fff,
			0 0 18px 5px rgba(255, 255, 255, 0.4);
	}
	.card.picked {
		box-shadow:
			0 0 0 3px #ffcf4a,
			0 0 22px 6px rgba(255, 200, 60, 0.6);
	}
	.hint {
		position: absolute;
		left: 50%;
		transform: translateX(-50%);
		z-index: 5;
		display: flex;
		align-items: center;
		gap: 7px;
		padding: 7px 14px 6px;
		border-radius: 15px;
		white-space: nowrap;
		color: #f6ead2;
		background: rgba(22, 8, 24, 0.82);
		font: 13px/1 var(--font-chunky);
		letter-spacing: 1px;
	}
	.up {
		display: flex;
		color: #ffcf4a;
	}
</style>
