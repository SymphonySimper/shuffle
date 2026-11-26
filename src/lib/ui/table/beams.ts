import type { Pt } from './geometry';

export interface Spark {
	x: number;
	y: number;
	vx: number;
	vy: number;
	t: number;
	life: number;
	r: number;
	/** Gravity, for tears. */
	g?: number;
}
export interface Ring {
	x: number;
	y: number;
	w: number;
	t: number;
}
/** A bit of something dissolving, flying up into Telly. */
export interface Fleck {
	x: number;
	y: number;
	jx: number;
	jy: number;
	side: number;
	c: string;
	s: number;
	t: number;
	wait: number;
	dur: number;
}
export interface Shot {
	target: Pt;
	grow: number;
	grip: number;
	power: number;
	flow: number;
	halo: number;
	seed: number;
	/** Something passes in front of it (`Scene.covers`). */
	covered: boolean;
}
/** One frame of the beam layer, as plain data a worker can be sent. */
export interface Scene {
	source: Pt;
	clock: number;
	shots: Shot[];
	covers: Pt[][];
	rings: Ring[];
	sparks: Spark[];
	bits: Fleck[];
}

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
type Mote = OffscreenCanvas | HTMLCanvasElement;

const ease2in = (t: number) => t * t;
const easeOut = (t: number) => 1 - (1 - t) * (1 - t);

let sprite: Mote | null = null;
function mote(): Mote {
	if (sprite) return sprite;
	const c =
		typeof OffscreenCanvas === 'function'
			? new OffscreenCanvas(32, 32)
			: Object.assign(document.createElement('canvas'), { width: 32, height: 32 });
	const g = c.getContext('2d') as Ctx;
	const r = g.createRadialGradient(16, 16, 0, 16, 16, 16);
	r.addColorStop(0, '#fffbe8');
	r.addColorStop(0.4, 'rgba(255,212,106,.9)');
	r.addColorStop(1, 'rgba(255,182,39,0)');
	g.fillStyle = r;
	g.fillRect(0, 0, 32, 32);
	return (sprite = c);
}

export function paint(ctx: Ctx, scene: Scene) {
	const dot = mote();
	const S0 = scene.source;
	ctx.globalCompositeOperation = 'lighter';
	// Beams with something in front of them first, then cut that out of the
	// canvas: the beam is drawn over the page, so cards it reaches between
	// would otherwise all sit behind it.
	for (const b of scene.shots) if (b.covered) shot(ctx, scene, b, dot);
	if (scene.covers.length) {
		ctx.globalCompositeOperation = 'destination-out';
		ctx.beginPath();
		for (const q of scene.covers) {
			ctx.moveTo(q[0]![0], q[0]![1]);
			for (const p of q) ctx.lineTo(p[0], p[1]);
			ctx.closePath();
		}
		ctx.fill('nonzero');
		ctx.globalCompositeOperation = 'lighter';
	}
	for (const b of scene.shots) if (!b.covered) shot(ctx, scene, b, dot);
	for (const r of scene.rings) {
		const k = easeOut(r.t / 0.5);
		ctx.strokeStyle = `rgba(255,212,106,${(0.8 * (1 - k)).toFixed(3)})`;
		ctx.lineWidth = 1.4;
		ctx.beginPath();
		ctx.ellipse(r.x, r.y, r.w * (0.3 + 0.6 * k), r.w * (0.12 + 0.2 * k), 0, 0, Math.PI * 2);
		ctx.stroke();
	}
	for (const s of scene.sparks) {
		const k = s.t / s.life;
		const r = s.r * (1 - k) * 2.2;
		ctx.globalAlpha = 1 - k;
		ctx.drawImage(dot, s.x - r, s.y - r, r * 2, r * 2);
	}
	ctx.globalAlpha = 1;
	ctx.globalCompositeOperation = 'source-over';
	for (const b of scene.bits) {
		let x: number,
			y: number,
			s = b.s,
			c = b.c,
			a = 1;
		if (b.t < b.wait) {
			x = b.x;
			y = b.y;
		} else if (b.t < b.wait + 0.2) {
			const k = easeOut((b.t - b.wait) / 0.2);
			x = b.x + b.jx * k;
			y = b.y + b.jy * k;
		} else {
			const k = ease2in(Math.min(1, (b.t - b.wait - 0.2) / b.dur));
			const p0: Pt = [b.x + b.jx, b.y + b.jy];
			const p2: Pt = [S0[0], S0[1] - 10];
			const p1: Pt = [(p0[0] + p2[0]) / 2 + b.side, (p0[1] + p2[1]) / 2];
			const u = 1 - k;
			x = u * u * p0[0] + 2 * u * k * p1[0] + k * k * p2[0];
			y = u * u * p0[1] + 2 * u * k * p1[1] + k * k * p2[1];
			s = b.s * (1 - 0.7 * k);
			if (k > 0.55) c = k > 0.8 ? '#ffe08a' : '#ffc54a';
			a = k > 0.9 ? (1 - k) * 10 : 1;
		}
		ctx.globalAlpha = a;
		ctx.fillStyle = c;
		ctx.fillRect(x - s / 2, y - s / 2, s, s);
	}
	ctx.globalAlpha = 1;
}

function shot(ctx: Ctx, scene: Scene, b: Shot, dot: Mote) {
	const S = scene.source;
	const T = b.target;
	const d = Math.hypot(T[0] - S[0], T[1] - S[1]);
	const k = Math.min(70, d * 0.5);
	const t = scene.clock + b.seed;
	const sway1 = Math.sin(t * 1.9) * 14 + Math.sin(t * 3.3) * 5;
	const sway2 = Math.cos(t * 1.4) * 10;
	const P1: Pt = [S[0] + sway1, S[1] + k];
	const P2: Pt = [T[0] + sway2, T[1] - k * 0.9];
	const at = (u: number): Pt => {
		const v = 1 - u;
		return [
			v * v * v * S[0] + 3 * v * v * u * P1[0] + 3 * v * u * u * P2[0] + u * u * u * T[0],
			v * v * v * S[1] + 3 * v * v * u * P1[1] + 3 * v * u * u * P2[1] + u * u * u * T[1]
		];
	};
	const N = 24;
	const pts: Pt[] = [];
	const ws: number[] = [];
	for (let i = 0; i <= N; i++) {
		const u = (i / N) * b.grow;
		pts.push(at(u));
		const wave = 1 + 0.22 * Math.sin(u * 16 - t * 11 * b.flow) + 0.1 * Math.sin(u * 37 + t * 7);
		ws.push((1.1 + 4.6 * u ** 1.5 + 3.2 * b.grip * u ** 6) * b.power * wave);
	}
	const pulse = 0.85 + 0.15 * Math.sin(t * 9);
	ribbon(ctx, pts, ws, 2.6, 2, `rgba(255,170,40,${(0.16 * pulse).toFixed(3)})`);
	ribbon(ctx, pts, ws, 1.6, 1, 'rgba(255,182,50,0.22)');
	ribbon(ctx, pts, ws, 1, 0, 'rgba(255,196,77,0.7)');
	ribbon(ctx, pts, ws, 0.32, 0, 'rgba(255,246,216,0.9)');
	const g = b.grip;
	if (g > 0.02) {
		ctx.save();
		ctx.translate(T[0], T[1] + 4);
		ctx.scale(1, 0.42);
		const r = b.halo * 1.7 * g;
		const pool = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
		pool.addColorStop(0, 'rgba(255,212,106,.5)');
		pool.addColorStop(0.6, 'rgba(255,182,39,.16)');
		pool.addColorStop(1, 'rgba(255,182,39,0)');
		ctx.fillStyle = pool;
		ctx.fillRect(-r, -r, r * 2, r * 2);
		ctx.restore();
		ctx.setLineDash([4, 6]);
		ctx.lineDashOffset = -t * 40;
		ctx.strokeStyle = `rgba(255,212,106,${(0.9 * g).toFixed(3)})`;
		ctx.lineWidth = 1.3;
		ctx.beginPath();
		const rr = b.halo * g * (1 + 0.06 * Math.sin(t * 6));
		ctx.ellipse(T[0], T[1] + 2, rr, rr * 0.4, 0, 0, Math.PI * 2);
		ctx.stroke();
		ctx.setLineDash([]);
	}
	for (let i = 0; i < 9; i++) {
		const u = (((t * 0.9 * b.flow + i / 9) % 1) + 1) % 1;
		if (u > b.grow) continue;
		const p = at(u);
		const off = Math.sin(t * 5 + i * 2.1) * ws[Math.round((u / Math.max(b.grow, 0.01)) * N)]! * 0.8;
		const r = (1.2 + (i % 3) * 0.6) * (0.6 + u) * 2;
		ctx.globalAlpha = 0.4 + 0.6 * Math.sin(u * Math.PI);
		ctx.drawImage(dot, p[0] + off - r, p[1] - r, r * 2, r * 2);
	}
	ctx.globalAlpha = 1;
}

function ribbon(ctx: Ctx, pts: Pt[], ws: number[], scale: number, add: number, fill: string) {
	const l: Pt[] = [];
	const r: Pt[] = [];
	for (let i = 0; i < pts.length; i++) {
		const a = pts[Math.max(0, i - 1)]!;
		const c = pts[Math.min(pts.length - 1, i + 1)]!;
		let nx = -(c[1] - a[1]);
		let ny = c[0] - a[0];
		const n = Math.hypot(nx, ny) || 1;
		nx /= n;
		ny /= n;
		const w = ws[i]! * scale + add;
		l.push([pts[i]![0] + nx * w, pts[i]![1] + ny * w]);
		r.push([pts[i]![0] - nx * w, pts[i]![1] - ny * w]);
	}
	const tip = pts[pts.length - 1]!;
	const wt = ws[ws.length - 1]! * scale + add;
	ctx.fillStyle = fill;
	ctx.beginPath();
	ctx.moveTo(l[0]![0], l[0]![1]);
	for (const p of l) ctx.lineTo(p[0], p[1]);
	ctx.arc(
		tip[0],
		tip[1],
		wt,
		Math.atan2(l.at(-1)![1] - tip[1], l.at(-1)![0] - tip[0]),
		Math.atan2(r.at(-1)![1] - tip[1], r.at(-1)![0] - tip[0]),
		true
	);
	for (let i = r.length - 1; i >= 0; i--) ctx.lineTo(r[i]![0], r[i]![1]);
	ctx.closePath();
	ctx.fill();
}
