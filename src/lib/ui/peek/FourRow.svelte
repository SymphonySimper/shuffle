<!--
	Someone else's four in a row, numbered 1 to 4 in the same order as yours:
	on your plate when your power picks them, or up in Telly's beam for
	everyone when someone else's power reaches them (and at the round's end). The cards come out of the seat and go back to it. A card being
	looked at or swapped lifts; for a swap, an arrow joins it to yours.
-->
<script lang="ts">
	import { cubicIn, cubicOut } from 'svelte/easing';
	import { quality } from '#lib/client/quality.svelte.ts';
	import type { Card } from '#lib/rules/client.ts';
	import { fadeIn, fadeOut, flipIn } from '../motion';
	import type { Pt } from '../table/geometry';
	import PCard from '../table/PCard.svelte';
	import { ROW_LIFT, type Row } from './geometry';
	import Total from './Total.svelte';

	let {
		row,
		from,
		name,
		label = null,
		labelY = 0,
		faces,
		lit = [],
		away = [],
		picked = null,
		pickable = false,
		arrowTo = null,
		total = null,
		onpick
	}: {
		row: Row;
		/** their seat: the cards come out of it and go back; none, they show where they are */
		from: Pt | null;
		name: string;
		label?: string | null;
		/** where the label's middle shows */
		labelY?: number;
		faces: (Card | null)[];
		/** being looked at or swapped */
		lit?: number[];
		/** up in the air: their place shows nothing */
		away?: number[];
		/** the one you picked, for a swap */
		picked?: number | null;
		pickable?: boolean;
		/** for a swap: the top of your card it goes to */
		arrowTo?: Pt | null;
		total?: { value: number; low: boolean } | null;
		onpick?: (slot: number) => void;
	} = $props();

	const id = $props.id();
	const h = $derived(row.w * 1.4);
	const on = (slot: number) => picked === slot || lit.includes(slot);

	/** out of the seat (and back into it), small to full size */
	function seat(node: Element, { slot, back }: { slot: number; back: boolean }) {
		if (!from)
			return back
				? {}
				: {
						duration: quality.low ? 0 : 180,
						easing: cubicOut,
						css: (t: number) =>
							`transform: translate(-50%, -50%) scale(${(0.9 + 0.1 * t).toFixed(3)}); opacity: ${t.toFixed(2)}`
					};
		const [x, y] = row.at[slot]!;
		const [dx, dy] = [from[0] - x, from[1] - y];
		return {
			delay: quality.low ? 0 : slot * 45,
			duration: quality.low ? 0 : back ? 220 : 300,
			easing: back ? cubicIn : cubicOut,
			css: (t: number) =>
				`transform: translate(-50%, -50%) translate(${(dx * (1 - t)).toFixed(1)}px, ${(dy * (1 - t)).toFixed(1)}px) scale(${(0.35 + 0.65 * t).toFixed(3)}); opacity: ${Math.min(1, t * 3).toFixed(2)}`
		};
	}

	/** with no seat, they go with whatever they're on */
	const numOut = (node: Element) => (from ? fadeOut(node) : {});

	const arrow = $derived.by(() => {
		if (picked === null || !arrowTo) return null;
		const [x0, y0] = row.at[picked]!;
		// from under its number to the top of yours
		const [sx, sy] = [x0, y0 + h / 2 + 26];
		const [ex, ey] = arrowTo;
		return `M${sx} ${sy} C ${sx} ${sy + 18}, ${ex} ${ey - 18}, ${ex} ${ey}`;
	});
</script>

<div class="row" class:calm={quality.low} style:--lift="{ROW_LIFT}px">
	{#if label}
		<p class="label" style:top="{labelY}px" in:fadeIn|global out:fadeOut|global={{ duration: 120 }}>
			{label}
		</p>
	{/if}
	{#each row.at as [x, y], slot (slot)}
		{@const face = faces[slot] ?? null}
		<div
			class="card"
			class:up={on(slot)}
			style:left="{x}px"
			style:top="{y}px"
			class:away={away.includes(slot)}
			in:seat|global={{ slot, back: false }}
			out:seat|global={{ slot, back: true }}
		>
			{#key face}
				<span class="turn" in:flipIn>
					{#if pickable}
						<button
							class="pick"
							aria-label="{name}'s card {slot + 1}"
							data-slot={slot}
							onclick={() => onpick?.(slot)}
						>
							<PCard card={face} w={row.w} win={on(slot)} />
						</button>
					{:else}
						<PCard card={face} w={row.w} win={on(slot)} />
					{/if}
				</span>
			{/key}
		</div>
		<span
			class="num"
			class:on={on(slot)}
			style:left="{x}px"
			style:top="{y + h / 2 + 13}px"
			in:fadeIn|global
			out:numOut|global
		>
			{slot + 1}
		</span>
	{/each}
	{#if total}
		<Total
			at={[(row.at[0]![0] + row.at[3]![0]) / 2, row.at[0]![1] + h / 2 + 44]}
			value={total.value}
			low={total.low}
		/>
	{/if}
	{#if arrow}
		<svg class="arrow" aria-hidden="true">
			<defs>
				<marker
					id="{id}-tip"
					viewBox="0 0 10 10"
					refX="5"
					refY="5"
					markerWidth="4"
					markerHeight="4"
					orient="auto-start-reverse"
				>
					<path class="tip" d="M0 0 10 5 0 10z" />
				</marker>
			</defs>
			<path d={arrow} marker-start="url(#{id}-tip)" marker-end="url(#{id}-tip)" />
		</svg>
	{/if}
</div>

<style>
	.row {
		position: absolute;
		inset: 0;
		z-index: 3;
		pointer-events: none;
	}
	.label {
		position: absolute;
		left: 50%;
		translate: -50% -50%;
		margin: 0;
		padding: 5px 14px;
		border-radius: 16px;
		background: rgba(18, 6, 26, 0.88);
		font: 12.5px/1.2 var(--font-chunky);
		letter-spacing: 1px;
		color: #ffe9b0;
		width: max-content;
		max-width: 340px;
		text-align: center;
	}
	.card {
		position: absolute;
		transform: translate(-50%, -50%);
		transition: translate 0.22s cubic-bezier(0.3, 1.4, 0.5, 1);
		filter: drop-shadow(0 4px 4px rgba(0, 0, 0, 0.4));
	}
	.up {
		translate: 0 calc(-1 * var(--lift));
	}
	.away {
		visibility: hidden;
	}
	.calm .card {
		transition: none;
	}
	.turn {
		display: block;
	}
	.pick {
		display: block;
		border: 0;
		background: none;
		pointer-events: auto;
		cursor: pointer;
		/* a bigger finger target than the card */
		margin: -8px;
		padding: 8px;
	}
	.num {
		position: absolute;
		translate: -50% -50%;
		width: 20px;
		height: 20px;
		border-radius: 50%;
		display: grid;
		place-items: center;
		font: 12px/1 var(--font-chunky);
		color: rgba(255, 246, 230, 0.85);
		background: rgba(18, 6, 26, 0.85);
		box-shadow: 0 0 0 1.5px rgba(255, 233, 176, 0.35);
		transition: scale 0.2s;
	}
	.num.on {
		color: #3a1d00;
		background: #ffcf4a;
		box-shadow: 0 0 10px rgba(255, 200, 60, 0.8);
		scale: 1.12;
	}
	.arrow {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		overflow: visible;
	}
	.arrow .tip {
		fill: #ffcf4a;
		stroke: none;
	}
	.arrow path {
		fill: none;
		stroke: #ffcf4a;
		stroke-width: 4;
		stroke-linecap: round;
		stroke-dasharray: 1 9;
	}
</style>
