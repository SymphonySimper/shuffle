<!--
	Poker's end of a hand, on the round-end screen every game shares
	(`RoundEnd`): the board on top, then everyone dealt in, the hands still in
	ranked best first, then the folds, each with their two cards. A hand that
	won uncontested stays face down; its player sees theirs and may tap to show
	it. A bust player votes too: Telly offers the loan once the next hand is
	under way.
-->
<script lang="ts" module>
	import type { Card } from '#lib/rules/client.ts';
	import type { RoundEndAction } from './RoundEnd.svelte';

	export type ShowdownRow = {
		userId: string;
		name: string;
		photo: string | null;
		/** null: face down */
		cards: Card[] | null;
		hand: string;
		won: number;
		/** null: folded */
		place: number | null;
		me: boolean;
		folded: boolean;
		/** your own hand, face up only to you: tap to show it to everyone */
		secret: boolean;
	};
	export type ShowdownAction = RoundEndAction;
</script>

<script lang="ts">
	import { quality } from '#lib/client/quality.svelte.ts';
	import PCard from './PCard.svelte';
	import RoundEnd, { type RoundEndVoter } from './RoundEnd.svelte';

	let {
		handNo,
		title,
		board,
		lit,
		rows,
		voters,
		action,
		dealAt,
		from = null,
		bubbles,
		onaction,
		onshow,
		onleave,
		seated,
		onemote = null
	}: {
		handNo: number;
		title: string;
		board: Card[];
		lit: Set<Card>;
		rows: ShowdownRow[];
		voters: RoundEndVoter[];
		action: ShowdownAction;
		dealAt: number | null;
		from?: [number, number] | null;
		bubbles: Map<string, { id: string; char: string }>;
		onaction: () => void;
		/** turns your face-down hand up for everyone */
		onshow: () => void;
		onleave: () => void;
		seated: boolean;
		onemote?: ((emote: string) => void) | null;
	} = $props();

	const split = $derived(rows.filter((r) => r.won > 0 && r.place === 1).length > 1);
	const byId = $derived(new Map(rows.map((r) => [r.userId, r])));
	let boardBox = $state(0);
	const boardW = (tight: boolean) =>
		Math.max(40, Math.min(tight ? 50 : 58, Math.floor(((boardBox || 300) - 4 * 7) / 5)));
</script>

<RoundEnd
	no={handNo}
	{title}
	label="Showdown"
	testid="showdown"
	rows={rows.map((r) => ({
		userId: r.userId,
		name: r.name,
		photo: r.photo,
		place: r.place,
		won: r.won > 0,
		takes: r.won > 0 ? `+${r.won}` : null,
		me: r.me,
		out: r.folded,
		note: r.secret ? 'Only you see these. Tap to show' : r.hand
	}))}
	{voters}
	{action}
	{dealAt}
	{from}
	{bubbles}
	{onaction}
	{onleave}
	{seated}
	{onemote}
>
	{#snippet top(tight)}
		{#if board.length}
			<div class="board" bind:clientWidth={boardBox}>
				{#each board as c (c)}
					<PCard card={c} w={boardW(tight)} win={lit.has(c)} lose={lit.size > 0 && !lit.has(c)} />
				{/each}
			</div>
		{/if}
		{#if split}<p class="split">SPLIT POT</p>{/if}
	{/snippet}
	{#snippet side(row, tight)}
		{@const r = byId.get(row.userId)!}
		{@const w = (tight ? 32 : 36) + (r.won > 0 ? 4 : 0)}
		{#snippet pair(cards: (Card | null)[])}
			{#each cards as c, ci (ci)}
				<span class="held">
					<PCard card={c} {w} win={r.won > 0 && !!c && lit.has(c)} />
				</span>
			{/each}
		{/snippet}
		{#if r.secret}
			<button
				class="pair secret"
				class:calm={quality.low}
				aria-label="Show your cards to everyone"
				onclick={onshow}
			>
				{@render pair(r.cards ?? [])}
			</button>
		{:else}
			<span class="pair">{@render pair(r.cards ?? [null, null])}</span>
		{/if}
	{/snippet}
</RoundEnd>

<style>
	.board {
		flex: none;
		display: flex;
		justify-content: center;
		gap: 7px;
		padding-top: 6px;
	}
	.split {
		flex: none;
		margin: 10px 0 0;
		text-align: center;
		font: 15px var(--font-chunky);
		letter-spacing: 1.5px;
		color: #ffcf4a;
		text-shadow: 0 2px 0 #a8650a;
	}
	.pair {
		flex: none;
		display: flex;
		padding-right: 2px;
	}
	/* your hand as only you see it: tap it to turn it up for everyone */
	.secret {
		position: relative;
		padding: 0;
		border: 0;
		background: none;
	}
	.secret::after {
		content: '';
		position: absolute;
		inset: -5px -6px;
		border-radius: 12px;
		border: 2px dashed rgba(255, 243, 214, 0.8);
		animation: beckon 1.4s ease-in-out infinite;
	}
	.secret.calm::after {
		animation: none;
	}
	@keyframes beckon {
		50% {
			opacity: 0.35;
		}
	}
	.held:first-child {
		transform: rotate(-5deg);
	}
	.held + .held {
		margin-left: -12px;
		transform: rotate(6deg) translateY(1px);
	}
</style>
