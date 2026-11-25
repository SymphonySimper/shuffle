<!--
	What lies on the felt in Pile-Up: the draw pile under Telly, the discard
	pile in the middle (thrown on any old how, glowing in the colour to match),
	the dotted ring that shows which way play goes, a pile-up's running total,
	and the cards a spin flipped. Placed in felt coordinates, inside table/Felt.
	A card Telly's beam is still carrying in (`hidden`) isn't on the pile yet.
-->
<script lang="ts">
	import { quality } from '#lib/client/quality.svelte.ts';
	import type { Color } from '#lib/rules/client.ts';
	import PCard from '../table/PCard.svelte';
	import Face, { SWATCH } from './Face.svelte';
	import {
		DISCARD_AT,
		DRAW_AT,
		DRAW_W,
		FLIPS_AT,
		messy,
		PENDING_AT,
		PILE_CARD_W,
		RING
	} from './geometry';

	let {
		top,
		under,
		color,
		direction,
		drawCount,
		pending,
		flips = null,
		hidden = new Set()
	}: {
		top: number | null;
		under: number[];
		color: Color | null;
		direction: 1 | -1;
		drawCount: number;
		pending: number;
		/** the cards a spin just flipped */
		flips?: { cards: number[]; color: Color } | null;
		/** cards still on their way to the pile */
		hidden?: Set<number>;
	} = $props();

	const ring = $derived(color ? SWATCH[color] : '#f6ead2');
	const pile = $derived([...under, ...(top === null ? [] : [top])].filter((c) => !hidden.has(c)));
	const chevrons = [30, 150, 210, 330].map((deg) => {
		const a = (deg * Math.PI) / 180;
		const [cx, cy] = RING.c;
		const x = cx + RING.rx * Math.cos(a);
		const y = cy + RING.ry * Math.sin(a);
		const along = (Math.atan2(RING.ry * Math.cos(a), -RING.rx * Math.sin(a)) * 180) / Math.PI;
		return { x, y, along };
	});
</script>

<svg
	class="ring"
	class:calm={quality.low}
	width="320"
	height="560"
	viewBox="0 0 320 560"
	style:color={ring}
	aria-hidden="true"
>
	<ellipse
		cx={RING.c[0]}
		cy={RING.c[1]}
		rx={RING.rx}
		ry={RING.ry}
		fill="none"
		stroke="currentColor"
		stroke-width="3"
		stroke-dasharray="2 13"
		stroke-linecap="round"
	/>
	{#each chevrons as c, i (i)}
		<path
			d="M-7 -8 L6 0 L-7 8"
			transform="translate({c.x} {c.y}) rotate({c.along + (direction > 0 ? 0 : 180)}) scale(1.3)"
			fill="none"
			stroke="currentColor"
			stroke-width="4"
			stroke-linecap="round"
			stroke-linejoin="round"
		/>
	{/each}
</svg>

<div
	class="glow"
	style:left="{DISCARD_AT[0]}px"
	style:top="{DISCARD_AT[1]}px"
	style:--glow={color ? SWATCH[color] : 'rgba(255, 255, 255, 0.5)'}
></div>

{#each [0, 1, 2, 3].slice(0, Math.min(4, Math.ceil(drawCount / 20) + (drawCount ? 1 : 0))) as i (i)}
	<PCard
		card={null}
		w={DRAW_W}
		u={DRAW_AT[0] + i * 2}
		v={DRAW_AT[1] - i * 3}
		rot={i * 3}
		tag="deck"
	/>
{/each}

{#each pile as c, i (c)}
	{@const m = messy(c)}
	<div
		class="placed"
		class:top={i === pile.length - 1}
		data-tag={i === pile.length - 1 ? 'top' : undefined}
		style:left="{DISCARD_AT[0] + m.du}px"
		style:top="{DISCARD_AT[1] + m.dv}px"
		style:transform="translate(-50%, -50%) rotate({m.rot}deg)"
	>
		<Face card={c} w={PILE_CARD_W} />
	</div>
{/each}

{#if flips}
	{@const n = flips.cards.length}
	{@const step = Math.min(30, 240 / Math.max(1, n))}
	{#each flips.cards as c, i (c)}
		{@const hit = i === n - 1 && c !== undefined}
		<div
			class="placed flip"
			class:hit
			style:left="{FLIPS_AT[0] + (i - (n - 1) / 2) * step}px"
			style:top="{FLIPS_AT[1]}px"
			style:transform="translate(-50%, -50%) rotate({i % 2 ? 4 : -4}deg)"
			style:--glow={SWATCH[flips.color]}
		>
			<Face card={c} w={40} />
		</div>
	{/each}
{/if}

{#if pending > 0}
	{#key pending}
		<div class="pending" style:left="{PENDING_AT[0]}px" style:top="{PENDING_AT[1]}px">
			+{pending}
		</div>
	{/key}
{/if}

<style>
	.ring {
		position: absolute;
		left: 0;
		top: 0;
		opacity: 0.55;
		transition: color 0.5s ease;
	}
	.ring.calm {
		transition: none;
	}
	.glow {
		position: absolute;
		width: 240px;
		height: 240px;
		margin: -120px 0 0 -120px;
		border-radius: 50%;
		background: radial-gradient(circle, var(--glow), transparent 68%);
		opacity: 0.45;
		transition: opacity 0.5s ease;
	}
	.placed {
		position: absolute;
	}
	.flip {
		opacity: 0.85;
	}
	.flip.hit {
		opacity: 1;
		border-radius: 7px;
		box-shadow: 0 0 0 3px var(--glow);
	}
	.pending {
		position: absolute;
		transform: translate(-50%, -50%);
		font: 58px/1 var(--font-chunky);
		letter-spacing: 2px;
		color: #ff7a5a;
		text-shadow:
			0 0 22px rgba(255, 80, 60, 0.8),
			0 3px 0 #7d1020;
	}
</style>
