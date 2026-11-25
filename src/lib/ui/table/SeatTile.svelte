<script module lang="ts">
	export interface Move {
		kind: 'check' | 'call' | 'bet' | 'raise' | 'allIn' | 'fold';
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
		lean = null,
		hop = false,
		delay = 0,
		winner = false,
		ready = false,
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
		/** Leaning in to watch someone who is all in: offset in px and tilt in degrees. */
		lean?: { x: number; y: number; r: number } | null;
		/** Jump first, the moment someone goes all in. */
		hop?: boolean;
		/** Seconds before this seat reacts, so the table doesn't move as one. */
		delay?: number;
		winner?: boolean;
		/** Voted for the next hand, while you wait at the table. */
		ready?: boolean;
		move?: Move | null;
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
	class:leaning={!!lean}
	class:hopping={hop}
	class:still={quality.low}
	class:winner
	style:left="{x}px"
	style:top="{y}px"
	style:--lx="{lean?.x ?? 0}px"
	style:--ly="{lean?.y ?? 0}px"
	style:--lr="{lean?.r ?? 0}deg"
	style:--d="{delay}s"
	{onclick}
	aria-label={name}
>
	<div class="lean">
		<div class="tile">
			<div class="frame"><Avatar {name} {userId} {photo} /></div>
			{#if idle}<span class="zz">z z</span>{/if}
			{#if ready}
				<span class="voted" class:outer-left={side === -1} in:pop aria-label="ready">
					<svg
						viewBox="0 0 24 24"
						fill="none"
						stroke="#062012"
						stroke-width="4"
						stroke-linecap="round"
						stroke-linejoin="round"
					>
						<path d="M5 12.5l4.5 4.5L19 7.5" />
					</svg>
				</span>
			{/if}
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
								<ellipse cx="12" cy="6" rx="7" ry="3" />
								<path d="M5 9.2c1.4 1.3 4 2 7 2s5.6-.7 7-2v2.6c0 1.7-3.1 3-7 3s-7-1.3-7-3z" />
								<path d="M5 14.4c1.4 1.3 4 2 7 2s5.6-.7 7-2V17c0 1.7-3.1 3-7 3s-7-1.3-7-3z" />
							</svg>
						{:else}
							{move.kind === 'call' ? '' : '↑'}{move.amount}
						{/if}
					</span>
				{/key}
			{/if}
		</div>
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
	/* all in: the others hop, then lean toward the player; the player grows a little */
	.lean {
		transition: transform 0.6s cubic-bezier(0.3, 1.3, 0.5, 1);
	}
	.leaning .lean {
		transform: translate(var(--lx), var(--ly)) rotate(var(--lr));
		transition-duration: 0.9s;
		transition-delay: calc(var(--d) + 0.2s);
	}
	.allin .lean {
		transform: scale(1.14);
		transition: transform 0.6s cubic-bezier(0.3, 1.6, 0.5, 1) 0.3s;
	}
	.hopping .lean {
		animation: hop 0.5s cubic-bezier(0.3, 0.7, 0.4, 1) var(--d) backwards;
	}
	@keyframes hop {
		0%,
		100% {
			translate: 0 0;
			scale: 1;
		}
		40% {
			translate: 0 -9px;
			scale: 1.04;
		}
	}
	.plate {
		transition: transform 0.6s cubic-bezier(0.3, 1.6, 0.5, 1) 0.3s;
	}
	.allin .plate {
		transform: translateY(5px);
	}
	.still .lean,
	.still .plate {
		transition: none;
		animation: none;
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
		background: linear-gradient(#ff5a6e, #b3122a);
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
	.seat.acting,
	.seat.allin {
		z-index: 2;
	}
	.acting .tile {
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
	.winner .frame {
		box-shadow:
			0 0 0 3px #ffd23a,
			0 0 22px 8px rgba(255, 205, 60, 0.75);
	}
	.voted {
		position: absolute;
		z-index: 2;
		right: -7px;
		bottom: -7px;
		width: 22px;
		height: 22px;
		border-radius: 50%;
		display: grid;
		place-items: center;
		background: #3ddc84;
		box-shadow: 0 0 0 3px rgba(20, 6, 26, 0.95);
	}
	.voted.outer-left {
		right: auto;
		left: -7px;
	}
	.voted svg {
		width: 13px;
		height: 13px;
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
