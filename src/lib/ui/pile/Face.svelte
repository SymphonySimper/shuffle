<!--
	A Pile-Up card, face up: cream card stock (like the poker cards) round a
	panel in the card's colour, its colour's shape faint behind a big number or
	drawn icon, the corners repeated top left and bottom right. Wild cards are
	plum with the four colours' shapes. Everything is sized from `w`.
-->
<script lang="ts" module>
	import type { CardKind, Color } from '#lib/rules/client.ts';
	import type { IconName } from '../kit/Icon.svelte';

	const ICONS: Partial<Record<CardKind, IconName>> = {
		skip: 'skipCard',
		reverse: 'reverse',
		skipAll: 'skipAll',
		dump: 'dump'
	};
	export const SWATCH: Record<Color, string> = {
		red: '#e8364b',
		gold: '#ffb21e',
		green: '#17a35e',
		blue: '#2f6fe0'
	};
</script>

<script lang="ts">
	import { cardOf, COLORS } from '#lib/rules/client.ts';
	import Icon from '../kit/Icon.svelte';
	import Shape from './Shape.svelte';

	let {
		card,
		w = 64
	}: { card: number | { kind: CardKind; color: Color | null; n: number }; w?: number } = $props();

	const c = $derived(typeof card === 'number' ? cardOf(card) : card);
	const icon = $derived(ICONS[c.kind]);
	const plus = $derived(c.kind === 'draw' || c.kind === 'wildDraw' ? `+${c.n}` : null);
	const corner = $derived(
		plus ?? (c.kind === 'number' ? String(c.n) : c.kind === 'wild' ? 'W' : null)
	);
	/** 7 swaps and 0 passes: a little sign by the number */
	const extra = $derived<IconName | null>(
		c.kind === 'number' && c.n === 7 ? 'swap' : c.kind === 'number' && c.n === 0 ? 'pass' : null
	);
</script>

<div class="card {c.color ?? 'wild'}" style:--w="{w}px">
	<div class="panel">
		{#if c.color}
			<span class="ghost"><Shape color={c.color} size="100%" /></span>
		{/if}
		{#if c.kind === 'wild'}
			<span class="pin">{@render pinwheel()}</span>
		{:else if c.kind === 'spin'}
			<span class="wheel"><b></b></span>
		{:else if c.kind === 'wildDraw'}
			<span class="pin small">{@render pinwheel()}</span>
			<b class="big plus low">{plus}</b>
		{:else if plus}
			<b class="big plus">{plus}</b>
		{:else if icon}
			<b class="big"><Icon name={icon} size={w * 0.42} stroke={2.6} /></b>
		{:else}
			<b class="big">{c.n}</b>
		{/if}
		{#each ['tl', 'br'] as at (at)}
			<span class="cn {at}">
				{#if corner}{corner}{:else if icon}<Icon
						name={icon}
						size={w * 0.16}
						stroke={3}
					/>{:else}<Icon name="pass" size={w * 0.16} stroke={3} />{/if}
				{#if extra}<Icon name={extra} size={w * 0.16} stroke={3} />{:else if c.color}<Shape
						color={c.color}
						size="0.62em"
					/>{/if}
			</span>
		{/each}
	</div>
</div>

{#snippet pinwheel()}
	{#each COLORS as k (k)}
		<span class="petal {k}"><Shape color={k} size="100%" /></span>
	{/each}
{/snippet}

<style>
	.card {
		width: var(--w);
		height: calc(var(--w) * 1.42);
		font-size: var(--w);
		border-radius: 0.15em;
		padding: 0.055em;
		background: linear-gradient(170deg, #fffdf6, #efe2c8);
		box-shadow:
			0 1px 0 #b8a580,
			0 0.08em 0.14em rgba(0, 0, 0, 0.45);
	}
	.panel {
		position: relative;
		width: 100%;
		height: 100%;
		border-radius: 0.11em;
		overflow: hidden;
		color: #fff;
		--lip: rgba(0, 0, 0, 0.35);
	}
	.panel::before {
		content: '';
		position: absolute;
		inset: 0;
		z-index: 2;
		pointer-events: none;
		background: linear-gradient(125deg, rgba(255, 255, 255, 0.28), rgba(255, 255, 255, 0) 38%);
	}
	.red .panel {
		background: linear-gradient(165deg, #ff6b78, #d0213a);
		--lip: #7d1020;
	}
	.gold .panel {
		background: linear-gradient(165deg, #ffe066, #ffb21e);
		--lip: #a8650a;
		color: #3a1d00;
	}
	.green .panel {
		background: linear-gradient(165deg, #43dc90, #129252);
		--lip: #0c5a33;
	}
	.blue .panel {
		background: linear-gradient(165deg, #62b0ff, #2a62d8);
		--lip: #163a8a;
	}
	.wild .panel {
		background: radial-gradient(circle at 50% 45%, #4a1a5e, #1c0828 75%);
		box-shadow: inset 0 0 0 0.025em rgba(255, 207, 74, 0.55);
		--lip: #000;
	}
	.ghost {
		position: absolute;
		left: 50%;
		top: 50%;
		width: 0.95em;
		height: 0.95em;
		transform: translate(-50%, -50%);
		opacity: 0.2;
	}
	.big {
		position: absolute;
		z-index: 1;
		left: 0;
		right: 0;
		top: 50%;
		display: flex;
		justify-content: center;
		transform: translateY(-52%);
		font: 0.62em/1 var(--font-chunky);
		text-shadow: 0 0.05em 0 var(--lip);
		filter: drop-shadow(0 0.03em 0 var(--lip));
	}
	.big.plus {
		font-size: 0.5em;
		filter: none;
	}
	.big.low {
		top: 66%;
		font-size: 0.42em;
		color: #ffcf4a;
		text-shadow: 0 0.05em 0 #a8650a;
	}
	.cn {
		position: absolute;
		z-index: 1;
		display: flex;
		align-items: center;
		gap: 0.02em;
		font: 0.2em/1 var(--font-chunky);
	}
	.cn.tl {
		left: 0.5em;
		top: 0.45em;
	}
	.cn.br {
		right: 0.5em;
		bottom: 0.45em;
		transform: rotate(180deg);
	}
	.pin {
		position: absolute;
		left: 50%;
		top: 50%;
		width: 0.72em;
		height: 0.72em;
		transform: translate(-50%, -50%);
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.04em;
	}
	.pin.small {
		top: 0.5em;
		width: 0.36em;
		height: 0.36em;
	}
	.petal {
		filter: drop-shadow(0 0 0.012em #fffdf6) drop-shadow(0 0 0.012em #fffdf6);
	}
	.petal.red {
		color: #d0213a;
	}
	.petal.gold {
		color: #ffb21e;
	}
	.petal.green {
		color: #129252;
	}
	.petal.blue {
		color: #2a62d8;
	}
	.wheel {
		position: absolute;
		left: 50%;
		top: 50%;
		width: 0.62em;
		height: 0.62em;
		border-radius: 50%;
		transform: translate(-50%, -50%);
		background: conic-gradient(#d0213a 0 25%, #ffb21e 0 50%, #129252 0 75%, #2a62d8 0);
		box-shadow:
			0 0 0 0.03em #fffdf6,
			0 0.04em 0 0.03em #000;
	}
	.wheel::after {
		content: '';
		position: absolute;
		left: 50%;
		top: 50%;
		width: 0.14em;
		height: 0.14em;
		border-radius: 50%;
		transform: translate(-50%, -50%);
		background: #fffdf6;
	}
	.wheel b {
		position: absolute;
		left: 50%;
		top: -0.11em;
		transform: translateX(-50%);
		border: 0.07em solid transparent;
		border-top: 0.12em solid #fffdf6;
	}
</style>
