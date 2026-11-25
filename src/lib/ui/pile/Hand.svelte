<!--
	Your Pile-Up hand, fanned along the bottom of the stage. On your turn the
	cards you can play stand up and the rest dim. Tap one to lift it, then tap
	it again or flick it up to play it. With a mouse, the cards under it grow
	like the macOS Dock (magnify.ts).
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
	import Face, { SWATCH } from './Face.svelte';
	import Shape from './Shape.svelte';
	import { STAGE_W } from '../table/geometry';
	import { fan, HAND_CARD_W, HAND_Y } from './geometry';
	import { magnify } from './magnify';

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
	/** the card you lifted, while it's still in your hand */
	const picked = $derived(selected !== null && hand.includes(selected) ? selected : null);

	/** a mouse, not a finger: only then do the cards follow the pointer */
	const mouse =
		typeof matchMedia === 'function' && matchMedia('(hover: hover) and (pointer: fine)').matches;
	/** the pointer's x on the stage while it's over the hand */
	let at = $state<number | null>(null);
	/** a zero-height strip the width of the stage, for reading where the stage is on screen */
	let ruler = $state<HTMLElement>();
	const mags = $derived(
		magnify(
			spots.map((s) => s.x),
			HAND_CARD_W,
			mouse && !quality.low ? at : null
		)
	);
	function hover(e: PointerEvent) {
		if (!mouse || !ruler || e.pointerType !== 'mouse') return;
		const r = ruler.getBoundingClientRect();
		const k = r.width / STAGE_W;
		const x = (e.clientX - r.left) / k;
		const y = (e.clientY - r.top) / k;
		const first = spots[0]?.x ?? 0;
		const last = spots.at(-1)?.x ?? 0;
		const over =
			y > HAND_Y - HAND_CARD_W * 1.42 * 1.6 &&
			y < HAND_Y + 12 &&
			x > first - HAND_CARD_W &&
			x < last + HAND_CARD_W;
		at = over ? x : null;
	}

	let press: { card: number; y: number; flicked: boolean } | null = null;
	function down(e: PointerEvent, card: number) {
		press = { card, y: e.clientY, flicked: false };
	}
	function move(e: PointerEvent) {
		hover(e);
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

<svelte:window onpointermove={move} onblur={() => (at = null)} />
<svelte:document onpointerleave={() => (at = null)} />

<span class="ruler" bind:this={ruler} style:width="{STAGE_W}px"></span>

{#if picked !== null}
	{@const c = cardOf(picked)}
	<!-- the card you lifted, by name, where the hint goes -->
	<div class="hint" style:top="{HAND_Y - HAND_CARD_W * 1.42 - 52}px" aria-live="polite">
		{#if c.color}<span class="shape" style:color={SWATCH[c.color]}>
				<Shape color={c.color} size="13px" />
			</span>{/if}{nameOf(picked).toUpperCase()}
	</div>
{:else if hint}
	<div class="hint" style:top="{HAND_Y - HAND_CARD_W * 1.42 - 52}px" in:fadeIn out:fadeOut>
		<span class="up"><Icon name="up" size={14} stroke={2.6} /></span>{hint}
	</div>
{/if}

{#each sorted as card, i (card)}
	{@const s = spots[i]!}
	{@const lift = selected === card ? 30 : turn && ok.has(card) ? 14 : 0}
	{@const m = mags[i]!}
	<button
		class="card"
		class:ok={turn && ok.has(card)}
		class:dim={turn && !ok.has(card)}
		class:picked={selected === card}
		class:calm={quality.low}
		class:mag={at !== null}
		style:width="{HAND_CARD_W}px"
		style:z-index={m.near > 0.2 ? Math.round(10 + m.near * 40) : undefined}
		style:transform="translate(calc({s.x + m.dx}px - 50%), calc({s.y - lift - m.rise}px - 100%))
		rotate({s.rot * (1 - m.near)}deg) scale({m.scale})"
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
	/* following the mouse: quick and smooth, no bounce */
	.card.mag {
		transition:
			transform 0.14s ease-out,
			opacity 0.2s;
	}
	.card.calm {
		transition: none;
	}
	.ruler {
		position: absolute;
		left: 0;
		top: 0;
		height: 0;
		pointer-events: none;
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
	.up,
	.shape {
		display: flex;
		color: #ffcf4a;
	}
</style>
