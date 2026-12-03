import { gsap } from 'gsap';
import { playOnGpu } from './gpu';

export const REST = {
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
export type Pose = typeof REST;
export type Channel = keyof Pose;
const CHANNELS = Object.keys(REST) as Channel[];

/** gsap's tween options, in seconds, with gsap's defaults. */
export interface MoveOpts {
	duration?: number;
	delay?: number;
	ease?: string;
	repeat?: number;
	yoyo?: boolean;
}
export type MoveVars = Partial<Pose> & MoveOpts;

/** Something drawn from the pose: what it reads, and how it looks for a pose. */
export interface Part {
	el: () => HTMLElement | SVGElement | undefined;
	uses: readonly Channel[];
	look: (p: Pose) => Keyframe;
	anim?: Animation;
}

interface Move {
	start: number;
	ms: number;
	from: number;
	to: number;
	ease: (p: number) => number;
	repeat: number;
	yoyo: boolean;
}
const total = (m: Move) => m.ms * (m.repeat + 1);
function valueOf(m: Move, t: number) {
	const run = Math.min(Math.max(t - m.start, 0), total(m));
	if (!m.ms) return m.to;
	const k = Math.min(Math.floor(run / m.ms), m.repeat);
	let f = Math.min(1, (run - k * m.ms) / m.ms);
	if (m.yoyo && k % 2) f = 1 - f;
	return m.from + (m.to - m.from) * m.ease(f);
}

/**
 * Telly's pose as moves planned ahead rather than values written every
 * frame, so whole motions go to the GPU as keyframes (`follow`) and anything
 * can read where he is at any time. A new move on a channel replaces
 * whatever was planned for it from its start on.
 */
export class Poses {
	private base: Pose = { ...REST };
	private moves = new Map<Channel, Move[]>();
	private changed = new Set<Channel>();
	private parts = new Set<Part>();
	private queued = false;

	value(c: Channel, t: number) {
		const list = this.moves.get(c);
		let last: Move | undefined;
		for (const m of list ?? []) if (m.start <= t) last = m;
		return last ? valueOf(last, t) : this.base[c];
	}

	at(t = performance.now()): Pose {
		const p = { ...this.base };
		for (const c of CHANNELS) p[c] = this.value(c, t);
		return p;
	}

	to(vars: MoveVars, from: Partial<Pose> = {}) {
		const { duration = 0.5, delay = 0, ease = 'power1.out', repeat = 0, yoyo = false } = vars;
		const now = performance.now();
		const start = now + delay * 1000;
		const curve = gsap.parseEase(ease);
		for (const c of CHANNELS) {
			const to = vars[c];
			if (to === undefined) continue;
			this.prune(c, now);
			const list = (this.moves.get(c) ?? []).filter((m) => m.start < start);
			list.push({
				start,
				ms: duration * 1000,
				from: from[c] ?? this.value(c, start),
				to,
				ease: curve,
				repeat,
				yoyo
			});
			this.moves.set(c, list);
			this.changed.add(c);
		}
		this.queue();
	}

	fromTo(from: Partial<Pose>, vars: MoveVars) {
		this.to(vars, from);
	}

	set(vars: Partial<Pose>) {
		this.to({ ...vars, duration: 0 });
	}

	/** Holds the given channels (all by default) where they are now. */
	stop(channels: Channel[] = CHANNELS) {
		const now = performance.now();
		for (const c of channels) {
			this.base[c] = this.value(c, now);
			if (this.moves.delete(c)) this.changed.add(c);
		}
		this.queue();
	}

	/** Keeps `parts` in step with the pose until the returned stop is called. */
	follow(parts: Part[]) {
		const now = performance.now();
		for (const p of parts) {
			this.parts.add(p);
			this.plan(p, now);
		}
		return () =>
			parts.forEach((p) => {
				p.anim?.cancel();
				this.parts.delete(p);
			});
	}

	private queue() {
		if (this.queued) return;
		this.queued = true;
		queueMicrotask(() => {
			this.queued = false;
			this.flush();
		});
	}

	/** Replans the parts whose channels got new moves. */
	private flush() {
		if (!this.changed.size) return;
		const now = performance.now();
		for (const p of this.parts) if (p.uses.some((c) => this.changed.has(c))) this.plan(p, now);
		this.changed.clear();
	}

	/** Hands a part's planned motion to the GPU, or sets it if it isn't moving. */
	private plan(part: Part, now: number) {
		const el = part.el();
		if (!el) return;
		part.anim?.cancel();
		let end = 0;
		for (const c of part.uses)
			for (const m of this.moves.get(c) ?? []) end = Math.max(end, m.start + total(m));
		if (end <= now) {
			Object.assign(el.style, part.look(this.at(now)));
			return;
		}
		const ms = end - now;
		// only the channels the part reads: an antenna needs one of the pose's fifteen
		const pose = { ...this.base };
		const at = (t: number) => {
			for (const c of part.uses) pose[c] = this.value(c, now + t * ms);
			return part.look(pose);
		};
		part.anim = playOnGpu(el, at, ms);
		part.anim.startTime = now;
	}

	private prune(c: Channel, now: number) {
		const list = this.moves.get(c);
		if (!list) return;
		while (list.length > 1 && list[1]!.start <= now) list.shift();
		const first = list[0];
		if (first && first.start + total(first) <= now) {
			this.base[c] = valueOf(first, now);
			list.shift();
		}
	}
}
