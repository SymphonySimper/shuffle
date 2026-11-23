<!--
	Flames licking up around a 54 px avatar (the all-in player). Blobs rise and
	shrink; blur merges them and contrast sharpens the edges into tongues.
	Golden-ratio sequences keep the loop from visibly repeating.
-->
<script lang="ts">
	const fr = (x: number) => x - Math.floor(x);
	interface Blob {
		cls: string;
		sz: number;
		x: number;
		y: number;
		h: number;
		sway: number;
		d: number;
		dl: number;
	}
	const blobs: Blob[] = [];
	let k = 0;
	function layer(
		cls: string,
		count: number,
		sz0: number,
		szr: number,
		spread: number,
		hmin: number,
		hr: number,
		dmin: number,
		dr: number
	) {
		for (let i = 0; i < count; i++, k++) {
			const a = fr(k * 0.6180339);
			const b = fr(k * 0.4142135);
			const c = fr(k * 0.7320508);
			const e = fr(k * 0.2360679);
			const side = b < 0.28;
			const d = dmin + c * dr;
			blobs.push({
				cls,
				sz: sz0 + a * szr,
				x: side ? (c < 0.5 ? -1 : 1) * (spread / 2 + 2) : (a - 0.5) * spread,
				y: side ? -16 + e * 18 : -24 - e * 4,
				h: hmin + b * hr,
				sway: (e - 0.5) * 18,
				d,
				dl: -a * d
			});
		}
	}
	layer('o', 30, 15, 13, 60, 30, 30, 0.85, 0.7);
	layer('m', 22, 11, 11, 48, 22, 22, 0.7, 0.55);
	layer('c', 14, 8, 8, 34, 12, 14, 0.55, 0.4);
	const sparks = Array.from({ length: 7 }, (_, i) => ({
		x: (fr(i * 0.618) - 0.5) * 56,
		sway: (fr(i * 0.414) - 0.5) * 34,
		d: 1.1 + fr(i * 0.732) * 1.1,
		dl: -fr(i * 0.236) * 2
	}));
</script>

<div class="burn" aria-hidden="true">
	<div class="glow"></div>
	<div class="flames">
		<b class="bed"></b>
		{#each blobs as f, i (i)}
			<i
				class={f.cls}
				style="width:{f.sz}px;height:{f.sz}px;margin:{-f.sz / 2}px 0 0 {-f.sz /
					2}px;--x:{f.x}px;--y:{f.y}px;--h:{f.h}px;--sway:{f.sway}px;--d:{f.d}s;--dl:{f.dl}s"
			></i>
		{/each}
	</div>
	{#each sparks as s, i (i)}
		<b class="spark" style="--x:{s.x}px;--sway:{s.sway}px;--d:{s.d}s;--dl:{s.dl}s"></b>
	{/each}
</div>

<style>
	.burn {
		position: absolute;
		left: 50%;
		top: 50%;
		width: 0;
		height: 0;
		pointer-events: none;
	}
	.glow {
		position: absolute;
		width: 104px;
		height: 104px;
		margin: -60px 0 0 -52px;
		border-radius: 50%;
		background: radial-gradient(circle, rgba(255, 140, 40, 0.5), rgba(255, 80, 20, 0) 68%);
	}
	.flames {
		position: absolute;
		width: 120px;
		height: 120px;
		margin: -84px 0 0 -60px;
		background: #000;
		mix-blend-mode: screen;
		filter: blur(3.5px) contrast(9);
		border-radius: 30%;
		transform-origin: 50% 70%;
		animation:
			flick 2.3s ease-in-out infinite,
			sway 3.1s ease-in-out infinite;
	}
	.flames i {
		position: absolute;
		left: 50%;
		top: 84px;
		border-radius: 50%;
		animation: rise var(--d) cubic-bezier(0.45, 0.1, 0.75, 0.9) infinite;
		animation-delay: var(--dl);
	}
	.flames i.o {
		background: #ff4a14;
	}
	.flames i.m {
		background: #ff9a1e;
	}
	.flames i.c {
		background: #ffe25a;
	}
	.bed {
		position: absolute;
		left: 50%;
		top: 84px;
		width: 64px;
		height: 22px;
		margin: -32px 0 0 -32px;
		border-radius: 50%;
		background: #ff7a1e;
		animation: bed 1.37s ease-in-out infinite alternate;
	}
	.spark {
		position: absolute;
		width: 3px;
		height: 4px;
		margin: -2px 0 0 -1.5px;
		background: #ffe25a;
		clip-path: polygon(50% 0, 100% 50%, 50% 100%, 0 50%);
		opacity: 0;
		animation: spark var(--d) linear infinite;
		animation-delay: var(--dl);
	}
	@keyframes rise {
		0% {
			transform: translate(var(--x), var(--y)) scale(0.15);
		}
		18% {
			transform: translate(var(--x), calc(var(--y) - var(--h) * 0.12)) scale(1);
		}
		55% {
			transform: translate(
					calc(var(--x) * 0.8 + var(--sway) * 0.5),
					calc(var(--y) - var(--h) * 0.55)
				)
				scale(0.72);
		}
		100% {
			transform: translate(calc(var(--x) * 0.55 + var(--sway)), calc(var(--y) - var(--h))) scale(0);
		}
	}
	@keyframes bed {
		from {
			transform: scale(1, 0.9);
		}
		to {
			transform: scale(1.06, 1.15);
		}
	}
	@keyframes flick {
		0%,
		100% {
			scale: 1 1;
		}
		27% {
			scale: 1.03 1.08;
		}
		51% {
			scale: 0.98 0.95;
		}
		76% {
			scale: 1.02 1.05;
		}
	}
	@keyframes sway {
		0%,
		100% {
			rotate: 0deg;
		}
		33% {
			rotate: 2.5deg;
		}
		70% {
			rotate: -2deg;
		}
	}
	@keyframes spark {
		0% {
			transform: translate(var(--x), -24px) scale(1);
			opacity: 0;
		}
		15% {
			opacity: 1;
		}
		100% {
			transform: translate(calc(var(--x) + var(--sway)), -84px) scale(0.4);
			opacity: 0;
		}
	}
</style>
