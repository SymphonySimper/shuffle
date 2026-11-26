import { gsap } from 'gsap';

export interface Deck {
	els: HTMLElement[];
	order: number[];
	focus: { x: number; y: number };
	track: HTMLElement | null;
	/** cards in front of where the beam ends: they cover its tip */
	front: HTMLElement[];
	look: (x: number) => void;
}

export const rest = (k: number) => -k * 2.2;
export const HOLD = { x: 0, y: -50 };
/** from a card's middle to its top edge, where the beam holds it */
const TOP = 32;

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const int = (a: number, b: number) => Math.floor(rnd(a, b + 1));
const el = (d: Deck, e: number) => d.els[e]!;

function square(tl: gsap.core.Timeline, d: Deck, at: number | string = '>') {
	tl.addLabel('square', at);
	d.order.forEach((e, k) => {
		tl.set(el(d, e), { zIndex: k }, 'square');
		tl.to(
			el(d, e),
			{ x: 0, y: rest(k), rotation: 0, scaleX: 1, duration: 0.22, ease: 'power2.out' },
			'square'
		);
	});
	tl.to(d.focus, { ...HOLD, duration: 0.3, ease: 'power2.out' }, 'square');
	tl.call(() => d.look(0), [], 'square');
	tl.to(
		d.order.map((e) => el(d, e)),
		{ y: '-=3', duration: 0.07, yoyo: true, repeat: 1, ease: 'power1.out' },
		'square+=0.22'
	);
}

function riffle(d: Deck) {
	const tl = gsap.timeline();
	const half = d.order.length / 2;
	const left = d.order.slice(0, half);
	const right = d.order.slice(half);
	tl.to(
		left.map((e) => el(d, e)),
		{ x: -30, y: (j) => rest(j) - 6, rotation: -14, duration: 0.32, ease: 'power2.out' },
		0
	);
	tl.to(
		right.map((e) => el(d, e)),
		{ x: 30, y: (j) => rest(j) - 6, rotation: 14, duration: 0.32, ease: 'power2.out' },
		0.04
	);
	// into the gap as the halves open, then back up to the top as they close
	tl.to(d.focus, { y: -36, duration: 0.32, ease: 'power2.out' }, 0.04);
	const next: number[] = [];
	const l = [...left];
	const r = [...right];
	let fromLeft = Math.random() < 0.5;
	while (l.length || r.length) {
		const src = (fromLeft && l.length) || !r.length ? l : r;
		next.push(...src.splice(0, int(1, 2)));
		fromLeft = src !== l;
	}
	tl.to(d.focus, { y: HOLD.y, duration: 0.3, ease: 'power1.inOut' }, 0.5);
	next.forEach((e, k) => {
		tl.set(el(d, e), { zIndex: k }, 0.5);
		tl.to(
			el(d, e),
			{ x: rnd(-1.5, 1.5), y: rest(k), rotation: 0, duration: 0.13, ease: 'power1.in' },
			0.5 + k * 0.05
		);
	});
	d.order = next;
	square(tl, d);
	return tl;
}

function overhand(d: Deck) {
	const tl = gsap.timeline();
	const held = [...d.order];
	tl.to(
		held.map((e) => el(d, e)),
		{ x: 14, y: (j) => rest(j) - 36, rotation: 6, duration: 0.3, ease: 'power2.out' },
		0
	);
	tl.to(
		d.focus,
		{ x: 14, y: rest(held.length - 1) - 36 - TOP, duration: 0.3, ease: 'power2.out' },
		0
	);
	tl.call(() => d.look(20), [], 0);
	const pile: number[] = [];
	let t = 0.42;
	while (held.length) {
		const packet = held.splice(Math.max(0, held.length - int(1, 3)));
		packet.forEach((e, j) => {
			const k = pile.length + j;
			tl.set(el(d, e), { zIndex: 50 + k }, t);
			tl.to(
				el(d, e),
				{ x: rnd(-2, 2), y: rest(k), rotation: rnd(-4, 4), duration: 0.17, ease: 'power2.in' },
				t
			);
		});
		pile.push(...packet);
		// the beam keeps hold of what is left in the hand, then of the pile
		tl.to(
			d.focus,
			held.length
				? { y: rest(held.length - 1) - 36 - TOP, duration: 0.17, ease: 'power2.in' }
				: { x: 0, y: rest(pile.length - 1) - TOP, duration: 0.17, ease: 'power2.in' },
			t
		);
		if (held.length)
			tl.to(
				held.map((e) => el(d, e)),
				{ y: '-=3', duration: 0.08, yoyo: true, repeat: 1 },
				t
			);
		t += 0.22;
	}
	d.order = pile;
	square(tl, d, t);
	return tl;
}

function cutOnce(tl: gsap.core.Timeline, d: Deck, at: number, side: number) {
	const n = d.order.length;
	const split = int(3, n - 3);
	const bottom = d.order.slice(0, split);
	const top = d.order.slice(split);
	const X = 38 * side;
	tl.to(
		top.map((e) => el(d, e)),
		{
			keyframes: [
				{ x: X / 2, y: (j: number) => rest(split + j) - 18, rotation: 8 * side, duration: 0.14 },
				{ x: X, y: (j: number) => rest(j), rotation: 0, duration: 0.16 }
			],
			ease: 'power1.inOut'
		},
		at
	);
	tl.to(
		d.focus,
		{
			keyframes: [
				{ x: X / 2, y: rest(n - 1) - 18 - TOP, duration: 0.14 },
				{ x: X, y: rest(top.length - 1) - TOP, duration: 0.16 }
			],
			ease: 'power1.inOut'
		},
		at
	);
	tl.call(() => d.look(X), [], at);
	bottom.forEach((e, j) => tl.set(el(d, e), { zIndex: 50 + j }, at + 0.32));
	tl.to(
		bottom.map((e) => el(d, e)),
		{
			keyframes: [
				{
					x: X / 2,
					y: (j: number) => rest(top.length + j) - 26,
					rotation: 6 * side,
					duration: 0.15
				},
				{ x: X, y: (j: number) => rest(top.length + j), rotation: 0, duration: 0.15 }
			],
			ease: 'power1.inOut'
		},
		at + 0.32
	);
	tl.to(
		d.focus,
		{
			keyframes: [
				{ x: X / 2, y: rest(n - 1) - 26 - TOP, duration: 0.15 },
				{ x: X, y: rest(n - 1) - TOP, duration: 0.15 }
			],
			ease: 'power1.inOut'
		},
		at + 0.32
	);
	d.order = [...top, ...bottom];
	d.order.forEach((e, k) => tl.set(el(d, e), { zIndex: k }, at + 0.64));
	tl.to(
		d.order.map((e) => el(d, e)),
		{ x: 0, duration: 0.24, ease: 'power2.inOut' },
		at + 0.7
	);
	tl.to(d.focus, { x: 0, duration: 0.24, ease: 'power2.inOut' }, at + 0.7);
}
function cuts(d: Deck) {
	const tl = gsap.timeline();
	const side = Math.random() < 0.5 ? 1 : -1;
	cutOnce(tl, d, 0, side);
	cutOnce(tl, d, 1, -side);
	square(tl, d, 2);
	return tl;
}

function spring(d: Deck) {
	const tl = gsap.timeline();
	const side = Math.random() < 0.5 ? 1 : -1;
	const A = -40 * side;
	const src = [...d.order];
	tl.to(
		src.map((e) => el(d, e)),
		{ x: A, rotation: -4 * side, duration: 0.26, ease: 'power2.out' },
		0
	);
	tl.to(d.focus, { x: A, duration: 0.26, ease: 'power2.out' }, 0);
	const pile: number[] = [];
	let t = 0.34;
	for (let m = src.length - 1; m >= 0; m--) {
		const e = src[m]!;
		const k = pile.length;
		tl.set(el(d, e), { zIndex: 50 + k }, t);
		tl.to(
			el(d, e),
			{
				keyframes: {
					x: [A, 0, -A],
					y: [rest(m), -52, rest(k)],
					rotation: [-4 * side, 10 * side, 4 * side],
					easeEach: 'sine.inOut'
				},
				duration: 0.34,
				ease: 'none'
			},
			t
		);
		tl.call(() => void (d.track = el(d, e)), [], t);
		if (m === src.length - 1) tl.call(() => d.look(-A), [], t);
		pile.push(e);
		t += 0.09;
	}
	tl.call(() => void ((d.track = null), (d.focus.x = -A), (d.focus.y = HOLD.y)), [], t + 0.25);
	d.order = pile;
	square(tl, d, t + 0.3);
	return tl;
}

function orbit(d: Deck) {
	const tl = gsap.timeline();
	const ring = [...d.order];
	const n = ring.length;
	const o = { a: Math.PI / 2, r: 0, lift: 0 };
	const place = () => {
		d.front = [];
		ring.forEach((e, j) => {
			const ang = o.a + (j * 2 * Math.PI) / n;
			const s = Math.sin(ang);
			if (s > 0) d.front.push(el(d, e));
			gsap.set(el(d, e), {
				x: Math.cos(ang) * o.r,
				y: rest(j) * (1 - o.lift) - 30 * o.lift + s * o.r * 0.22,
				scaleX: 1 - 0.6 * o.lift * Math.abs(Math.cos(ang)),
				rotation: Math.cos(ang) * -8 * o.lift,
				zIndex: Math.round(50 + s * 20)
			});
		});
	};
	tl.to(o, { lift: 1, r: 62, duration: 0.45, ease: 'power2.out', onUpdate: place }, 0);
	tl.to(o, { a: `+=${Math.PI * 2.5}`, duration: 1.3, ease: 'sine.inOut', onUpdate: place }, 0.05);
	// the beam holds the ring from its middle: the near cards pass in front of it
	tl.to(d.focus, { x: 0, y: -30, duration: 0.4, ease: 'power2.out' }, 0);
	tl.call(() => d.look(-30), [], 0.3);
	tl.call(() => d.look(30), [], 0.85);
	const next = [...ring].sort(() => Math.random() - 0.5);
	next.forEach((e, k) => {
		tl.call(() => void (d.front = d.front.filter((c) => c !== el(d, e))), [], 1.4 + k * 0.05);
		tl.set(el(d, e), { zIndex: k }, 1.4 + k * 0.05);
		tl.to(
			el(d, e),
			{ x: 0, y: rest(k), rotation: 0, scaleX: 1, duration: 0.18, ease: 'power2.in' },
			1.4 + k * 0.05
		);
	});
	d.order = next;
	square(tl, d);
	return tl;
}

export const SHUFFLES = { riffle, overhand, cuts, spring, orbit };
export type ShuffleName = keyof typeof SHUFFLES;
