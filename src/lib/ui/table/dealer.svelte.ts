import { gsap } from 'gsap';
import { beam, voice, type Voice } from '#lib/client/sound.svelte.ts';
import { FACES, scroll, type Face, type Rows } from './faces';
import type { Fleck, Ring, Scene, Spark } from './beams';
import type { Pt } from './geometry';
import { Poses, type MoveVars, type Pose } from './pose';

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
interface Bit extends Fleck {
	group: { left: number; done: () => void };
}
const held = (h?: Held): Beam['hold'] =>
	h === undefined ? undefined : typeof h === 'function' ? h : () => (Array.isArray(h) ? h : [h]);
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export class Dealer {
	face = $state<Face>('idle');
	/** Overrides the face while set: frames of scrolling text. */
	screen = $state<Rows | null>(null);
	/** The wait before the next deal, under any scrolling text but over his face. */
	count = $state<Rows | null>(null);
	/** Loan shark mode: red dots on red glass while a broke player decides. */
	evil = $state(false);
	readonly poses = new Poses();
	get pose(): Pose {
		return this.poses.at();
	}
	clock = 0;
	/** when his idle float began, on the page's clock (`performance.now()`) */
	readonly idleStart = performance.now();
	private beams = new Set<Beam>();
	private bits: Bit[] = [];
	private sparks: Spark[] = [];
	private rings: Ring[] = [];
	private frames = new Set<(dt: number) => void>();
	private revert: (() => void) | null = null;
	private heard = { reach: 0, absorb: 0 };
	private lit = new Set<HTMLElement>();
	/** how brightly each lit element glows now, in GLOW_STEPS */
	private glows = new Map<HTMLElement, number>();
	/** The face he holds while watching an all-in player. */
	private watching: Face | null = null;
	private shouting: gsap.core.Timeline | null = null;
	private tempting: object | null = null;
	private taunting: gsap.core.Timeline | null = null;
	private timers = new Set<ReturnType<typeof setTimeout>>();
	private started = false;
	private ticking = false;
	private still = 0;

	constructor(private low: () => boolean) {}

	/**
	 * The frame loop runs only while there is something to draw: a page frame
	 * every refresh with nothing moving kept an old phone's CPU busy.
	 */
	private readonly tick = (_time: number, deltaMs: number) => {
		const dt = Math.min(deltaMs, 50) / 1000;
		this.clock += dt;
		this.step(dt);
		this.engulf();
		this.frames.forEach((f) => f(dt));
		if (this.busy || this.lit.size) this.still = 0;
		else if (++this.still > 1) {
			gsap.ticker.remove(this.tick);
			this.ticking = false;
		}
	};
	private wake() {
		if (!this.started || this.ticking) return;
		this.ticking = true;
		this.still = 0;
		gsap.ticker.add(this.tick);
	}
	/** gsap's delayedCall without keeping gsap's ticker, and so page frames, running. */
	private later(seconds: number, f: () => void) {
		const id = setTimeout(() => {
			this.timers.delete(id);
			f();
		}, seconds * 1000);
		this.timers.add(id);
		return () => {
			clearTimeout(id);
			this.timers.delete(id);
		};
	}

	start() {
		this.started = true;
		if (this.busy) this.wake();
		const blink = () =>
			this.later(rnd(2.2, 4.2), () => {
				const open = this.watching ?? 'idle';
				if (this.face === open) {
					this.face = 'blink';
					this.later(0.13, () => this.face === 'blink' && (this.face = this.watching ?? 'idle'));
				}
				blink();
			});
		blink();
		return () => {
			this.started = false;
			this.ticking = false;
			gsap.ticker.remove(this.tick);
			this.timers.forEach(clearTimeout);
			this.timers.clear();
			this.revert = null;
			this.dozing = null;
			this.tempting = null;
			this.shouting?.kill();
			this.taunting?.kill();
			this.poses.stop();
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
		this.revert?.();
		this.revert = null;
		this.face = face;
		if (seconds)
			this.revert = this.later(seconds, () => {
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
		this.cue(tl, { hop: -22, duration: 0.24, ease: 'power2.out' }, 0.2);
		this.cue(tl, { hop: 0, duration: 0.65, ease: 'bounce.out' });
		this.cue(tl, { spin: 0, duration: 1, ease: 'elastic.out(1.2,.35)' }, 0.25, { spin: -8 });
		this.cue(tl, { flash: 0, duration: 0.45, ease: 'power2.out' }, 0.25, { flash: 0.6 });
		ALL_IN.forEach((f, i) => tl.call(() => void (this.screen = f), [], 0.65 + i * 0.055));
		this.shouting = tl;
	}

	/** The hand is over: a trophy on his screen, and he leans in to pull the showdown up out of it. */
	present() {
		this.hush();
		this.dozeNow(false);
		this.show('trophy', 2.2);
		if (this.low()) return;
		this.kick(1.2);
		this.poses.to({ zoom: 1.3, leanY: 26, leanX: 0, leanT: 0, duration: 0.5, ease: 'back.out(2)' });
		this.poses.fromTo({ flash: 0.55 }, { flash: 0, duration: 0.6, delay: 0.5, ease: 'power2.out' });
		this.poses.to({
			zoom: 1,
			leanY: 0,
			duration: 0.8,
			delay: 1.6,
			ease: 'elastic.out(1,.6)'
		});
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
			this.poses.to({
				red: 0,
				leanX: 0,
				leanY: 0,
				leanT: 0,
				duration: calm ? 0.01 : 0.7,
				ease: 'power2.inOut'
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
			this.poses.set({ ...to, red: 1 });
			return;
		}
		this.poses.to({ red: 1, duration: 0.25, delay: fresh ? 0.3 : 0 });
		this.poses.to({
			...to,
			duration: 1,
			delay: fresh ? 0.5 : 0,
			ease: 'elastic.out(1,.6)'
		});
	}
	/**
	 * Loan shark: a broke player is deciding whether to borrow before the next
	 * hand. His screen goes red and he floats over to them (their seat on the
	 * stage), or drops in close and big when it is you (close). null when settled.
	 */
	tempt(at: Pt | null, close = false) {
		const calm = this.low();
		this.tempting = null;
		if (at !== null) this.hush();
		if (at === null) {
			if (!this.evil) return;
			this.evil = false;
			this.watching = null;
			if (this.face === 'scheme' || this.face === 'grin' || this.face === 'cash')
				this.face = 'idle';
			this.poses.to({
				red: 0,
				leanX: 0,
				leanY: 0,
				leanT: 0,
				zoom: 1,
				duration: calm ? 0.01 : 0.8,
				ease: 'power2.inOut'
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
		const run = (this.tempting = {});
		const after = (t: number, f: () => void) => this.later(t, () => this.tempting === run && f());
		const loop = () => {
			if (this.face === 'scheme' && !this.revert) this.face = flash;
			after(0.7, () => this.face === flash && (this.face = 'scheme'));
			after(3.1, loop);
		};
		after(1.6, loop);
		if (calm) {
			this.poses.set({ ...to, red: 1 });
			return;
		}
		this.poses.to({ red: 1, duration: 0.3 });
		this.poses.to({
			...to,
			duration: 1.1,
			delay: fresh ? 0.2 : 0,
			ease: 'elastic.out(1,.6)'
		});
		if (fresh) this.kick(1.2);
	}
	look(x: number) {
		if (this.taunting) return;
		this.poses.to({
			tilt: clamp((x - TV_PIVOT[0]) / 11, -10, 10),
			dx: clamp((x - TV_PIVOT[0]) / 20, -6, 6),
			duration: this.low() ? 0.3 : 0.9,
			ease: this.low() ? 'power2.out' : 'elastic.out(1,.55)'
		});
		if (
			['idle', 'left', 'right', 'down', 'blink'].includes(this.face) &&
			!this.revert &&
			!this.watching
		)
			this.face = x < TV_PIVOT[0] - 50 ? 'left' : x > TV_PIVOT[0] + 50 ? 'right' : 'down';
	}

	private dozing: object | null = null;
	doze(on: boolean) {
		this.wantDoze = on;
		this.dozeNow(on);
	}
	private wantDoze = false;
	private dozeNow(on: boolean) {
		if (on === !!this.dozing) return;
		this.dozing = null;
		if (!on) {
			if (this.face.startsWith('clock') || this.face === 'yawn') this.face = 'idle';
			this.poses.to({ hop: 0, spin: 0, duration: 0.3 });
			return;
		}
		const calm = this.low();
		const run = (this.dozing = {});
		const at = (t: number, f: () => void) => this.later(t, () => this.dozing === run && f());
		const cycle = () => {
			for (let i = 0; i < 4; i++) at(0.8 * (i + 1), () => (this.face = `clock${i}` as Face));
			at(4, () => (this.face = 'idle'));
			at(16, () => {
				this.face = 'yawn';
				if (!calm)
					this.poses.to({ hop: -5, sq: 1.08, spin: -4, duration: 0.7, ease: 'sine.inOut' });
			});
			if (!calm)
				at(16.7, () =>
					this.poses.to({ hop: 0, sq: 1, spin: 0, duration: 0.6, ease: 'sine.inOut' })
				);
			at(17.5, () => (this.face = 'idle'));
			at(31.5, cycle);
		};
		cycle();
	}
	poke() {
		const wasDozing = !!this.dozing;
		this.dozeNow(false);
		const faces: Face[] = wasDozing ? ['meh'] : ['meh', 'happy', 'love'];
		this.show(faces[Math.floor(Math.random() * faces.length)]!, 1.3);
		beam('reach', { volume: 0.35 });
		if (wasDozing) this.later(1.6, () => this.wantDoze && this.dozeNow(true));
		if (this.low()) return;
		this.kick(1.3);
		this.poses.fromTo({ hop: -16 }, { hop: 0, duration: 0.9, ease: 'bounce.out' });
		this.poses.fromTo(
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
			this.cue(tl, { ...lean, duration, ease });
		const frames = (rows: Rows[], at: number, step = 0.05) =>
			rows.forEach((f, i) => tl.call(() => void (this.screen = f), [], at + i * step));

		switch (kind) {
			case 'chicken': {
				// chicken face, pecks at them with a cluck, flaps, BOK BOK
				tl.call(face('chick'));
				towards();
				for (let i = 0; i < 4; i++) {
					tl.call(face('peck')).call(say('bok', { volume: 0.4, pitch: 1 + (i % 2) * 0.08 }));
					this.cue(tl, {
						...jab,
						sq: 0.9,
						antL: -38,
						antR: 38,
						duration: 0.09,
						ease: 'power2.in'
					});
					tl.call(face('chick'));
					this.cue(tl, {
						...lean,
						sq: 1,
						antL: 8,
						antR: -8,
						duration: 0.14,
						ease: 'power2.out'
					});
				}
				const t = tl.duration();
				this.cue(
					tl,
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
					this.cue(tl, { hop: -7, sq: 1.08, duration: 0.06, ease: 'power1.out' }, at);
					this.cue(tl, { hop: 0, sq: 0.94, duration: 0.06, ease: 'power1.in' }, at + 0.06);
					this.cue(tl, { leanT: lean.leanT + (i % 2 ? -5 : 5), duration: 0.12 }, at);
					if (i % 3 === 0) tl.call(() => this.tears(), [], at);
				}
				this.cue(tl, { antL: -14, antR: 14, duration: 0.12, yoyo: true, repeat: 13 }, t);
				this.cue(tl, { sq: 1, duration: 0.1 });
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
					this.cue(tl, { dx: i % 2 ? -2.6 : 2.6, sq: i % 2 ? 0.97 : 1.03, duration: 0.03 }, at);
					if (i % 2 === 0) tl.call(() => this.spit(seat), [], at);
				}
				this.cue(tl, { antL: -6, antR: 6, duration: 0.05, yoyo: true, repeat: 23 }, t);
				tl.call(face('smug'));
				this.cue(tl, { dx: 0, sq: 1, duration: 0.15 });
				tl.to({}, { duration: 0.7 });
				break;
			}
			case 'gobble': {
				// chews their cards up, winks, waves bye with an antenna
				tl.call(face('wink'));
				for (let i = 0; i < 3; i++) {
					tl.call(face('gape'));
					this.cue(tl, { sq: 1.1, duration: 0.1 });
					tl.call(face('chew')).call(say('chomp', { volume: 0.55 }));
					this.cue(tl, { sq: 0.88, duration: 0.09, ease: 'power2.in' });
				}
				this.cue(tl, { sq: 1, duration: 0.4, ease: 'elastic.out(1,.4)' });
				tl.call(face('wink'), [], '-=0.3');
				this.cue(tl, {
					...lean,
					leanY: lean.leanY * 0.5,
					zoom: 1 + (lean.zoom - 1) * 0.6,
					duration: 0.5,
					ease: 'back.out(2)'
				});
				const t = tl.duration();
				this.cue(tl, { antR: 34, duration: 0.16, yoyo: true, repeat: 9, ease: 'sine.inOut' }, t);
				this.cue(tl, { tip: 1, duration: 0.2 }, t);
				frames(BYE, t + 0.35);
				tl.call(say('bye', { volume: 0.45 }), [], t + 0.6);
				this.cue(tl, { tip: 0, duration: 0.3 });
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
		this.poses.to({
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
			ease: 'elastic.out(1,.6)'
		});
	}
	/**
	 * A pose move as a step in a timeline, which keeps its place and starts it
	 * on time. Like gsap's `fromTo` in a timeline, `from` shows at once.
	 */
	private cue(tl: gsap.core.Timeline, to: MoveVars, at?: gsap.Position, from?: Partial<Pose>) {
		const step = gsap.to({}, { duration: (to.duration ?? 0.5) * ((to.repeat ?? 0) + 1) });
		tl.add(step, at);
		if (from) this.poses.set(from);
		tl.call(() => this.poses.to(to, from), [], step.startTime());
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
		this.wake();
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
		this.wake();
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
		this.poses.fromTo(
			{ sq: 1 - 0.07 * power },
			{ sq: 1, duration: 0.6, ease: 'elastic.out(1.2,.35)' }
		);
		this.poses.fromTo(
			{ antL: -16 * power },
			{ antL: 0, duration: 1, ease: 'elastic.out(1.4,.22)' }
		);
		this.poses.fromTo(
			{ antR: 14 * power },
			{ antR: 0, duration: 1.1, ease: 'elastic.out(1.4,.2)' }
		);
	}
	source(): Pt {
		const [x, y] = this.sourceOf(this.pose);
		return [x, y + this.idleBob()];
	}
	/** Where the beam leaves him in `p`, without his idle float. */
	sourceOf(p: Pose): Pt {
		const a = ((p.tilt + p.leanT) * Math.PI) / 180;
		return [
			TV_PIVOT[0] - Math.sin(a) * EXIT + p.dx + p.leanX,
			TV_PIVOT[1] + Math.cos(a) * EXIT + p.leanY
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
		this.wake();
		if (!opts.quiet) this.hum('reach', 0.55 * b.power);
		gsap.to(b, { grow: 1, duration: 0.32, ease: 'power3.out' });
		gsap.to(b, { grip: 1, duration: 0.5, delay: 0.18, ease: 'elastic.out(1,.5)' });
		this.poses.to({ tip: 1, duration: 0.15 });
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
				if (!this.beams.size) this.poses.to({ tip: 0, duration: 0.3 });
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
		this.wake();
		return new Promise((done) => {
			const group = {
				left: n,
				done: () => {
					this.poses.fromTo({ flash: 0.45 }, { flash: 0, duration: 0.5, ease: 'power2.out' });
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
		this.wake();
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
		this.wake();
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

	/** What the beam layer draws this frame, as plain data (BeamLayer may draw it in a worker). */
	scene(): Scene {
		return {
			source: this.source(),
			clock: this.clock,
			shots: [...this.beams].map((b) => ({
				target: typeof b.target === 'function' ? b.target() : b.target,
				grow: b.grow,
				grip: b.grip,
				power: b.power,
				flow: b.flow,
				halo: b.halo,
				seed: b.seed,
				covered: !!b.cover
			})),
			covers: [...this.beams].flatMap((b) => b.cover?.() ?? []),
			rings: this.rings,
			sparks: this.sparks,
			bits: this.bits.map(({ group: _, ...b }) => b)
		};
	}
}
