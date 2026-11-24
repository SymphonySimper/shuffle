<!--
	A short moment when the table is locked or unlocked: a chunky padlock pops
	in, its shackle snaps shut (or springs open), and a ribbon says what
	happened. About two seconds; tap to dismiss.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import { play } from '#lib/client/sound.svelte.ts';

	let { locked }: { locked: boolean } = $props();
	let gone = $state(false);
	onMount(() => {
		play(locked ? 'check' : 'tap', { volume: 0.8, delay: 380 });
		const t = setTimeout(() => (gone = true), 2100);
		return () => clearTimeout(t);
	});
</script>

{#if !gone}
	<button
		class="moment"
		class:locked
		class:open={!locked}
		onclick={() => (gone = true)}
		aria-label="Dismiss"
	>
		<div class="badge">
			<svg viewBox="0 0 120 140" aria-hidden="true">
				<!-- shackle (animated) -->
				<path
					class="shackle"
					d="M34 66 V44 a26 26 0 0 1 52 0 V66"
					fill="none"
					stroke="#d8dbe6"
					stroke-width="13"
					stroke-linecap="round"
				/>
				<path
					class="shackle hi"
					d="M34 66 V44 a26 26 0 0 1 52 0 V66"
					fill="none"
					stroke="#ffffff"
					stroke-opacity=".55"
					stroke-width="4"
					stroke-linecap="round"
				/>
				<!-- body -->
				<rect x="14" y="62" width="92" height="70" rx="18" class="lip" />
				<rect x="14" y="58" width="92" height="68" rx="18" class="body" />
				<rect x="22" y="64" width="76" height="14" rx="7" fill="#fff" opacity=".28" />
				<!-- keyhole -->
				<circle cx="60" cy="94" r="9" fill="#3a1d00" />
				<path d="M55 96 h10 l-2 16 h-6 z" fill="#3a1d00" />
			</svg>
		</div>
		<div class="ribbon">
			<b>{locked ? 'TABLE LOCKED' : 'TABLE OPEN'}</b>
			<span>
				{locked ? 'Only people already here can get in' : 'Anyone with the code can join'}
			</span>
		</div>
	</button>
{/if}

<style>
	.moment {
		position: fixed;
		inset: 0;
		z-index: 60;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 14px;
		border: 0;
		background: radial-gradient(circle at 50% 45%, rgba(20, 6, 26, 0.72), rgba(20, 6, 26, 0.88));
		animation:
			fade-in 0.2s ease-out,
			fade-out 0.3s ease-in 1.8s forwards;
	}
	.badge {
		width: 132px;
		height: 154px;
		filter: drop-shadow(0 10px 20px rgba(0, 0, 0, 0.5));
		animation: pop 0.38s cubic-bezier(0.2, 1.5, 0.4, 1);
	}
	.badge svg {
		width: 100%;
		height: 100%;
		overflow: visible;
	}
	.body {
		fill: #ffcf4a;
	}
	.lip {
		fill: #a8650a;
	}
	.open .lip {
		fill: #0c5a33;
	}
	.shackle {
		transform-origin: 34px 66px;
	}
	.open .body {
		fill: #3fd68a;
	}
	/* locking: the shackle starts raised and snaps down, then the lock jolts */
	.locked .shackle {
		animation: snap 0.22s cubic-bezier(0.6, 0, 0.9, 0.4) 0.36s backwards;
	}
	.locked .badge {
		animation:
			pop 0.38s cubic-bezier(0.2, 1.5, 0.4, 1),
			jolt 0.3s ease-out 0.58s;
	}
	/* unlocking: the shackle springs up and stays up */
	.open .shackle {
		animation: spring 0.4s cubic-bezier(0.2, 1.6, 0.4, 1) 0.36s forwards;
	}
	.open .badge {
		animation:
			pop 0.38s cubic-bezier(0.2, 1.5, 0.4, 1),
			glow 0.6s ease-out 0.6s;
	}
	.ribbon {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 4px;
		padding: 8px 20px 10px;
		border-radius: 14px;
		transform: rotate(-2deg);
		background: linear-gradient(#ffe066, #ffb21e);
		box-shadow: 0 5px 0 #a8650a;
		animation: pop 0.35s cubic-bezier(0.2, 1.5, 0.4, 1) 0.5s backwards;
	}
	.open .ribbon {
		background: linear-gradient(#3fd68a, #159a5a);
		box-shadow: 0 5px 0 #0c5a33;
	}
	.ribbon b {
		font: 26px/1 var(--font-chunky);
		letter-spacing: 1px;
		color: #3a1d00;
	}
	.open .ribbon b {
		color: #fff;
		text-shadow: 0 2px 0 rgba(0, 0, 0, 0.3);
	}
	.ribbon span {
		font: 800 12px var(--font-body);
		color: rgba(58, 29, 0, 0.75);
	}
	.open .ribbon span {
		color: rgba(255, 255, 255, 0.85);
	}
	@keyframes pop {
		from {
			opacity: 0;
			transform: scale(0.5);
		}
	}
	@keyframes snap {
		from {
			transform: translateY(-22px);
		}
	}
	@keyframes spring {
		to {
			transform: translateY(-22px) rotate(-14deg);
		}
	}
	@keyframes jolt {
		30% {
			transform: translateY(5px) scale(1.04, 0.96);
		}
		60% {
			transform: translateY(-2px);
		}
	}
	@keyframes glow {
		40% {
			filter: drop-shadow(0 0 22px rgba(63, 214, 138, 0.9))
				drop-shadow(0 10px 20px rgba(0, 0, 0, 0.5));
		}
	}
	@keyframes fade-in {
		from {
			opacity: 0;
		}
	}
	@keyframes fade-out {
		to {
			opacity: 0;
			visibility: hidden;
		}
	}
</style>
