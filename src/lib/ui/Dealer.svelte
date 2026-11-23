<script lang="ts" module>
	/** The house dealer: an SVG character posed with CSS keyframes on body-part groups. */
	export type Pose = 'idle' | 'shuffle' | 'deal' | 'push' | 'pocket' | 'shrug';
</script>

<script lang="ts">
	let { pose = 'idle', size = 120 }: { pose?: Pose; size?: number } = $props();
</script>

<svg
	class="dealer pose-{pose}"
	width={size}
	height={size}
	viewBox="0 0 160 160"
	role="img"
	aria-label="The dealer"
>
	<g class="body">
		<!-- shirt and waistcoat -->
		<path d="M30 160 Q34 104 80 100 Q126 104 130 160 Z" fill="#efe4cf" />
		<path d="M48 160 Q50 112 80 108 Q110 112 112 160 Z" fill="#6b2a22" />
		<path d="M80 108 L70 160 M80 108 L90 160" stroke="#3b1712" stroke-width="2" />
		<circle cx="80" cy="128" r="2.4" fill="#d4a93c" /><circle
			cx="80"
			cy="142"
			r="2.4"
			fill="#d4a93c"
		/>
		<path d="M70 104 L80 114 L90 104 Z" fill="#1a1310" />
	</g>
	<g class="arm left">
		<path
			d="M36 124 Q22 140 34 150"
			stroke="#efe4cf"
			stroke-width="13"
			fill="none"
			stroke-linecap="round"
		/>
		<rect
			x="22"
			y="128"
			width="16"
			height="5"
			rx="2"
			fill="#c8443a"
			transform="rotate(-35 30 130)"
		/>
		<circle cx="36" cy="151" r="7" fill="#e7b48a" />
	</g>
	<g class="arm right">
		<path
			d="M124 124 Q138 140 126 150"
			stroke="#efe4cf"
			stroke-width="13"
			fill="none"
			stroke-linecap="round"
		/>
		<rect
			x="122"
			y="128"
			width="16"
			height="5"
			rx="2"
			fill="#c8443a"
			transform="rotate(35 130 130)"
		/>
		<circle cx="124" cy="151" r="7" fill="#e7b48a" />
		<g class="card-in-hand">
			<rect x="116" y="138" width="12" height="16" rx="2" fill="#fbf6ea" stroke="#8e2c25" />
		</g>
	</g>
	<g class="head">
		<ellipse cx="80" cy="66" rx="30" ry="34" fill="#e7b48a" />
		<ellipse cx="50" cy="68" rx="5" ry="8" fill="#d9a27a" /><ellipse
			cx="110"
			cy="68"
			rx="5"
			ry="8"
			fill="#d9a27a"
		/>
		<!-- eyes -->
		<g class="eyes">
			<ellipse cx="68" cy="66" rx="3.2" ry="4" fill="#1a1310" />
			<ellipse class="wink" cx="92" cy="66" rx="3.2" ry="4" fill="#1a1310" />
		</g>
		<!-- moustache -->
		<path d="M62 84 Q72 76 80 82 Q88 76 98 84 Q90 90 80 85 Q70 90 62 84 Z" fill="#3a2213" />
		<path
			class="mouth"
			d="M74 92 Q80 96 86 92"
			stroke="#7a3b2a"
			stroke-width="2"
			fill="none"
			stroke-linecap="round"
		/>
		<!-- visor -->
		<path d="M48 52 Q80 30 112 52 L118 58 Q80 44 42 58 Z" fill="#2f8a4e" opacity="0.9" />
		<path d="M50 50 Q80 34 110 50" stroke="#d4a93c" stroke-width="2" fill="none" />
	</g>
</svg>

<style>
	.dealer g {
		transform-box: fill-box;
	}
	.head {
		transform-origin: 50% 90%;
		animation: bob 3.2s ease-in-out infinite;
	}
	.arm.left {
		transform-origin: 80% 10%;
	}
	.arm.right {
		transform-origin: 20% 10%;
	}
	.card-in-hand {
		opacity: 0;
	}
	.wink {
		transform-origin: center;
	}

	.pose-shuffle .arm.left {
		animation: shuffle-l 0.35s ease-in-out infinite alternate;
	}
	.pose-shuffle .arm.right {
		animation: shuffle-r 0.35s ease-in-out infinite alternate;
	}
	.pose-deal .arm.right {
		animation: flick 0.5s ease-out infinite;
	}
	.pose-deal .card-in-hand {
		opacity: 1;
	}
	.pose-push .arm {
		animation: push 0.8s ease-in-out 2 alternate;
	}
	.pose-pocket .arm.right {
		animation: pocket 1.4s ease-in-out forwards;
	}
	.pose-pocket .wink {
		animation: wink 1.4s ease-in-out forwards;
	}
	.pose-shrug .arm {
		animation: shrug 0.9s ease-in-out 2 alternate;
	}

	@keyframes bob {
		50% {
			transform: rotate(2deg) translateY(1px);
		}
	}
	@keyframes shuffle-l {
		to {
			transform: rotate(-22deg) translateX(8px);
		}
	}
	@keyframes shuffle-r {
		to {
			transform: rotate(22deg) translateX(-8px);
		}
	}
	@keyframes flick {
		40% {
			transform: rotate(-40deg) translateY(-6px);
		}
	}
	@keyframes push {
		to {
			transform: translateY(-10px) scale(1.05);
		}
	}
	@keyframes pocket {
		50%,
		80% {
			transform: rotate(30deg) translate(-14px, 4px);
		}
	}
	@keyframes wink {
		40%,
		70% {
			transform: scaleY(0.15);
		}
	}
	@keyframes shrug {
		to {
			transform: translateY(-12px) rotate(8deg);
		}
	}
</style>
