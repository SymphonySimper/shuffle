<script module lang="ts">
	export interface Move {
		kind: 'check' | 'call' | 'bet' | 'raise' | 'allIn' | 'fold';
		amount: number;
	}
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import { backOut } from 'svelte/easing';
	import { scale } from 'svelte/transition';
	import { quality } from '#lib/client/quality.svelte.ts';
	import Icon from '../kit/Icon.svelte';
	import { popIn } from '../motion';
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
		count = null,
		out = false,
		pickable = false,
		soft = false,
		outAt = 25,
		settled = true,
		tag = null,
		badge,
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
		/** Pile-Up: cards in hand, warming up as it nears `outAt` */
		count?: number | null;
		/** Pile-Up: knocked out of the round */
		out?: boolean;
		/** Pile-Up: tap to choose this player (who a 7 swaps hands with) */
		pickable?: boolean;
		/** could be picked instead of the one picked: a fainter ring */
		soft?: boolean;
		outAt?: number;
		/** Pile-Up: no cards still flying to them (a count passing 1 mid-deal isn't their last card) */
		settled?: boolean;
		/** a word over the tile that stays (Peek: KNOCKED), after what was said there has gone */
		tag?: string | null;
		/** a badge on the tile's lower inner corner (Peek: rounds won) */
		badge?: Snippet;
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
	class:knocked={out}
	class:pickable
	class:soft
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
			{#if out}
				<span class="stamp" in:pop>OUT</span>
			{:else if count !== null && count > 0}
				{#if count === 1 && settled && !tag}<span class="last" in:pop>LAST CARD</span>{/if}
				<span
					class="count"
					class:inner-left={side === 1}
					class:warm={count >= outAt * 0.56}
					class:hot={count >= outAt * 0.8}
					aria-label="{count} cards"
				>
					{count}
				</span>
			{/if}
			{#if badge}<span class="badge" class:inner-left={side === 1}>{@render badge()}</span>{/if}
			{#if tag}<span class="last" in:popIn={{ delay: 1900 }}>{tag}</span>{/if}
			{#if ready}
				<span class="voted" class:inner-left={side === 1} in:pop aria-label="ready">
					<Icon name="check" size={13} stroke={4} />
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
							<Icon name="check" size={14} stroke={3.4} />
						{:else if move.kind === 'fold'}
							<Icon name="close" size={14} stroke={3.4} />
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
		/* only what shows takes taps: the box's empty corners let them through to the felt */
		pointer-events: none;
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
		pointer-events: auto;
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
		pointer-events: auto;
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
	/* where the last move shows during a hand: the dealer button has the outer corner below */
	.voted {
		position: absolute;
		z-index: 2;
		right: -7px;
		top: -7px;
		width: 22px;
		height: 22px;
		border-radius: 50%;
		display: grid;
		place-items: center;
		color: #062012;
		background: #3ddc84;
		box-shadow: 0 0 0 3px rgba(20, 6, 26, 0.95);
	}
	.voted.inner-left {
		right: auto;
		left: -7px;
	}

	.knocked .frame {
		filter: grayscale(1) brightness(0.6);
	}
	.knocked .plate {
		opacity: 0.55;
	}
	.stamp {
		position: absolute;
		z-index: 3;
		left: 50%;
		top: 50%;
		translate: -50% -50%;
		rotate: -14deg;
		padding: 3px 7px 2px;
		border: 3px solid #ff5a6a;
		border-radius: 9px;
		color: #ff6b78;
		background: rgba(40, 4, 14, 0.85);
		font: 16px/1 var(--font-chunky);
		letter-spacing: 1px;
	}
	.pickable .frame {
		box-shadow:
			0 0 0 3px #ffcf4a,
			0 0 0 7px rgba(255, 207, 74, 0.28),
			0 0 22px 8px rgba(255, 190, 60, 0.45);
		animation: pulse 1.4s ease-in-out infinite;
	}
	.soft .frame {
		box-shadow:
			0 0 0 2px rgba(255, 210, 58, 0.55),
			0 0 8px 2px rgba(255, 205, 60, 0.3);
	}
	.badge {
		position: absolute;
		z-index: 2;
		bottom: -7px;
		right: -12px;
	}
	.badge.inner-left {
		right: auto;
		left: -12px;
	}
	.count {
		position: absolute;
		z-index: 2;
		bottom: -8px;
		right: -12px;
		min-width: 26px;
		height: 26px;
		padding: 0 6px;
		border-radius: 13px;
		display: grid;
		place-items: center;
		font: 15px/1 var(--font-chunky);
		color: #fff;
		background: #2a1036;
		box-shadow:
			0 2px 0 rgba(0, 0, 0, 0.35),
			0 0 0 2.5px rgba(20, 6, 26, 0.95);
	}
	.count.inner-left {
		right: auto;
		left: -12px;
	}
	.count.warm {
		background: linear-gradient(#ffb43c, #e07a10);
		color: #3a1d00;
	}
	.count.hot {
		background: linear-gradient(#ff5a6a, #d0213a);
		color: #fff;
	}
	.last {
		position: absolute;
		z-index: 3;
		top: -13px;
		left: 50%;
		translate: -50% 0;
		padding: 3px 6px 2px;
		border-radius: 8px;
		white-space: nowrap;
		color: #3a1d00;
		background: linear-gradient(#ffe066, #ffb21e);
		box-shadow:
			0 2px 0 #a8650a,
			0 0 14px rgba(255, 200, 60, 0.65);
		font: 10px/1 var(--font-chunky);
		letter-spacing: 0.8px;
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
