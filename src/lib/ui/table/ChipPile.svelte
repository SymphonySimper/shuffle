<!--
	A messy stack of chips lying on the felt. Must sit inside the tilted
	table plane (preserve-3d): each chip is a few stacked discs lifted in Z,
	every chip a little off-centre and turned, with a shadow on the felt.
-->
<script lang="ts">
	import { CHIP_COLOR, seeded } from './chips';

	let {
		u,
		v,
		chips,
		seed = 1,
		label = true,
		size = 1
	}: {
		u: number;
		v: number;
		chips: number[];
		seed?: number;
		label?: boolean;
		/** 1 = full-size chips; smaller for players' stacks around the rail. */
		size?: number;
	} = $props();

	const T = 6.5;
	const layers = $derived.by(() => {
		const rnd = seeded(seed * 7919 + Math.round(u * 31 + v));
		return chips.map((d, i) => ({
			d,
			dx: (rnd() - 0.5) * 4.5,
			dy: (rnd() - 0.5) * 4.5,
			r: Math.floor(rnd() * 360),
			z: i * T
		}));
	});
	const n = $derived(chips.length);
</script>

{#if n}
	<div
		class="pile"
		style:left="{u}px"
		style:top="{v}px"
		style:transform={size === 1 ? undefined : `scale3d(${size}, ${size}, ${size})`}
		style:--fs={size < 1 ? `${(11 / size ** 0.6).toFixed(1)}px` : undefined}
	>
		<!-- the lamp is high above: a taller pile's shadow reaches a little further, never far -->
		<div
			class="shadow cast"
			style:width="{32 + n * 1.4}px"
			style:height="{32 + n * 1.4}px"
			style:margin="{-(32 + n * 1.4) / 2}px 0 0 {-(32 + n * 1.4) / 2}px"
			style:transform="translate3d({2 + Math.min(n, 8) * 0.9}px, {4 + Math.min(n, 8) * 1.7}px,
			0.1px)"
			style:--a={0.6 - Math.min(n, 8) * 0.02}
		></div>
		<div class="shadow contact"></div>
		{#each layers as c, i (i)}
			{@const st = `--c:${CHIP_COLOR[c.d]};--r:${c.r}deg`}
			<div class="disc seam" style="transform:translate3d({c.dx}px,{c.dy}px,{c.z + 0.15}px)"></div>
			{#each [0.8, 1.9, 3, 4.1, 5.2] as zz (zz)}
				<div
					class="disc side"
					class:lo={zz < T * 0.45}
					style="{st};transform:translate3d({c.dx}px,{c.dy}px,{c.z + zz}px)"
				></div>
			{/each}
			<div class="disc top" style="{st};transform:translate3d({c.dx}px,{c.dy}px,{c.z + T}px)">
				{#if label && i === n - 1}{c.d}{/if}
			</div>
		{/each}
	</div>
{/if}

<style>
	.pile {
		position: absolute;
		transform-style: preserve-3d;
		pointer-events: none;
	}
	.disc {
		position: absolute;
		width: 30px;
		height: 30px;
		margin: -15px 0 0 -15px;
		border-radius: 50%;
		display: grid;
		place-items: center;
		font: 11px var(--font-chunky);
		color: #fff;
	}
	.side {
		background: repeating-conic-gradient(from var(--r), var(--c) 0 48deg, #efe4cf 48deg 60deg);
		box-shadow: 0 0 0 0.4px rgba(0, 0, 0, 0.2);
		mask: radial-gradient(circle, transparent 76%, #000 77%);
	}
	.side.lo {
		filter: brightness(0.84);
	}
	.seam {
		background: rgba(10, 4, 6, 0.32);
	}
	.top {
		/* a small pile's number is drawn bigger, so it stays readable once shrunk */
		font-size: var(--fs, 11px);
		background: var(--c);
		box-shadow: 0 0 0 0.5px rgba(10, 4, 6, 0.28);
	}
	.top::before {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: 50%;
		transform: rotate(var(--r));
		background: repeating-conic-gradient(
			from 8deg,
			rgba(255, 255, 255, 0.92) 0 18deg,
			transparent 18deg 60deg
		);
		mask: radial-gradient(circle, transparent 60%, #000 62% 88%, transparent 90%);
	}
	.top::after {
		content: '';
		position: absolute;
		inset: 7px;
		border-radius: 50%;
	}
	.shadow {
		position: absolute;
		border-radius: 50%;
	}
	.cast {
		background: radial-gradient(circle, rgba(0, 14, 6, var(--a)) 48%, rgba(0, 14, 6, 0) 74%);
	}
	.contact {
		width: 33px;
		height: 33px;
		margin: -16.5px 0 0 -16.5px;
		transform: translate3d(0.8px, 1.4px, 0.2px);
		background: radial-gradient(circle, rgba(0, 0, 0, 0.55) 58%, rgba(0, 0, 0, 0) 72%);
	}
</style>
