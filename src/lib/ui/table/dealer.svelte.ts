import { gsap } from 'gsap';
import { beam, voice, type Voice } from '#lib/client/sound.svelte.ts';
import { FACES, scroll, type Face, type Rows } from './faces';
import type { Pt } from './geometry';

export const TV_PIVOT: Pt = [206, 102];
const EXIT = 32;
const ALL_IN = scroll('ALL IN');
const BOK = scroll('BOK BOK');
const BYE = scroll('BYE BYE');

/** What he does to someone who folds. */
export const TAUNTS = ['chicken', 'cackle', 'raspberry', 'gobble'] as const;
export type Taunt = (typeof TAUNTS)[number];
/** With low effects each taunt is one still face and one sound. */
const STILL: Record<Taunt, [Face, Voice]> = {
	chicken: ['chick', 'bok'],
	cackle: ['cackle', 'giggle'],
	raspberry: ['rasp1', 'brrt'],
	gobble: ['wink', 'bye']
};

export interface Beam {
	target: Pt | (() => Pt);
	grow: number;
	grip: number;
	power: number;
	flow: number;
	halo: number;
	seed: number;
	hold?: () => Iterable<Element | null | undefined>;
	/** outlines of what passes in front of the beam's tip (cards circling it) */
	cover?: () => Pt[][];
}
export type Held = Element | Element[] | (() => Iterable<Element | null | undefined>);

/**
 * His idle float: a bob and an antenna sway, each an endless sine back and
 * forth. The GPU runs it (Tv.svelte), so it costs the page nothing per frame;
 * `idleBob()` works out where he is for the beam.
 */
export const IDLE = { bob: -3.4, bobMs: 1500, sway: 3, swayMs: 1100 };
/** Where an endless back-and-forth sine of `period` ms is at `ms` in, from 0 to 1. */
export function yoyo(ms: number, period: number) {
	const c = Math.max(0, ms) / period;
	const f = c - Math.floor(c);
	return (1 - Math.cos(Math.PI * (Math.floor(c) % 2 ? 1 - f : f))) / 2;
}

/** how many brightnesses the beam's glow fades through */
const GLOW_STEPS = 3;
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
	/** Gravity, for tears. */
	g?: number;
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
	/** Overrides the face while set: frames of scrolling text. */
	screen = $state<Rows | null>(null);
	/** The wait before the next deal, under any scrolling text but over his face. */
	count = $state<Rows | null>(null);
	/** Loan shark mode: red dots on red glass while a broke player decides. */
	evil = $state(false);
	readonly pose = {
		tilt: 0,
		dx: 0,
		sq: 1,
		antL: 0,
		antR: 0,
		flash: 0,
		tip: 0,
		hop: 0,
		spin: 0,
		red: 0,
		leanX: 0,
		leanY: 0,
		leanT: 0,
		zoom: 1
	};
	clock = 0;
	/** when his idle float began, on the page's clock (`performance.now()`) */
	readonly idleStart = performance.now();
	private beams = new Set<Beam>();
	private bits: Bit[] = [];
	private sparks: Spark[] = [];
	private rings: Ring[] = [];
	private frames = new Set<(dt: number) => void>();
	private revert: gsap.core.Tween | null = null;
	private heard = { reach: 0, absorb: 0 };
	private lit = new Set<HTMLElement>();
	/** how brightly each lit element glows now, in GLOW_STEPS */
	private glows = new Map<HTMLElement, number>();
	/** The face he holds while watching an all-in player. */
	private watching: Face | null = null;
	private shouting: gsap.core.Timeline | null = null;
	private tempting: gsap.core.Timeline | null = null;
	private taunting: gsap.core.Timeline | null = null;

	constructor(private low: () => boolean) {}

	start() {
		const tick = (_time: number, deltaMs: number) => {
			const dt = Math.min(deltaMs, 50) / 1000;
			this.clock += dt;
			this.step(dt);
			this.engulf();
			this.frames.forEach((f) => f(dt));
		};
		gsap.ticker.add(tick);
		let blinker: gsap.core.Tween;
		const blink = () => {
			blinker = gsap.delayedCall(rnd(2.2, 4.2), () => {
				const open = this.watching ?? 'idle';
				if (this.face === open) {
					this.face = 'blink';
					gsap.delayedCall(
						0.13,
						() => this.face === 'blink' && (this.face = this.watching ?? 'idle')
					);
				}
				blink();
			});
		};
		blink();
		return () => {
			gsap.ticker.remove(tick);
			blinker.kill();
			this.shouting?.kill();
			this.tempting?.kill();
			this.taunting?.kill();
			gsap.killTweensOf(this.pose);
			this.beams.clear();
			this.engulf();
			this.bits = [];
			this.sparks = [];
			this.rings = [];
		};
	}

	onFrame(f: (dt: number) => void) {
		this.frames.add(f);
		return () => void this.frames.delete(f);
	}

	get calm() {
		return this.low();
	}
	get busy() {
		return (
			this.beams.size > 0 || this.bits.length > 0 || this.sparks.length > 0 || this.rings.length > 0
		);
	}

	show(face: Face, seconds = 0) {
		this.revert?.kill();
		this.revert = null;
		this.face = face;
		if (seconds)
			this.revert = gsap.delayedCall(seconds, () => {
				this.revert = null;
				this.face = this.watching ?? 'idle';
			});
	}

	/** Someone just went all in: a jump, a gasp, ALL IN across the screen. */
	shout() {
		this.hush();
		if (this.low()) return;
		this.dozeNow(false);
		this.shouting?.kill();
		const tl = gsap.timeline({ onComplete: () => void (this.screen = null) });
		tl.call(() => void (this.screen = FACES.wow), [], 0.2);
		tl.call(() => this.kick(1.4), [], 0.2);
		tl.to(this.pose, { hop: -22, duration: 0.24, ease: 'power2.out', overwrite: 'auto' }, 0.2)
			.to(this.pose, { hop: 0, duration: 0.65, ease: 'bounce.out' })
			.fromTo(
				this.pose,
				{ spin: -8 },
				{ spin: 0, duration: 1, ease: 'elastic.out(1.2,.35)' },
				0.25
			);
		tl.fromTo(this.pose, { flash: 0.6 }, { flash: 0, duration: 0.45, ease: 'power2.out' }, 0.25);
		ALL_IN.forEach((f, i) => tl.call(() => void (this.screen = f), [], 0.65 + i * 0.055));
		this.shouting = tl;
	}

	/**
	 * While someone is all in he turns his screen red and leans in to watch them
	 * (x on the stage); null when the hand is over.
	 */
	watch(x: number | null) {
		const calm = this.low();
		if (x !== null) this.hush();
		if (x === null) {
			if (!this.watching) return;
			this.watching = null;
			this.shouting?.kill();
			this.screen = null;
			if (this.face === 'keenL' || this.face === 'keenR') this.face = 'idle';
			gsap.to(this.pose, {
				red: 0,
				leanX: 0,
				leanY: 0,
				leanT: 0,
				duration: calm ? 0.01 : 0.7,
				ease: 'power2.inOut',
				overwrite: 'auto'
			});
			return;
		}
		const d = x - TV_PIVOT[0];
		const face: Face = d < 0 ? 'keenL' : 'keenR';
		const fresh = !this.watching;
		this.watching = face;
		this.dozeNow(false);
		if (!this.revert && this.face !== 'blink') this.face = face;
		const to = { leanX: clamp(d / 8, -16, 16), leanY: 6, leanT: clamp(d / 14, -8, 8) };
		if (calm) {
			gsap.killTweensOf(this.pose, 'red,leanX,leanY,leanT');
			Object.assign(this.pose, to, { red: 1 });
			return;
		}
		gsap.to(this.pose, { red: 1, duration: 0.25, delay: fresh ? 0.3 : 0, overwrite: 'auto' });
		gsap.to(this.pose, {
			...to,
			duration: 1,
			delay: fresh ? 0.5 : 0,
			ease: 'elastic.out(1,.6)',
			overwrite: 'auto'
		});
	}
	/**
	 * Loan shark: a broke player is deciding whether to borrow before the next
	 * hand. His screen goes red and he floats over to them (their seat on the
	 * stage), or drops in close and big when it is you (close). null when settled.
	 */
	tempt(at: Pt | null, close = false) {
		const calm = this.low();
		this.tempting?.kill();
		this.tempting = null;
		if (at !== null) this.hush();
		if (at === null) {
			if (!this.evil) return;
			this.evil = false;
			this.watching = null;
			if (this.face === 'scheme' || this.face === 'grin' || this.face === 'cash')
				this.face = 'idle';
			gsap.to(this.pose, {
				red: 0,
				leanX: 0,
				leanY: 0,
				leanT: 0,
				zoom: 1,
				duration: calm ? 0.01 : 0.8,
				ease: 'power2.inOut',
				overwrite: 'auto'
			});
			return;
		}
		const fresh = !this.evil;
		this.evil = true;
		this.dozeNow(false);
		this.watching = 'scheme';
		if (!this.revert) this.face = 'scheme';
		const dx = at[0] - TV_PIVOT[0];
		const dy = at[1] - TV_PIVOT[1];
		const to = close
			? { leanX: 0, leanY: 24, leanT: 0, zoom: 1.5 }
			: {
					leanX: clamp(dx * 0.3, -60, 60),
					leanY: clamp(dy * 0.15, 0, 70),
					leanT: clamp(dx / 12, -12, 12),
					zoom: 1.1
				};
		const flash: Face = close ? 'cash' : 'grin';
		const tl = gsap.timeline({ repeat: -1, delay: 1.6 });
		tl.call(() => void (this.face === 'scheme' && !this.revert && (this.face = flash)))
			.call(() => void (this.face === flash && (this.face = 'scheme')), [], '+=0.7')
			.to({}, { duration: 2.4 });
		this.tempting = tl;
		if (calm) {
			gsap.killTweensOf(this.pose, 'red,leanX,leanY,leanT,zoom');
			Object.assign(this.pose, to, { red: 1 });
			return;
		}
		gsap.to(this.pose, { red: 1, duration: 0.3, overwrite: 'auto' });
		gsap.to(this.pose, {
			...to,
			duration: 1.1,
			delay: fresh ? 0.2 : 0,
			ease: 'elastic.out(1,.6)',
			overwrite: 'auto'
		});
		if (fresh) this.kick(1.2);
	}
	look(x: number) {
		if (this.taunting) return;
		gsap.to(this.pose, {
			tilt: clamp((x - TV_PIVOT[0]) / 11, -10, 10),
			dx: clamp((x - TV_PIVOT[0]) / 20, -6, 6),
			duration: this.low() ? 0.3 : 0.9,
			ease: this.low() ? 'power2.out' : 'elastic.out(1,.55)',
			overwrite: 'auto'
		});
		if (
			['idle', 'left', 'right', 'down', 'blink'].includes(this.face) &&
			!this.revert &&
			!this.watching
		)
			this.face = x < TV_PIVOT[0] - 50 ? 'left' : x > TV_PIVOT[0] + 50 ? 'right' : 'down';
	}

	private dozing: gsap.core.Timeline | null = null;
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

	/**
	 * Someone folded: he has a go at them. `seat` is theirs on the stage;
	 * `close` is you, and he leans right into your screen.
	 */
	taunt(kind: Taunt, seat: Pt, close = false) {
		if (this.watching || this.evil) return;
		this.hush();
		this.dozeNow(false);
		const tl = gsap.timeline({ onComplete: () => this.hush() });
		this.taunting = tl;
		const face = (f: Face) => () => void (this.screen = FACES[f]);
		const say = (v: Voice, opts?: Parameters<typeof voice>[1]) => () => voice(v, opts);
		if (this.low()) {
			const [f, v] = STILL[kind];
			tl.call(face(f))
				.call(say(v, { seconds: 0.5 }))
				.to({}, { duration: 1.6 });
			return;
		}
		const dx = seat[0] - TV_PIVOT[0];
		const side = dx < 0 ? -1 : 1;
		const lean = close
			? { leanX: 0, leanY: 24, leanT: 0, zoom: 1.35 }
			: {
					leanX: clamp(dx * 0.2, -34, 34),
					leanY: clamp((seat[1] - TV_PIVOT[1]) * 0.08, 0, 24),
					leanT: clamp(dx / 14, -11, 11),
					zoom: 1.08
				};
		// a jab at them: deeper into your screen, or sideways at a seat
		const jab = close
			? { leanY: lean.leanY + 9 }
			: { leanX: lean.leanX + side * 7, leanT: lean.leanT + side * 5 };
		const towards = (ease = 'back.out(2)', duration = 0.45) =>
			tl.to(this.pose, { ...lean, duration, ease });
		const frames = (rows: Rows[], at: number, step = 0.05) =>
			rows.forEach((f, i) => tl.call(() => void (this.screen = f), [], at + i * step));

		switch (kind) {
			case 'chicken': {
				// chicken face, pecks at them with a cluck, flaps, BOK BOK
				tl.call(face('chick'));
				towards();
				for (let i = 0; i < 4; i++) {
					tl.call(face('peck')).call(say('bok', { volume: 0.4, pitch: 1 + (i % 2) * 0.08 }));
					tl.to(this.pose, {
						...jab,
						sq: 0.9,
						antL: -38,
						antR: 38,
						duration: 0.09,
						ease: 'power2.in'
					});
					tl.call(face('chick'));
					tl.to(this.pose, {
						...lean,
						sq: 1,
						antL: 8,
						antR: -8,
						duration: 0.14,
						ease: 'power2.out'
					});
				}
				const t = tl.duration();
				tl.to(
					this.pose,
					{ antL: -30, antR: 30, duration: 0.11, yoyo: true, repeat: 15, ease: 'sine.inOut' },
					t
				);
				frames(BOK, t);
				tl.call(say('bok', { volume: 0.4 }), [], t + 0.25);
				tl.call(say('bok', { volume: 0.4, pitch: 1.08 }), [], t + 0.45);
				tl.call(say('bok', { volume: 0.4 }), [], t + 0.95);
				tl.call(say('bok', { volume: 0.4, pitch: 1.08 }), [], t + 1.15);
				tl.to({}, { duration: 0.15 });
				break;
			}
			case 'cackle': {
				// cracks up: bounces, tears fly off the screen
				tl.call(face('happy'));
				towards('back.out(2)', 0.4);
				const t = tl.duration();
				for (let i = 0; i < 14; i++) {
					const at = t + i * 0.12;
					tl.call(face(i % 2 ? 'cackle' : 'happy'), [], at);
					if (i % 2 === 0) tl.call(say('giggle', { volume: 0.4, pitch: 1.1 - i * 0.02 }), [], at);
					tl.to(this.pose, { hop: -7, sq: 1.08, duration: 0.06, ease: 'power1.out' }, at);
					tl.to(this.pose, { hop: 0, sq: 0.94, duration: 0.06, ease: 'power1.in' }, at + 0.06);
					tl.to(this.pose, { leanT: lean.leanT + (i % 2 ? -5 : 5), duration: 0.12 }, at);
					if (i % 3 === 0) tl.call(() => this.tears(), [], at);
				}
				tl.to(this.pose, { antL: -14, antR: 14, duration: 0.12, yoyo: true, repeat: 13 }, t);
				tl.to(this.pose, { sq: 1, duration: 0.1 });
				tl.call(face('cackle'));
				tl.to({}, { duration: 0.35 });
				break;
			}
			case 'raspberry': {
				// tongue out, buzzing, spitting pixels at them
				tl.call(face('rasp1'));
				towards('back.out(2.5)', 0.35);
				const t = tl.duration();
				tl.call(say('brrt', { volume: 0.5, seconds: 1.2 }), [], t);
				for (let i = 0; i < 20; i++) {
					const at = t + i * 0.06;
					tl.call(face(i % 2 ? 'rasp2' : 'rasp1'), [], at);
					tl.to(this.pose, { dx: i % 2 ? -2.6 : 2.6, sq: i % 2 ? 0.97 : 1.03, duration: 0.03 }, at);
					if (i % 2 === 0) tl.call(() => this.spit(seat), [], at);
				}
				tl.to(this.pose, { antL: -6, antR: 6, duration: 0.05, yoyo: true, repeat: 23 }, t);
				tl.call(face('smug'));
				tl.to(this.pose, { dx: 0, sq: 1, duration: 0.15 });
				tl.to({}, { duration: 0.7 });
				break;
			}
			case 'gobble': {
				// chews their cards up, winks, waves bye with an antenna
				tl.call(face('wink'));
				for (let i = 0; i < 3; i++) {
					tl.call(face('gape'));
					tl.to(this.pose, { sq: 1.1, duration: 0.1 });
					tl.call(face('chew')).call(say('chomp', { volume: 0.55 }));
					tl.to(this.pose, { sq: 0.88, duration: 0.09, ease: 'power2.in' });
				}
				tl.to(this.pose, { sq: 1, duration: 0.4, ease: 'elastic.out(1,.4)' });
				tl.call(face('wink'), [], '-=0.3');
				tl.to(this.pose, {
					...lean,
					leanY: lean.leanY * 0.5,
					zoom: 1 + (lean.zoom - 1) * 0.6,
					duration: 0.5,
					ease: 'back.out(2)'
				});
				const t = tl.duration();
				tl.to(
					this.pose,
					{ antR: 34, duration: 0.16, yoyo: true, repeat: 9, ease: 'sine.inOut' },
					t
				);
				tl.to(this.pose, { tip: 1, duration: 0.2 }, t);
				frames(BYE, t + 0.35);
				tl.call(say('bye', { volume: 0.45 }), [], t + 0.6);
				tl.to(this.pose, { tip: 0, duration: 0.3 });
				break;
			}
		}
	}
	/** Stops a taunt and floats back. */
	hush() {
		if (!this.taunting) return;
		this.taunting.kill();
		this.taunting = null;
		this.screen = null;
		gsap.to(this.pose, {
			leanX: 0,
			leanY: 0,
			leanT: 0,
			zoom: 1,
			dx: 0,
			hop: 0,
			sq: 1,
			antL: 0,
			antR: 0,
			tip: 0,
			duration: this.low() ? 0.01 : 0.8,
			ease: 'elastic.out(1,.6)',
			overwrite: 'auto'
		});
	}
	/** How far his idle float has him off his spot now (Tv.svelte draws the same float). */
	idleBob() {
		return this.low() ? 0 : IDLE.bob * yoyo(performance.now() - this.idleStart, IDLE.bobMs);
	}
	/** Where his screen is now, on the stage. */
	private screenAt(): Pt {
		const p = this.pose;
		const lift = 32 * (p.zoom - 1);
		return [TV_PIVOT[0] + p.dx + p.leanX, TV_PIVOT[1] + this.idleBob() + p.leanY - lift];
	}
	private tears() {
		const [x, y] = this.screenAt();
		const half = 36 * this.pose.zoom;
		for (const side of [-1, 1])
			this.sparks.push({
				x: x + side * half,
				y: y - 6,
				vx: side * rnd(40, 70),
				vy: -rnd(50, 80),
				g: 360,
				t: 0,
				life: rnd(0.7, 0.9),
				r: rnd(1.6, 2.2)
			});
	}
	private spit(to: Pt) {
		const [x, y] = this.screenAt();
		const from: Pt = [x, y + 14 * this.pose.zoom];
		for (let i = 0; i < 3; i++) {
			const life = rnd(0.45, 0.7);
			const k = rnd(0.35, 0.85);
			this.sparks.push({
				x: from[0] + rnd(-4, 4),
				y: from[1],
				vx: ((to[0] - from[0]) * k) / life + rnd(-30, 30),
				vy: ((to[1] - from[1]) * k) / life,
				t: 0,
				life,
				r: rnd(1, 2)
			});
		}
	}

	rest() {
		if (this.taunting) return;
		this.look(TV_PIVOT[0]);
		if (!this.revert) this.face = this.watching ?? 'idle';
	}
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
	source(): Pt {
		const p = this.pose;
		const a = ((p.tilt + p.leanT) * Math.PI) / 180;
		return [
			TV_PIVOT[0] - Math.sin(a) * EXIT + p.dx + p.leanX,
			TV_PIVOT[1] + Math.cos(a) * EXIT + this.idleBob() + p.leanY
		];
	}

	grab(
		target: Pt | (() => Pt),
		opts: {
			halo?: number;
			flow?: number;
			power?: number;
			quiet?: boolean;
			hold?: Held;
			cover?: () => Pt[][];
		} = {}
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
			hold: held(opts.hold),
			cover: opts.cover
		};
		this.beams.add(b);
		if (!opts.quiet) this.hum('reach', 0.55 * b.power);
		gsap.to(b, { grow: 1, duration: 0.32, ease: 'power3.out' });
		gsap.to(b, { grip: 1, duration: 0.5, delay: 0.18, ease: 'elastic.out(1,.5)' });
		gsap.to(this.pose, { tip: 1, duration: 0.15 });
		this.kick(0.6 * b.power);
		return b;
	}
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

	private engulf() {
		if (!this.lit.size && ![...this.beams].some((b) => b.hold)) return;
		const now = new Map<HTMLElement, number>();
		for (const b of this.beams) {
			const e = b.grip * b.grow;
			if (!b.hold || e < 0.02) continue;
			for (const el of b.hold())
				if (el instanceof HTMLElement) now.set(el, Math.max(now.get(el) ?? 0, Math.min(1, e)));
		}
		for (const el of this.lit)
			if (!now.has(el)) {
				el.style.filter = '';
				this.glows.delete(el);
			}
		// A new filter repaints what it lights: in a few steps, not every frame
		// (pulsing it every frame held live poker on a Moto G52 to ~64 fps).
		for (const [el, e] of now) {
			const step = Math.ceil(e * GLOW_STEPS);
			if (this.glows.get(el) === step) continue;
			this.glows.set(el, step);
			el.style.filter = engulfed(step / GLOW_STEPS);
		}
		this.lit = new Set(now.keys());
	}

	private step(dt: number) {
		for (const s of this.sparks) {
			s.t += dt;
			s.vy += (s.g ?? 0) * dt;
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
		// Beams with something in front of them first, then cut that out of the
		// canvas: the beam is drawn over the page, so cards it reaches between
		// would otherwise all sit behind it.
		const covers = [...this.beams].flatMap((b) => b.cover?.() ?? []);
		for (const b of this.beams) if (b.cover) this.drawBeam(ctx, b, mote);
		if (covers.length) {
			ctx.globalCompositeOperation = 'destination-out';
			ctx.beginPath();
			for (const q of covers) {
				ctx.moveTo(q[0]![0], q[0]![1]);
				for (const p of q) ctx.lineTo(p[0], p[1]);
				ctx.closePath();
			}
			ctx.fill('nonzero');
			ctx.globalCompositeOperation = 'lighter';
		}
		for (const b of this.beams) if (!b.cover) this.drawBeam(ctx, b, mote);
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
			const off =
				Math.sin(t * 5 + i * 2.1) * ws[Math.round((u / Math.max(b.grow, 0.01)) * N)]! * 0.8;
			const r = (1.2 + (i % 3) * 0.6) * (0.6 + u) * 2;
			ctx.globalAlpha = 0.4 + 0.6 * Math.sin(u * Math.PI);
			ctx.drawImage(mote, p[0] + off - r, p[1] - r, r * 2, r * 2);
		}
		ctx.globalAlpha = 1;
	}
}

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
