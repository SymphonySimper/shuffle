<script lang="ts">
	import { rankLabel, rankOf, suitOf, type Card } from '#lib/rules/client.ts';

	let {
		card = null,
		size = 'md',
		dim = false,
		glow = false
	}: { card?: Card | null; size?: 'sm' | 'md' | 'lg'; dim?: boolean; glow?: boolean } = $props();

	const SUIT = { c: '♣', d: '♦', h: '♥', s: '♠' } as const;
	const W = { sm: 30, md: 44, lg: 64 };
	const red = $derived(card !== null && (suitOf(card) === 'h' || suitOf(card) === 'd'));
</script>

<div
	class="card"
	class:back={card === null}
	class:dim
	class:glow
	style:width="{W[size]}px"
	style:height="{W[size] * 1.4}px"
	style:font-size="{W[size] * 0.36}px"
	style:color={red ? '#c8443a' : '#1a1310'}
>
	{#if card !== null}
		<span class="corner">{rankLabel(rankOf(card))}<br />{SUIT[suitOf(card)]}</span>
		<span class="pip" style:font-size="{W[size] * 0.6}px">{SUIT[suitOf(card)]}</span>
	{/if}
</div>

<style>
	.card {
		position: relative;
		flex: none;
		border-radius: 6px;
		background: #fbf6ea;
		box-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
		font-weight: 800;
		line-height: 0.95;
	}
	.back {
		background: repeating-linear-gradient(45deg, #8e2c25 0 4px, #a8392f 4px 8px), #8e2c25;
		border: 2px solid #f6ead2;
	}
	.dim {
		opacity: 0.45;
	}
	.glow {
		box-shadow:
			0 0 0 2px #ffd48a,
			0 0 14px rgba(255, 212, 138, 0.8);
	}
	.corner {
		position: absolute;
		top: 3px;
		left: 4px;
		text-align: center;
	}
	.pip {
		position: absolute;
		right: 6%;
		bottom: 4%;
		line-height: 1;
	}
</style>
