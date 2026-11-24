<!-- An opponent around the rail: avatar, nameplate, and state shown as visual cues only. -->
<script lang="ts">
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
		onclick?: () => void;
	} = $props();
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
		<div class="ring"><Avatar {name} {userId} {photo} /></div>
		{#if idle}<span class="zz">z z</span>{/if}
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
	.ring {
		position: relative;
		z-index: 1;
		border-radius: 26%;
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
	.folded .ring,
	.away .ring {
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
	.acting .ring {
		box-shadow:
			0 0 0 3px #fff,
			0 0 0 6px rgba(255, 255, 255, 0.25),
			0 0 20px 6px rgba(255, 255, 255, 0.35);
		animation: pulse 1.4s ease-in-out infinite;
	}
	.allin .ring {
		box-shadow:
			0 0 0 2px #ff5a1e,
			0 0 18px 6px rgba(255, 110, 20, 0.6);
	}
	.winner .ring {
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
