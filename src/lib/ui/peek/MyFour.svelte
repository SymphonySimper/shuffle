<!--
	Your four in Peek, face down in a row along the bottom of the table. An eye
	under a card means you've seen it (what it is is yours to remember); one
	you're being shown turns face up for a moment. When the card in play can
	go in, or a power reaches your cards, they take taps.
-->
<script lang="ts">
	import { quality } from '#lib/client/quality.svelte.ts';
	import type { Card } from '#lib/rules/client.ts';
	import Icon from '../kit/Icon.svelte';
	import { flipIn } from '../motion';
	import PCard from '../table/PCard.svelte';
	import { mineAt, mineRot, MINE_LIFT, MINE_W } from './geometry';
	import Total from './Total.svelte';

	let {
		known,
		faces,
		landed = 4,
		pickable = false,
		picked = null,
		lit = null,
		away = [],
		hint = null,
		total = null,
		onpick
	}: {
		/** which you've seen */
		known: boolean[];
		/** face up right now: a look, or the round's end */
		faces: (Card | null)[];
		/** how many have landed from the deal */
		landed?: number;
		pickable?: boolean;
		/** the one you chose first, for a swap */
		picked?: number | null;
		/** the one someone is looking at or swapping */
		lit?: number | null;
		/** up in the air: their place shows nothing */
		away?: number[];
		/** what to do, over the cards */
		hint?: string | null;
		/** at the round's end, once turned up */
		total?: { value: number; low: boolean } | null;
		onpick: (slot: number) => void;
	} = $props();
</script>

<div class="mine" class:calm={quality.low} style:--lift="{MINE_LIFT}px">
	{#if hint}<p class="hint" style:top="{mineAt(0)[1] - MINE_W * 0.7 - 34}px">{hint}</p>{/if}
	{#if total}
		<Total
			at={[mineAt(1.5)[0], mineAt(0)[1] - MINE_W * 0.7 - 18]}
			value={total.value}
			low={total.low}
		/>
	{/if}
	{#each [0, 1, 2, 3].slice(0, landed) as slot (slot)}
		{@const [x, y] = mineAt(slot)}
		<button
			class="card"
			class:pickable
			class:picked={picked === slot}
			class:lit={lit === slot}
			class:away={away.includes(slot)}
			style:left="{x}px"
			style:top="{y}px"
			style:rotate="{mineRot(slot)}deg"
			disabled={!pickable}
			aria-label="Your card {slot + 1}{known[slot] ? ', seen' : ''}"
			data-slot={slot}
			onclick={() => onpick(slot)}
		>
			{#key faces[slot] ?? null}
				<span class="turn" in:flipIn>
					<PCard card={faces[slot] ?? null} w={MINE_W} win={picked === slot || lit === slot} />
				</span>
			{/key}
			{#if known[slot] && faces[slot] == null}
				<span class="eye"><Icon name="watch" size={16} stroke={2.6} /></span>
			{/if}
		</button>
	{/each}
</div>

<style>
	.mine {
		position: absolute;
		inset: 0;
		/* over the seats (the one acting rises), and over your power's plate */
		z-index: 3;
		pointer-events: none;
	}
	.hint {
		position: absolute;
		left: 50%;
		translate: -50% 0;
		margin: 0;
		padding: 5px 14px;
		border-radius: 16px;
		background: rgba(18, 6, 26, 0.84);
		font: 12.5px/1.2 var(--font-chunky);
		letter-spacing: 1px;
		color: #ffe9b0;
		white-space: nowrap;
	}
	.card {
		position: absolute;
		padding: 0;
		border: 0;
		background: none;
		transform: translate(-50%, -50%);
		transition: translate 0.22s cubic-bezier(0.3, 1.4, 0.5, 1);
		filter: drop-shadow(0 4px 4px rgba(0, 0, 0, 0.4));
	}
	.turn {
		display: block;
	}
	.card:disabled {
		cursor: default;
	}
	.pickable {
		pointer-events: auto;
		cursor: pointer;
		translate: 0 -8px;
	}
	.pickable::after {
		content: '';
		position: absolute;
		inset: -4px;
		border-radius: 12px;
		border: 2px dashed rgba(255, 233, 176, 0.85);
		animation: beckon 1.4s ease-in-out infinite;
	}
	.calm .pickable::after {
		animation: none;
	}
	.picked,
	.lit {
		translate: 0 calc(-1 * var(--lift));
	}
	.away {
		visibility: hidden;
	}
	.eye {
		position: absolute;
		left: 50%;
		bottom: -12px;
		translate: -50% 0;
		width: 24px;
		height: 18px;
		border-radius: 9px;
		display: grid;
		place-items: center;
		color: #ffcf4a;
		background: rgba(18, 6, 26, 0.88);
	}
	@keyframes beckon {
		50% {
			opacity: 0.35;
		}
	}
</style>
