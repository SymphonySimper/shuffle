<!-- An opponent around the rail: avatar, nameplate, and state shown as visual cues only. -->
<script module lang="ts">
	/** A player's last move this street, shown as a badge on their tile's top corner. */
	export interface Move {
		kind: 'check' | 'call' | 'bet' | 'raise' | 'allIn' | 'fold';
		/** Their bet this street after the move. */
		amount: number;
	}
</script>

<script lang="ts">
	import { backOut } from 'svelte/easing';
	import { scale } from 'svelte/transition';
	import { quality } from '#lib/client/quality.svelte.ts';
	import Avatar from './Avatar.svelte';

	let {
		x,
		y,
		name,
		userId,
		photo,
		stack,
		acting = false,
		idle = false,
		folded = false,
		away = false,
		allIn = false,
		winner = false,
		move = null,
		side = 1,
		onclick
	}: {
		x: number;
		y: number;
		name: string;
		userId: string;
		photo: string | null;
		stack: number | null;
		acting?: boolean;
		idle?: boolean;
		folded?: boolean;
		away?: boolean;
		allIn?: boolean;
		winner?: boolean;
		move?: Move | null;
		/** Which side of the table they sit on (-1 left, 1 right): the badge goes on the inner corner. */
		side?: -1 | 1;
		onclick?: () => void;
	} = $props();
	const pop = (node: Element) =>
		scale(node, { duration: quality.low ? 0 : 260, start: 0.3, easing: backOut });
</script>

<button
	class="seat"
	class:acting
	class:folded
	class:away
	class:allin={allIn}
	class:winner
	style:left="{x}px"
	style:top="{y}px"
	{onclick}
	aria-label={name}
>
	<div class="tile">
		<div class="frame"><Avatar {name} {userId} {photo} /></div>
		{#if idle}<span class="zz">z z</span>{/if}
		{#if move}
			{#key move}
				<span
					class="move {move.kind}"
					class:inner-left={side === 1}
					in:pop
					aria-label={move.kind === 'fold' || move.kind === 'check'
						? move.kind
						: `${move.kind} ${move.amount}`}
				>
					{#if move.kind === 'check'}
						<svg
							viewBox="0 0 24 24"
							fill="none"
							stroke="#fff"
							stroke-width="3.4"
							stroke-linecap="round"
							stroke-linejoin="round"
						>
							<path d="M5 12l5 5 9-10" />
						</svg>
					{:else if move.kind === 'fold'}
						<svg
							viewBox="0 0 24 24"
							fill="none"
							stroke="#fff"
							stroke-width="3.4"
							stroke-linecap="round"
						>
							<path d="M6 6l12 12M18 6L6 18" />
						</svg>
					{:else if move.kind === 'allIn'}
						<svg viewBox="0 0 24 24" fill="#fff">
							<path
								d="M12 2c1 3.6 5.5 5.6 5.5 11a5.5 5.5 0 0 1-11 0c0-2.6 1.3-4.3 2.6-5.6.2 1.9 1 3 2.2 3.4C11 8.3 11 5.4 12 2z"
							/>
						</svg>
					{:else}
						{move.kind === 'call' ? '' : '↑'}{move.amount}
					{/if}
				</span>
			{/key}
		{/if}
	</div>
	<div class="plate">
		<span class="nm">{name}</span>{#if stack !== null}<span class="st">{stack}</span>{/if}
	</div>
</button>

<style>
	.seat {
		position: absolute;
		transform: translate(-50%, -50%);
		width: 118px;
		text-align: center;
		background: none;
		border: 0;
		padding: 0;
		color: inherit;
	}
	.tile {
		position: relative;
		width: 54px;
		height: 54px;
		margin: 0 auto;
		transition: transform 0.25s cubic-bezier(0.3, 1.4, 0.5, 1);
	}
	.frame {
		position: relative;
		z-index: 1;
		border-radius: 26%;
	}
	/* last move: on the tile's top corner, the side facing the table */
	.move {
		position: absolute;
		z-index: 2;
		top: -9px;
		right: -10px;
		min-width: 25px;
		height: 25px;
		padding: 0 6px;
		box-sizing: border-box;
		border-radius: 13px;
		display: grid;
		place-items: center;
		font: 14px/1 var(--font-chunky);
		color: #fff;
		box-shadow:
			0 2px 0 rgba(0, 0, 0, 0.35),
			0 0 0 2.5px rgba(20, 6, 26, 0.95);
	}
	.move.inner-left {
		right: auto;
		left: -10px;
	}
	.move svg {
		width: 14px;
		height: 14px;
	}
	.check {
		background: #6b7a8f;
	}
	.call {
		background: #2f6fe0;
	}
	.bet {
		background: #23b765;
	}
	.raise {
		background: #f08a1c;
	}
	.allIn {
		background: linear-gradient(#ff7a2a, #e0311c);
	}
	.fold {
		background: #c8364a;
	}
	.plate {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		margin-top: 5px;
		padding: 2px 8px 3px;
		max-width: 118px;
		border-radius: 9px;
		background: rgba(22, 8, 24, 0.9);
		color: #fff;
		font: 800 12px/1.2 var(--font-body);
		box-shadow: 0 2px 0 rgba(0, 0, 0, 0.35);
		white-space: nowrap;
	}
	.nm {
		overflow: hidden;
		text-overflow: ellipsis;
		max-width: 62px;
	}
	.st {
		color: #ffcf4a;
		font: 14px/1 var(--font-chunky);
	}
	.folded,
	.away {
		opacity: 0.55;
	}
	.folded .frame,
	.away .frame {
		filter: grayscale(1);
	}
	/* whoever is playing grows, so the table always shows whose turn it is */
	.seat.acting {
		z-index: 2;
	}
	.acting .tile {
		/* grows upwards, so the name below stays put */
		transform-origin: 50% 100%;
		transform: scale(1.3);
	}
	.acting .frame {
		box-shadow:
			0 0 0 3px #fff,
			0 0 0 6px rgba(255, 255, 255, 0.25),
			0 0 20px 6px rgba(255, 255, 255, 0.35);
		animation: pulse 1.4s ease-in-out infinite;
	}
	.allin .frame {
		box-shadow:
			0 0 0 2px #ff5a1e,
			0 0 18px 6px rgba(255, 110, 20, 0.6);
	}
	.winner .frame {
		box-shadow:
			0 0 0 3px #ffd23a,
			0 0 22px 8px rgba(255, 205, 60, 0.75);
	}
	.zz {
		position: absolute;
		right: -10px;
		top: -10px;
		z-index: 2;
		padding: 1px 6px;
		border-radius: 8px;
		background: #2a1f33;
		font: 12px var(--font-chunky);
		color: #c9b8ff;
	}
	@keyframes pulse {
		50% {
			transform: scale(1.06);
		}
	}
</style>
