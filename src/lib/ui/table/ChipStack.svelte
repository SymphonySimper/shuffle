<!--
	A stack of chips as one SVG, drawn round (0, 0) where the bottom chip's
	centre sits. Faces are flattened into paths here rather than transformed:
	every transform inside is another node Chrome re-sorts each frame, and an
	element per chip made the chips most of that cost on a phone.
-->
<script lang="ts">
	import { CHIP_COLOR, CHIP_R as R, CHIP_T as T, chipCast, seeded } from './chips';
	import type { View } from './geometry';

	let {
		view,
		chips,
		seed = 1,
		label = true,
		grounded = false
	}: {
		view: View;
		chips: number[];
		seed?: number;
		label?: boolean;
		grounded?: boolean;
	} = $props();

	/** Degrees round a chip where its white inserts start, as on `ChipFace`. */
	const INSERTS = [0, 1, 2, 3, 4, 5].map((k) => 8 + k * 60);
	const INSERT_DEG = 18;
	/** Radial-gradient stops in `ChipFace` are fractions of the face box's corner. */
	const CORNER = R * Math.SQRT2;
	const uid = $props.id();
	const f = (n: number) => n.toFixed(2);

	const n = $derived(chips.length);
	const cast = $derived(chipCast(n));
	const reach = (d: number) => {
		const [a, b, c, e] = view.m;
		return [(d / 2) * (Math.abs(a) + Math.abs(c)), (d / 2) * (Math.abs(b) + Math.abs(e))];
	};
	const box = $derived.by(() => {
		const parts: [number, number, number][] = [
			...[-3, 3].flatMap((x) => [-3, 3].map((y) => [x, y, 2 * R] as [number, number, number]))
		];
		if (grounded) parts.push([cast.x, cast.y, cast.s], [0.8, 1.4, 33]);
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

	/** The ellipse a unit circle lying flat becomes, for SVG arcs. */
	const ellipse = $derived.by(() => {
		const [a, b, c, e] = view.m;
		const t = Math.atan2(2 * (a * c + b * e), a * a + b * b - c * c - e * e) / 2;
		const u = [a * Math.cos(t) + c * Math.sin(t), b * Math.cos(t) + e * Math.sin(t)];
		const w = [c * Math.cos(t) - a * Math.sin(t), e * Math.cos(t) - b * Math.sin(t)];
		return {
			rx: Math.hypot(u[0]!, u[1]!),
			ry: Math.hypot(w[0]!, w[1]!),
			rot: (Math.atan2(u[1]!, u[0]!) * 180) / Math.PI,
			sweep: a * e - b * c > 0 ? 1 : 0
		};
	});
	/** Paths on a circle lying flat round (`x`, `y`), `h` up; degrees clockwise from its back. */
	function flat(x: number, y: number, h: number) {
		const [vx, vy] = view.at(x, y, h);
		const cx = vx - box.left;
		const cy = vy - box.top;
		const [a, b, c, e] = view.m;
		const pt = (r: number, deg: number) => {
			const t = (deg * Math.PI) / 180;
			const lx = r * Math.sin(t);
			const ly = -r * Math.cos(t);
			return `${f(cx + a * lx + c * ly)},${f(cy + b * lx + e * ly)}`;
		};
		const { rx, ry, rot, sweep } = ellipse;
		const arc = (r: number, deg: number, back = false) =>
			`A${f(r * rx)},${f(r * ry)} ${f(rot)} 0 ${back ? 1 - sweep : sweep} ${pt(r, deg)}`;
		const disc = (r: number) => `M${pt(r, 0)}${arc(r, 180)}${arc(r, 360)}Z`;
		return {
			matrix: `matrix(${[a, b, c, e, cx, cy].map((k) => k.toFixed(4)).join(' ')})`,
			disc,
			ring: (r0: number, r1: number) => disc(r1) + disc(r0),
			wedge: (r0: number, r1: number, from: number, to: number) =>
				`M${pt(r0, from)}L${pt(r1, from)}${arc(r1, to)}L${pt(r0, to)}${arc(r0, from, true)}Z`
		};
	}

	const facing = $derived.by(() => {
		const mid = (Math.atan2(view.eye[0], -view.eye[1]) * 180) / Math.PI;
		return [mid - 90, mid + 90] as const;
	});
	function rim(x: number, y: number, h: number, a: number, b: number) {
		const steps = Math.max(2, Math.ceil(Math.abs(b - a) / 7.5));
		return Array.from({ length: steps + 1 }, (_, i) => {
			const t = ((a + ((b - a) * i) / steps) * Math.PI) / 180;
			const [px, py] = view.at(x + R * Math.sin(t), y - R * Math.cos(t), h);
			return `${f(px - box.left)},${f(py - box.top)}`;
		});
	}
	const band = (x: number, y: number, z: number, a: number, b: number) =>
		`M${[...rim(x, y, z, a, b), ...rim(x, y, z + T, b, a)].join('L')}Z`;

	const shadows = $derived.by(() => {
		const c = flat(cast.x, cast.y, 0);
		const k = flat(0.8, 1.4, 0);
		return {
			cast: c.disc(cast.s / 2),
			castAt: c.matrix,
			contact: k.disc(16.5),
			contactAt: k.matrix
		};
	});

	const layers = $derived.by(() => {
		const rnd = seeded(seed);
		const [from, to] = facing;
		return chips.map((d, i) => {
			const x = (rnd() - 0.5) * 4.5;
			const y = (rnd() - 0.5) * 4.5;
			const r = Math.floor(rnd() * 360);
			const z = i * T;
			const face = flat(x, y, z + T);
			const inserts = INSERTS.flatMap((s) =>
				[-360, 0, 360].flatMap((wrap) => {
					const a = Math.max(from, s + r + wrap);
					const b = Math.min(to, s + r + wrap + INSERT_DEG);
					return a < b ? [band(x, y, z, a, b)] : [];
				})
			);
			return {
				d,
				colour: CHIP_COLOR[d]!,
				edge: band(x, y, z, from, to),
				inserts: inserts.join(''),
				bevel: `M${rim(x, y, z + T - 0.4, from, to).join('L')}`,
				seam: `M${rim(x, y, z + 0.3, from, to).join('L')}`,
				at: face.matrix,
				shadow: face.disc(R + 0.5),
				face: face.disc(R),
				stripes: INSERTS.map((s) => face.wedge(0.61 * CORNER, R, s + r, s + r + INSERT_DEG)).join(
					''
				),
				line: face.ring(0.545 * CORNER, 0.59 * CORNER)
			};
		});
	});
</script>

<svg
	class="stand"
	style:left="{f(box.left)}px"
	style:top="{f(box.top)}px"
	width={f(box.w)}
	height={f(box.h)}
	viewBox="0 0 {f(box.w)} {f(box.h)}"
	aria-hidden="true"
>
	<defs>
		<linearGradient id="{uid}-edge" x1="0" x2="1" y1="0" y2="0">
			<stop offset="0" stop-color="#000" stop-opacity="0.55" />
			<stop offset="0.16" stop-color="#000" stop-opacity="0.2" />
			<stop offset="0.36" stop-color="#fff" stop-opacity="0.16" />
			<stop offset="0.52" stop-color="#fff" stop-opacity="0" />
			<stop offset="0.84" stop-color="#000" stop-opacity="0.22" />
			<stop offset="1" stop-color="#000" stop-opacity="0.6" />
		</linearGradient>
		<!-- CSS `linear-gradient(170deg)` across a face's 30px box -->
		<linearGradient
			id="{uid}-face"
			gradientUnits="userSpaceOnUse"
			x1="-3.02"
			y1="-17.12"
			x2="3.02"
			y2="17.12"
		>
			<stop offset="0" stop-color="#fff" stop-opacity="0.16" />
			<stop offset="0.5" stop-color="#fff" stop-opacity="0" />
			<stop offset="0.5" stop-color="#000" stop-opacity="0" />
			<stop offset="1" stop-color="#000" stop-opacity="0.1" />
		</linearGradient>
		{#each layers as c, i (i)}
			<linearGradient id="{uid}-face{i}" href="#{uid}-face" gradientTransform={c.at} />
		{/each}
		{#if grounded}
			<radialGradient
				id="{uid}-cast"
				gradientUnits="userSpaceOnUse"
				cx="0"
				cy="0"
				r={f(cast.s / Math.SQRT2)}
				gradientTransform={shadows.castAt}
			>
				<stop offset="0.48" stop-color="rgb(0, 14, 6)" stop-opacity={cast.a} />
				<stop offset="0.74" stop-color="rgb(0, 14, 6)" stop-opacity="0" />
			</radialGradient>
			<radialGradient
				id="{uid}-contact"
				gradientUnits="userSpaceOnUse"
				cx="0"
				cy="0"
				r={f(16.5 * Math.SQRT2)}
				gradientTransform={shadows.contactAt}
			>
				<stop offset="0.58" stop-color="#000" stop-opacity="0.55" />
				<stop offset="0.72" stop-color="#000" stop-opacity="0" />
			</radialGradient>
		{/if}
	</defs>
	{#if grounded}
		<path d={shadows.cast} fill="url(#{uid}-cast)" />
		<path d={shadows.contact} fill="url(#{uid}-contact)" />
	{/if}
	{#each layers as c, i (i)}
		<path d={c.edge} fill={c.colour} />
		<path d={c.inserts} fill="#efe4cf" />
		<path d={c.edge} fill="url(#{uid}-edge)" />
		<path class="seam" d={c.seam} />
		<path class="bevel" d={c.bevel} />
		<path d={c.shadow} fill="rgba(10, 4, 6, 0.35)" />
		<path d={c.face} fill={c.colour} />
		<path d={c.stripes} fill="rgba(255, 255, 255, 0.92)" />
		<path d={c.line} fill="rgba(10, 4, 6, 0.55)" fill-rule="evenodd" />
		{#if label && i === n - 1}
			<text class="label" transform={c.at} text-anchor="middle" dy="0.36em">{c.d}</text>
		{/if}
		<path d={c.face} fill="url(#{uid}-face{i})" />
	{/each}
</svg>

<style>
	.stand {
		position: absolute;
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
	/* `--fs`: the label's size, set by the pile */
	.label {
		font: var(--fs, 11px) var(--font-chunky);
		fill: #fff;
	}
</style>
