<script lang="ts">
	/** Two bouncers who close (or open) the door when the room is locked or unlocked. */
	let { locked, key }: { locked: boolean; key: number } = $props();
</script>

{#key key}
	<div
		class="pointer-events-none fixed inset-0 z-40 flex items-end justify-center"
		class:locking={locked}
		class:unlocking={!locked}
	>
		<div class="door"></div>
		<svg class="bouncer left" viewBox="0 0 80 160" width="90">
			<circle cx="40" cy="30" r="20" fill="#c9905f" /><rect
				x="22"
				y="20"
				width="36"
				height="8"
				rx="3"
				fill="#111"
			/><path d="M8 160 Q10 60 40 56 Q70 60 72 160 Z" fill="#1a1a1a" /><path
				d="M30 60 L40 80 L50 60"
				fill="#eee"
			/>
		</svg>
		<svg class="bouncer right" viewBox="0 0 80 160" width="90">
			<circle cx="40" cy="30" r="20" fill="#8a5a3a" /><rect
				x="22"
				y="20"
				width="36"
				height="8"
				rx="3"
				fill="#111"
			/><path d="M8 160 Q10 60 40 56 Q70 60 72 160 Z" fill="#1a1a1a" /><path
				d="M30 60 L40 80 L50 60"
				fill="#eee"
			/>
		</svg>
		<p class="sign">{locked ? 'Members only' : 'Door is open'}</p>
	</div>
{/key}

<style>
	.door {
		position: absolute;
		inset: 0;
		background: repeating-linear-gradient(90deg, #3a2213 0 18px, #2a180d 18px 20px);
		opacity: 0;
	}
	.locking .door {
		animation: door 2.4s ease-in-out forwards;
	}
	.bouncer {
		position: absolute;
		bottom: 0;
		animation: step 2.4s ease-in-out forwards;
	}
	.bouncer.left {
		left: -100px;
		--to: calc(50vw - 95px);
	}
	.bouncer.right {
		right: -100px;
		--to: calc(-50vw + 95px);
	}
	.sign {
		position: absolute;
		bottom: 180px;
		font-family: Georgia, serif;
		font-size: 1.6rem;
		color: #ffd48a;
		opacity: 0;
		animation: sign 2.4s ease-in-out forwards;
	}
	@keyframes step {
		30%,
		75% {
			transform: translateX(var(--to));
		}
		100% {
			transform: translateX(0);
		}
	}
	@keyframes door {
		25%,
		80% {
			opacity: 0.85;
		}
		100% {
			opacity: 0;
		}
	}
	@keyframes sign {
		30%,
		75% {
			opacity: 1;
		}
		100% {
			opacity: 0;
		}
	}
</style>
