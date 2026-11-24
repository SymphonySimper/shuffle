/**
 * The dealer: a floating walnut TV with a dot-matrix face, and the amber beam
 * it does all its work with. This object owns the TV's pose (written by GSAP
 * tweens, read every frame by Tv.svelte), the beams, the pixels of anything
 * it is taking back, and the sparks; BeamLayer.svelte draws those on one
 * canvas. Everything is in stage pixels (see geometry.ts).
 *
 * The table calls: show() for a face, look() to turn towards someone, grab()
 * / release() for a beam, dissolve() to crumble something into the screen,
 * puff() for a landing. Whatever a beam holds (its `hold` elements) is
 * engulfed in its light: an amber glow that grows and fades with the grip.
 * With low effects on there are no beams or particles; the TV still turns and
 * changes face.
 */
import { gsap } from 'gsap';
import { beam } from '#lib/client/sound.svelte.ts';
import type { Face } from './faces';
import type { Pt } from './geometry';

/** The TV is drawn round this point; it leans about it. */
export const TV_PIVOT: Pt = [206, 102];
/** How far below the pivot the beam leaves the TV. */
const EXIT = 32;

export interface Beam {
	target: Pt | (() => Pt);
	/** 0..1: how far it has reached out. */
	grow: number;
	/** 0..1: how firmly it holds (the glow and ring round its end). */
	grip: number;
	power: number;
	/** 1: motes flow out along it; -1: they flow back into the TV. */
	flow: number;
	halo: number;
	seed: number;
	/** The elements it is holding, which glow while it does. */
	hold?: () => Iterable<Element | null | undefined>;
}
/** Things a beam can hold: elements, or a function giving them (asked every frame). */
export type Held = Element | Element[] | (() => Iterable<Element | null | undefined>);

/** The amber glow of something in the beam's grip, `e` 0..1. */
function engulfed(e: number) {
	const f = (n: number) => n.toFixed(2);
	return (
		`drop-shadow(0 0 ${f(1 + 2.5 * e)}px rgba(255,214,120,${f(0.95 * e)})) ` +
		`drop-shadow(0 0 ${f(9 * e)}px rgba(255,160,30,${f(0.7 * e)})) ` +
		`sepia(${f(0.25 * e)}) saturate(${f(1 + 0.6 * e)}) brightness(${f(1 + 0.2 * e)})`
	);
}
interface Bit {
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
	group: { left: number; done: () => void };
}
interface Spark {
	x: number;
	y: number;
	vx: number;
	vy: number;
	t: number;
	life: number;
	r: number;
}
interface Ring {
	x: number;
	y: number;
	w: number;
	t: number;
}

const held = (h?: Held): Beam['hold'] =>
	h === undefined ? undefined : typeof h === 'function' ? h : () => (Array.isArray(h) ? h : [h]);
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const ease2in = (t: number) => t * t;
const easeOut = (t: number) => 1 - (1 - t) * (1 - t);

export class Dealer {
	face = $state<Face>('idle');
	/** The TV's pose. */
	readonly pose = {
		bob: 0,
		tilt: 0,
		dx: 0,
		sq: 1,
		sway: 0,
		antL: 0,
		antR: 0,
		flash: 0,
		tip: 0,
		/** Extra lift and turn for reactions (a hop when poked, a stretch when yawning). */
		hop: 0,
		spin: 0
	};
	clock = 0;
	private beams = new Set<Beam>();
	private bits: Bit[] = [];
	private sparks: Spark[] = [];
	private rings: Ring[] = [];
	private frames = new Set<(dt: number) => void>();
	private revert: gsap.core.Tween | null = null;
	/** When each beam sound last played, so a burst of beams is one sound, not six. */
	private heard = { reach: 0, absorb: 0 };
	/** Elements glowing right now (their inline filter is ours). */
	private lit = new Set<HTMLElement>();

	constructor(private low: () => boolean) {}

	/** Start the clock, the idle bob and the blinking. Returns a stop function. */
	start() {
		const tick = (_time: number, deltaMs: number) => {
			const dt = Math.min(deltaMs, 50) / 1000;
			this.clock += dt;
			this.step(dt);
			this.engulf();
			this.frames.forEach((f) => f(dt));
		};
		gsap.ticker.add(tick);
		const idle = [
			gsap.to(this.pose, { bob: -3.4, duration: 1.5, yoyo: true, repeat: -1, ease: 'sine.inOut' }),
			gsap.to(this.pose, { sway: 3, duration: 1.1, yoyo: true, repeat: -1, ease: 'sine.inOut' })
		];
		let blinker: gsap.core.Tween;
		const blink = () => {
			blinker = gsap.delayedCall(rnd(2.2, 4.2), () => {
				if (this.face === 'idle') {
					this.face = 'blink';
					gsap.delayedCall(0.13, () => this.face === 'blink' && (this.face = 'idle'));
				}
				blink();
			});
		};
		blink();
		return () => {
			gsap.ticker.remove(tick);
			idle.forEach((t) => t.kill());
			blinker.kill();
			gsap.killTweensOf(this.pose);
			this.beams.clear();
			this.engulf();
			this.bits = [];
			this.sparks = [];
			this.rings = [];
		};
	}

	/** Run `f` every frame (with the frame's seconds); returns an unsubscribe. */
	onFrame(f: (dt: number) => void) {
		this.frames.add(f);
		return () => void this.frames.delete(f);
	}

	/** Low effects (or reduced motion): the TV holds still apart from turning. */
	get calm() {
		return this.low();
	}
	/** Anything for the canvas to draw? */
	get busy() {
		return (
			this.beams.size > 0 || this.bits.length > 0 || this.sparks.length > 0 || this.rings.length > 0
		);
	}

	// ---- face and pose ----------------------------------------------------------------

	/** Show a face; with `seconds`, go back to idle after that long. */
	show(face: Face, seconds = 0) {
		this.revert?.kill();
		this.revert = null;
		this.face = face;
		if (seconds) this.revert = gsap.delayedCall(seconds, () => (this.face = 'idle'));
	}
	/** Lean towards stage x, and look that way if the face is a plain one. */
	look(x: number) {
		gsap.to(this.pose, {
			tilt: clamp((x - TV_PIVOT[0]) / 11, -10, 10),
			dx: clamp((x - TV_PIVOT[0]) / 20, -6, 6),
			duration: this.low() ? 0.3 : 0.9,
			ease: this.low() ? 'power2.out' : 'elastic.out(1,.55)',
			overwrite: 'auto'
		});
		if (['idle', 'left', 'right', 'down', 'blink'].includes(this.face) && !this.revert)
			this.face = x < TV_PIVOT[0] - 50 ? 'left' : x > TV_PIVOT[0] + 50 ? 'right' : 'down';
	}
	// ---- waiting and being poked -----------------------------------------------------------

	private dozing: gsap.core.Timeline | null = null;
	/**
	 * Someone is taking their time: the screen becomes a clock whose hand ticks
	 * round, and every so often the TV stretches and yawns. Off goes back to idle.
	 */
	doze(on: boolean) {
		this.wantDoze = on;
		this.dozeNow(on);
	}
	private wantDoze = false;
	private dozeNow(on: boolean) {
		if (on === !!this.dozing) return;
		this.dozing?.kill();
		this.dozing = null;
		if (!on) {
			if (this.face.startsWith('clock') || this.face === 'yawn') this.face = 'idle';
			gsap.to(this.pose, { hop: 0, spin: 0, duration: 0.3 });
			return;
		}
		const calm = this.low();
		// Now and then, not all the time: the clock's hand goes round once, then it
		// rests for a good while, yawns once, rests again, and starts over.
		const tl = gsap.timeline({ repeat: -1 });
		for (let i = 0; i < 4; i++) tl.call(() => void (this.face = `clock${i}` as Face), [], '+=0.8');
		tl.call(() => void (this.face = 'idle'), [], '+=0.8');
		tl.call(() => void (this.face = 'yawn'), [], '+=12');
		if (!calm)
			tl.to(this.pose, { hop: -5, sq: 1.08, spin: -4, duration: 0.7, ease: 'sine.inOut' }, '<').to(
				this.pose,
				{ hop: 0, sq: 1, spin: 0, duration: 0.6, ease: 'sine.inOut' }
			);
		else tl.to({}, { duration: 1.3 });
		tl.call(() => void (this.face = 'idle'), [], '+=0.2');
		tl.to({}, { duration: 14 });
		this.dozing = tl;
	}
	/** Tapped: it jumps, and pulls a face (unimpressed, a grin or heart eyes; woken up, just unimpressed). */
	poke() {
		const wasDozing = !!this.dozing;
		this.dozeNow(false);
		const faces: Face[] = wasDozing ? ['meh'] : ['meh', 'happy', 'love'];
		this.show(faces[Math.floor(Math.random() * faces.length)]!, 1.3);
		beam('reach', { volume: 0.35 });
		if (wasDozing) gsap.delayedCall(1.6, () => this.wantDoze && this.dozeNow(true));
		if (this.low()) return;
		this.kick(1.3);
		gsap.fromTo(
			this.pose,
			{ hop: -16 },
			{ hop: 0, duration: 0.9, ease: 'bounce.out', overwrite: 'auto' }
		);
		gsap.fromTo(
			this.pose,
			{ spin: (Math.random() < 0.5 ? -1 : 1) * 12 },
			{ spin: 0, duration: 1.2, ease: 'elastic.out(1.3,.3)' }
		);
		const [x, y] = this.source();
		for (let i = 0; i < 6; i++) this.spark([x + rnd(-30, 30), y - rnd(10, 60)]);
	}

	/** Back to the middle, idle face. */
	rest() {
		this.look(TV_PIVOT[0]);
		if (!this.revert) this.face = 'idle';
	}
	/** A little recoil: the TV squashes and its antennas twang. */
	kick(power = 1) {
		if (this.low()) return;
		gsap.fromTo(
			this.pose,
			{ sq: 1 - 0.07 * power },
			{ sq: 1, duration: 0.6, ease: 'elastic.out(1.2,.35)' }
		);
		gsap.fromTo(
			this.pose,
			{ antL: -16 * power },
			{ antL: 0, duration: 1, ease: 'elastic.out(1.4,.22)' }
		);
		gsap.fromTo(
			this.pose,
			{ antR: 14 * power },
			{ antR: 0, duration: 1.1, ease: 'elastic.out(1.4,.2)' }
		);
	}
	/** Where the beam leaves the TV, following its lean and bob. */
	source(): Pt {
		const a = (this.pose.tilt * Math.PI) / 180;
		return [
			TV_PIVOT[0] - Math.sin(a) * EXIT + this.pose.dx,
			TV_PIVOT[1] + Math.cos(a) * EXIT + this.pose.bob
		];
	}

	// ---- the beam ------------------------------------------------------------------------

	/** Reach out and hold `target` (a point, or a function for a moving one). */
	grab(
		target: Pt | (() => Pt),
		opts: { halo?: number; flow?: number; power?: number; quiet?: boolean; hold?: Held } = {}
	): Beam | null {
		if (this.low()) return null;
		const b: Beam = {
			target,
			grow: 0,
			grip: 0,
			power: opts.power ?? 1,
			flow: opts.flow ?? 1,
			halo: opts.halo ?? 14,
			seed: rnd(0, 100),
			hold: held(opts.hold)
		};
		this.beams.add(b);
		if (!opts.quiet) this.hum('reach', 0.55 * b.power);
		gsap.to(b, { grow: 1, duration: 0.32, ease: 'power3.out' });
		gsap.to(b, { grip: 1, duration: 0.5, delay: 0.18, ease: 'elastic.out(1,.5)' });
		gsap.to(this.pose, { tip: 1, duration: 0.15 });
		this.kick(0.6 * b.power);
		return b;
	}
	/** Let go: the beam pulls back into the TV. */
	release(b: Beam | null) {
		if (!b || !this.beams.has(b)) return;
		gsap.killTweensOf(b);
		gsap.to(b, {
			grow: 0,
			grip: 0,
			duration: 0.34,
			ease: 'power2.in',
			onComplete: () => {
				this.beams.delete(b);
				if (!this.beams.size) gsap.to(this.pose, { tip: 0, duration: 0.3 });
			}
		});
	}

	private hum(kind: 'reach' | 'absorb', volume: number) {
		const now = performance.now();
		if (now - this.heard[kind] < (kind === 'reach' ? 120 : 200)) return;
		this.heard[kind] = now;
		beam(kind, { volume });
	}

	// ---- particles -------------------------------------------------------------------------

	/** Crumble a w x h thing at `at` into pixels that swirl up into the screen. */
	dissolve(at: Pt, w: number, h: number, colors: string[], n = 20): Promise<void> {
		if (this.low()) return Promise.resolve();
		return new Promise((done) => {
			const group = {
				left: n,
				done: () => {
					gsap.fromTo(this.pose, { flash: 0.45 }, { flash: 0, duration: 0.5, ease: 'power2.out' });
					this.hum('absorb', 0.5);
					this.kick(0.35);
					done();
				}
			};
			for (let i = 0; i < n; i++)
				this.bits.push({
					x: at[0] + rnd(-w / 2, w / 2),
					y: at[1] + rnd(-h / 2, h / 2),
					jx: rnd(-6, 6),
					jy: -rnd(3, 12),
					side: (Math.random() < 0.5 ? -1 : 1) * rnd(20, 50),
					c: colors[i % colors.length]!,
					s: rnd(2, 3.6),
					t: 0,
					wait: rnd(0, 0.22),
					dur: rnd(0.6, 0.85),
					group
				});
		});
	}
	/** A soft ring and a few motes where something lands. */
	puff(at: Pt, w: number) {
		if (this.low()) return;
		this.rings.push({ x: at[0], y: at[1], w, t: 0 });
		for (let i = 0; i < 4; i++) {
			const a = rnd(0, Math.PI * 2);
			this.sparks.push({
				x: at[0],
				y: at[1],
				vx: Math.cos(a) * w * 1.2,
				vy: Math.sin(a) * w * 0.4 - 8,
				t: 0,
				life: rnd(0.4, 0.7),
				r: rnd(1, 1.8)
			});
		}
	}
	/** One glowing mote at a point (trails behind things in flight). */
	spark(at: Pt) {
		if (this.low()) return;
		this.sparks.push({
			x: at[0] + rnd(-3, 3),
			y: at[1] + rnd(-3, 3),
			vx: rnd(-8, 8),
			vy: rnd(4, 14),
			t: 0,
			life: rnd(0.45, 0.8),
			r: rnd(1.2, 2.4)
		});
	}

	/** Light up whatever the beams hold, as firmly as they hold it; put out the rest. */
	private engulf() {
		if (!this.lit.size && ![...this.beams].some((b) => b.hold)) return;
		const now = new Map<HTMLElement, number>();
		for (const b of this.beams) {
			const e = b.grip * b.grow;
			if (!b.hold || e < 0.02) continue;
			for (const el of b.hold())
				if (el instanceof HTMLElement) now.set(el, Math.max(now.get(el) ?? 0, Math.min(1, e)));
		}
		for (const el of this.lit) if (!now.has(el)) el.style.filter = '';
		const pulse = 0.88 + 0.12 * Math.sin(this.clock * 9);
		for (const [el, e] of now) el.style.filter = engulfed(e * pulse);
		this.lit = new Set(now.keys());
	}

	private step(dt: number) {
		for (const s of this.sparks) {
			s.t += dt;
			s.x += s.vx * dt;
			s.y += s.vy * dt;
		}
		this.sparks = this.sparks.filter((s) => s.t < s.life);
		for (const r of this.rings) r.t += dt;
		this.rings = this.rings.filter((r) => r.t < 0.5);
		for (const b of this.bits) {
			b.t += dt;
			if (b.t >= b.wait + 0.2 + b.dur) {
				b.group.left--;
				if (b.group.left === 0) b.group.done();
			}
		}
		this.bits = this.bits.filter((b) => b.t < b.wait + 0.2 + b.dur);
	}

	// ---- drawing (called by BeamLayer) --------------------------------------------------------

	private mote: HTMLCanvasElement | null = null;
	private moteSprite() {
		if (this.mote) return this.mote;
		const c = document.createElement('canvas');
		c.width = c.height = 32;
		const g = c.getContext('2d')!;
		const r = g.createRadialGradient(16, 16, 0, 16, 16, 16);
		r.addColorStop(0, '#fffbe8');
		r.addColorStop(0.4, 'rgba(255,212,106,.9)');
		r.addColorStop(1, 'rgba(255,182,39,0)');
		g.fillStyle = r;
		g.fillRect(0, 0, 32, 32);
		return (this.mote = c);
	}

	draw(ctx: CanvasRenderingContext2D) {
		const mote = this.moteSprite();
		const S0 = this.source();
		ctx.globalCompositeOperation = 'lighter';
		for (const b of this.beams) this.drawBeam(ctx, b, mote);
		for (const r of this.rings) {
			const k = easeOut(r.t / 0.5);
			ctx.strokeStyle = `rgba(255,212,106,${(0.8 * (1 - k)).toFixed(3)})`;
			ctx.lineWidth = 1.4;
			ctx.beginPath();
			ctx.ellipse(r.x, r.y, r.w * (0.3 + 0.6 * k), r.w * (0.12 + 0.2 * k), 0, 0, Math.PI * 2);
			ctx.stroke();
		}
		for (const s of this.sparks) {
			const k = s.t / s.life;
			const r = s.r * (1 - k) * 2.2;
			ctx.globalAlpha = 1 - k;
			ctx.drawImage(mote, s.x - r, s.y - r, r * 2, r * 2);
		}
		ctx.globalAlpha = 1;
		ctx.globalCompositeOperation = 'source-over';
		for (const b of this.bits) {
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
				// swirl along a curve that bows out to one side, into the screen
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

	private drawBeam(ctx: CanvasRenderingContext2D, b: Beam, mote: HTMLCanvasElement) {
		const S = this.source();
		const T = typeof b.target === 'function' ? b.target() : b.target;
		const d = Math.hypot(T[0] - S[0], T[1] - S[1]);
		const k = Math.min(70, d * 0.5);
		const t = this.clock + b.seed;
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
		// the grip: a soft pool and a turning ring round whatever it holds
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
		// motes riding the stream
		for (let i = 0; i < 9; i++) {
			const u = (((t * 0.9 * b.flow + i / 9) % 1) + 1) % 1;
			if (u > b.grow) continue;
			const p = at(u);
			const off =
				Math.sin(t * 5 + i * 2.1) * ws[Math.round((u / Math.max(b.grow, 0.01)) * N)]! * 0.8;
			const r = (1.2 + (i % 3) * 0.6) * (0.6 + u) * 2;
			ctx.globalAlpha = 0.4 + 0.6 * Math.sin(u * Math.PI);
			ctx.drawImage(mote, p[0] + off - r, p[1] - r, r * 2, r * 2);
		}
		ctx.globalAlpha = 1;
	}
}

/** Fill a ribbon along `pts` with half-widths `ws * scale + add`, rounded at its tip. */
function ribbon(
	ctx: CanvasRenderingContext2D,
	pts: Pt[],
	ws: number[],
	scale: number,
	add: number,
	fill: string
) {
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
