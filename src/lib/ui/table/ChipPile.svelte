<!--
	A pile of chips on the felt, each a solid little cylinder: an edge shaded
	like a lit curved surface, with the white inserts of its face carried down
	over it, a bevel catching the light and a dark seam where chips meet. The
	edges are drawn from the table's camera (`upright` in geometry.ts,
	perspective included), and everything sits in one flat picture standing
	upright where the camera sees the pile, drawn above the tilted table
	(Felt's `lying`), nearer piles on top. A phone draws that picture once and
	reuses it every frame. Built from 3D slices, every slice was its own layer
	that got sorted and redrawn on every frame anything moved, which held an
	old phone to 10 fps; even one 3D picture per pile inside the tilted table
	was drawn offscreen every frame. See AGENTS.md, "Smooth on old phones".
-->
<script lang="ts">
	import ChipFace from '../kit/ChipFace.svelte';
	import { CHIP_COLOR, seeded } from './chips';
	import { project, upright } from './geometry';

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
		size?: number;
	} = $props();

	/** Chip radius and thickness, in table units. */
	const R = 15;
	const T = 4;
	/** Where a chip's white inserts start round its edge, as on its face (`--chip-stripes`). */
	const INSERTS = [0, 1, 2, 3, 4, 5].map((k) => 8 + k * 60);
	const INSERT_DEG = 18;
	const uid = $props.id();
	const px = (n: number) => `${n.toFixed(2)}px`;

	const n = $derived(chips.length);
	const m = $derived(Math.min(n, 8));
	const cast = $derived({ s: 32 + n * 1.4, x: 2 + m * 0.9, y: 4 + m * 1.7 });
	/** How far in front of the pile's spot the picture stands, so the felt never cuts it. */
	const front = $derived(Math.max(R + 4, cast.y + cast.s / 2) + 1);
	/** How the camera sees this spot (perspective: piles lower down are seen more from above). */
	const view = $derived(upright(u, v, front, size));
	/** Where the picture stands on the stage, and how big perspective makes it. */
	const stands = $derived.by(() => {
		const [x, y, k] = project(u, v + front * size);
		return `translate(${px(x)}, ${px(y)}) scale(${(k * size).toFixed(4)})`;
	});
	/** How far a circle of diameter `d` reaches from its centre once squashed. */
	const reach = (d: number) => {
		const [a, b, c, e] = view.m;
		return [(d / 2) * (Math.abs(a) + Math.abs(c)), (d / 2) * (Math.abs(b) + Math.abs(e))];
	};
	/**
	 * The picture's box, round everything drawn in it. A flat layer can be
	 * clipped to its own box (headless Chromium does), so nothing may overflow.
	 */
	const box = $derived.by(() => {
		const parts: [number, number, number][] = [
			[cast.x, cast.y, cast.s],
			[0.8, 1.4, 33],
			...[-3, 3].flatMap((x) => [-3, 3].map((y) => [x, y, 2 * R] as [number, number, number]))
		];
		const pts = parts.flatMap(([x, y, d]) =>
			[0, n * T].map((h) => {
				const [cx, cy] = view.at(x, y, d === 2 * R ? h : 0);
				const [rx, ry] = reach(d);
				return [cx - rx, cy - ry, cx + rx, cy + ry];
			})
		);
		const left = Math.min(...pts.map((p) => p[0])) - 2;
		const top = Math.min(...pts.map((p) => p[1])) - 2;
		const right = Math.max(...pts.map((p) => p[2])) + 2;
		const bottom = Math.max(...pts.map((p) => p[3])) + 2;
		return { left, top, w: right - left, h: bottom - top };
	});
	/** Where to put a circle of diameter `d` lying flat at (`x`, `y`), `h` above the felt. */
	const lie = (x: number, y: number, h: number, d = 2 * R) => {
		const [cx, cy] = view.at(x, y, h);
		return `left:${px(cx - d / 2 - box.left)};top:${px(cy - d / 2 - box.top)}`;
	};

	/** The half of a chip's edge that faces the camera, as degrees round it (clockwise from its back). */
	const facing = $derived.by(() => {
		const mid = (Math.atan2(view.eye[0], -view.eye[1]) * 180) / Math.PI;
		return [mid - 90, mid + 90] as const;
	});
	/** Points round the rim of a chip at (`x`, `y`), `h` up, from `a` to `b` degrees, in the box. */
	function rim(x: number, y: number, h: number, a: number, b: number) {
		const steps = Math.max(2, Math.ceil(Math.abs(b - a) / 7.5));
		return Array.from({ length: steps + 1 }, (_, i) => {
			const deg = a + ((b - a) * i) / steps;
			const t = (deg * Math.PI) / 180;
			const [px, py] = view.at(x + R * Math.sin(t), y - R * Math.cos(t), h);
			return `${(px - box.left).toFixed(2)},${(py - box.top).toFixed(2)}`;
		});
	}
	/** A band of a chip's edge between `a` and `b` degrees, from `z` up to its top. */
	const band = (x: number, y: number, z: number, a: number, b: number) =>
		`M${[...rim(x, y, z, a, b), ...rim(x, y, z + T, b, a)].join('L')}Z`;

	const layers = $derived.by(() => {
		const rnd = seeded(seed * 7919 + Math.round(u * 31 + v));
		const [from, to] = facing;
		return chips.map((d, i) => {
			const x = (rnd() - 0.5) * 4.5;
			const y = (rnd() - 0.5) * 4.5;
			const r = Math.floor(rnd() * 360);
			const z = i * T;
			const inserts = INSERTS.flatMap((s) =>
				[-360, 0, 360].flatMap((wrap) => {
					const a = Math.max(from, s + r + wrap);
					const b = Math.min(to, s + r + wrap + INSERT_DEG);
					return a < b ? [band(x, y, z, a, b)] : [];
				})
			);
			return {
				d,
				r,
				colour: CHIP_COLOR[d]!,
				edge: band(x, y, z, from, to),
				inserts: inserts.join(''),
				bevel: `M${rim(x, y, z + T - 0.4, from, to).join('L')}`,
				seam: `M${rim(x, y, z + 0.3, from, to).join('L')}`,
				top: lie(x, y, z + T)
			};
		});
	});
</script>

{#if n}
	<div
		class="pile"
		style:z-index={Math.round(v)}
		style:transform={stands}
		style:--fs={size < 1 ? `${(11 / size ** 0.6).toFixed(1)}px` : undefined}
	>
		<div
			class="stand"
			style:left={px(box.left)}
			style:top={px(box.top)}
			style:width={px(box.w)}
			style:height={px(box.h)}
			style:--shape="matrix({view.m.map((x) => x.toFixed(4)).join(', ')}, 0, 0)"
		>
			<div
				class="shade cast"
				style="{lie(cast.x, cast.y, 0, cast.s)};width:{px(cast.s)};height:{px(cast.s)}"
				style:--a={0.6 - m * 0.02}
			></div>
			<div class="shade contact" style={lie(0.8, 1.4, 0, 33)}></div>
			<svg class="defs" aria-hidden="true">
				<linearGradient id="{uid}-lit" x1="0" x2="1" y1="0" y2="0">
					<stop offset="0" stop-color="#000" stop-opacity="0.55" />
					<stop offset="0.16" stop-color="#000" stop-opacity="0.2" />
					<stop offset="0.36" stop-color="#fff" stop-opacity="0.16" />
					<stop offset="0.52" stop-color="#fff" stop-opacity="0" />
					<stop offset="0.84" stop-color="#000" stop-opacity="0.22" />
					<stop offset="1" stop-color="#000" stop-opacity="0.6" />
				</linearGradient>
			</svg>
			{#each layers as c, i (i)}
				<svg class="edge" viewBox="0 0 {box.w} {box.h}" aria-hidden="true">
					<path d={c.edge} fill={c.colour} />
					<path d={c.inserts} fill="#efe4cf" />
					<path d={c.edge} fill="url(#{uid}-lit)" />
					<path class="seam" d={c.seam} />
					<path class="bevel" d={c.bevel} />
				</svg>
				<div class="disc top" style={c.top}>
					<ChipFace d={c.d} turn={c.r}>
						{#if label && i === n - 1}{c.d}{/if}
					</ChipFace>
				</div>
			{/each}
		</div>
	</div>
{/if}

<style>
	.pile {
		position: absolute;
		left: 0;
		top: 0;
		transform-origin: 0 0;
		pointer-events: none;
	}
	/* One flat picture: nothing inside may be 3D, or it becomes its own layer again. */
	.stand {
		position: absolute;
	}
	/* Everything in it lies on the table: a circle squashed as the camera sees it. */
	.disc,
	.shade {
		position: absolute;
		border-radius: 50%;
		transform: var(--shape);
	}
	.disc {
		width: 30px;
		height: 30px;
		display: grid;
		place-items: center;
		font: 11px var(--font-chunky);
		color: #fff;
	}
	.edge,
	.defs {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		overflow: visible;
	}
	.seam,
	.bevel {
		fill: none;
		stroke-linecap: round;
	}
	.seam {
		stroke: rgba(10, 4, 6, 0.55);
		stroke-width: 0.8;
	}
	.bevel {
		stroke: rgba(255, 255, 255, 0.3);
		stroke-width: 0.6;
	}
	.top {
		font-size: var(--fs, 11px);
		box-shadow: 0 0 0 0.5px rgba(10, 4, 6, 0.35);
	}
	/* light falling on the face from above */
	.top::after {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: 50%;
		background: linear-gradient(
			170deg,
			rgba(255, 255, 255, 0.16),
			transparent 50%,
			rgba(0, 0, 0, 0.1)
		);
	}
	.cast {
		background: radial-gradient(circle, rgba(0, 14, 6, var(--a)) 48%, rgba(0, 14, 6, 0) 74%);
	}
	.contact {
		width: 33px;
		height: 33px;
		background: radial-gradient(circle, rgba(0, 0, 0, 0.55) 58%, rgba(0, 0, 0, 0) 72%);
	}
</style>
