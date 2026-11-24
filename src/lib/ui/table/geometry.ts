export const STAGE_W = 412;
export const STAGE_H = 650;
export const TW = 320;
export const TH = 560;
export const TABLE_TOP = 336;
export const TILT_DEG = 46;
export const PERSPECTIVE = 900;
export const ORIGIN_X = 206;
export const ORIGIN_Y = 160;

const ANG = (TILT_DEG * Math.PI) / 180;
export const SQUASH = Math.cos(ANG);

export type Pt = [number, number];

export const TABLE_SCALE = 0.8;
export const TABLE_CENTRE: Pt = [ORIGIN_X, TABLE_TOP];
export const RAIL = 24;

export function project(u: number, v: number): [number, number, number] {
	const dx = u - TW / 2;
	const dy = v - TH / 2;
	const y = dy * Math.cos(ANG);
	const z = dy * Math.sin(ANG);
	const k = PERSPECTIVE / (PERSPECTIVE - z);
	const x0 = ORIGIN_X + dx * k;
	const y0 = ORIGIN_Y + (TABLE_TOP + y - ORIGIN_Y) * k;
	const [cx, cy] = TABLE_CENTRE;
	return [cx + (x0 - cx) * TABLE_SCALE, cy + (y0 - cy) * TABLE_SCALE, k * TABLE_SCALE];
}

export interface Slot {
	avatar: Pt;
	seat: Pt;
	cards: Pt;
	rot: number;
	bet: Pt;
	stack: Pt;
}

export const ME_SLOT: Slot = {
	avatar: [160, 610],
	seat: [36, STAGE_H + 60],
	cards: [160, 520],
	rot: 0,
	bet: [160, 450],
	stack: [110, 560]
};
export const MAX_SEATS = 8;

const R = TW / 2;
const QUARTER = (Math.PI * R) / 2;
const SIDE = TH - TW;
export const RIM = 4 * QUARTER + 2 * SIDE;
const DEALER_GAP = 160;
const YOUR_GAP = 150;

export function rimAt(s: number): { at: Pt; out: Pt } {
	s = ((s % RIM) + RIM) % RIM;
	const arc = (cx: number, cy: number, a0: number, d: number) => {
		const a = a0 + d / R;
		const out: Pt = [Math.cos(a), Math.sin(a)];
		return { at: [cx + out[0] * R, cy + out[1] * R] as Pt, out };
	};
	if (s < QUARTER) return arc(R, R, -Math.PI / 2, s);
	s -= QUARTER;
	if (s < SIDE) return { at: [TW, R + s], out: [1, 0] };
	s -= SIDE;
	if (s < 2 * QUARTER) return arc(R, TH - R, 0, s);
	s -= 2 * QUARTER;
	if (s < SIDE) return { at: [0, TH - R - s], out: [-1, 0] };
	s -= SIDE;
	return arc(R, R, Math.PI, s);
}

const SEAT_OUT = 34;
function outside(r: Pt, n: Pt): Pt {
	const [ax, ay] = project(...r);
	const [bx, by] = project(r[0] + n[0] * 8, r[1] + n[1] * 8);
	const l = Math.hypot(bx - ax, by - ay) || 1;
	return [ax + ((bx - ax) / l) * SEAT_OUT, ay + ((by - ay) / l) * SEAT_OUT];
}

export function seatAt(s: number): Slot {
	const { at, out } = rimAt(s);
	const [ox, oy] = out;
	const [tx, ty] = [-oy, ox];
	const p = (inward: number, along = 0): Pt => [
		at[0] - ox * inward + tx * along,
		at[1] - oy * inward + ty * along
	];
	const rot = (Math.atan2(ox, -oy) * 180) / Math.PI;
	return {
		avatar: p(-RAIL),
		seat: outside(p(-RAIL), out),
		cards: p(46, -24),
		rot: Math.abs(rot) > 100 ? rot - Math.sign(rot) * 180 : rot,
		bet: p(64, 0),
		stack: p(22, 0)
	};
}

const BOARD_BAND: [number, number] = [150, 310];
const MIN_GAP = 92;
const EASY_GAP = 150;

const SCREEN: number[] = [0];
{
	let prev = seatAt(0).seat;
	for (let i = 1; i <= Math.ceil(RIM); i++) {
		const q = seatAt(i).seat;
		SCREEN.push(SCREEN[i - 1]! + Math.hypot(q[0] - prev[0], q[1] - prev[1]));
		prev = q;
	}
}
function screenLen(a: number, b: number): number {
	const at = (x: number) => {
		const laps = Math.floor(x / RIM);
		const r = x - laps * RIM;
		const i = Math.min(SCREEN.length - 2, Math.floor(r));
		const f = SCREEN[i]! + (SCREEN[i + 1]! - SCREEN[i]!) * (r - i);
		return laps * SCREEN[Math.ceil(RIM)]! + f;
	};
	return at(b) - at(a);
}

function freeRim(blocked: [number, number][], from: number) {
	const cuts = blocked
		.map(([a, b]) => [(((a - from) % RIM) + RIM) % RIM, (((b - from) % RIM) + RIM) % RIM] as const)
		.flatMap(([a, b]) =>
			a <= b
				? [[a, b]]
				: [
						[a, RIM],
						[0, b]
					]
		)
		.sort((x, y) => x[0] - y[0]);
	const spans: [number, number][] = [];
	let at = 0;
	for (const [a, b] of cuts) {
		if (a > at) spans.push([at, a]);
		at = Math.max(at, b);
	}
	if (at < RIM) spans.push([at, RIM]);
	const len = (a: number, b: number) => screenLen(from + a, from + b);
	const length = spans.reduce((t, [a, b]) => t + len(a, b), 0);
	const along = (s: number) => {
		const r = (((s - from) % RIM) + RIM) % RIM;
		return spans.reduce((t, [a, b]) => t + (r > a ? len(a, Math.min(b, r)) : 0), 0);
	};
	const walk = (d: number) => {
		for (const [a, b] of spans) {
			const l = len(a, b);
			if (d <= l) {
				let lo = a;
				let hi = b;
				for (let k = 0; k < 24; k++) {
					const m = (lo + hi) / 2;
					if (len(a, m) < d) lo = m;
					else hi = m;
				}
				return from + (lo + hi) / 2;
			}
			d -= l;
		}
		return from + spans.at(-1)![1];
	};
	return { length, walk, along };
}

export function slotsFor(
	seats: { userId: string; seat: number }[],
	mySeat: number | null
): Map<string, Slot> {
	const base = mySeat ?? 0;
	const order = seats
		.filter((s) => s.seat !== mySeat)
		.sort(
			(a, b) =>
				((a.seat - base + MAX_SEATS) % MAX_SEATS) - ((b.seat - base + MAX_SEATS) % MAX_SEATS)
		);
	const n = order.length;
	const playing = mySeat !== null;
	const bottom = 2 * QUARTER + SIDE;
	const blocked: [number, number][] = [[-DEALER_GAP, DEALER_GAP]];
	if (playing) blocked.push([bottom - YOUR_GAP, bottom + YOUR_GAP]);
	const from = playing ? bottom + YOUR_GAP : DEALER_GAP;
	const bands: [number, number][] = [
		[QUARTER + BOARD_BAND[0] - R, QUARTER + BOARD_BAND[1] - R],
		[3 * QUARTER + SIDE + (TH - R - BOARD_BAND[1]), 3 * QUARTER + SIDE + (TH - R - BOARD_BAND[0])]
	];
	const tight = freeRim([...blocked, ...bands], from);
	const rim = tight.length / Math.max(1, n) >= MIN_GAP ? tight : freeRim(blocked, from);
	const used = playing ? Math.min(rim.length, n * EASY_GAP) : rim.length;
	const mid = playing ? rim.along(RIM - DEALER_GAP) : rim.length / 2;
	const lo = Math.min(Math.max(0, mid - used / 2), rim.length - used);
	return new Map(order.map((o, i) => [o.userId, seatAt(rim.walk(lo + (used * (i + 0.5)) / n))]));
}

export const BOARD: Pt[] = [52, 106, 160, 214, 268].map((u) => [u, 236] as Pt);
export const BOARD_W = 50;
export const POT_LABEL: Pt = [160, 318];
export const POT_PILE: Pt = [160, 378];
export const DECK: Pt = [160, 40];
export const MY_CARDS: Pt = [130, 478];
export const STAGE_AREA = { u0: 108, u1: 212, v0: 490, v1: 530 };
export const MY_BET: Pt = [160, 446];

export interface HeldCard {
	x: number;
	y: number;
	rot: number;
}
export const HELD_W = 26;
export function heldFan(side: -1 | 1): [HeldCard, HeldCard] {
	const x = side * 13;
	const lean = side * 9;
	return [
		{ x: x - 4, y: -20, rot: lean - 11 },
		{ x: x + 4, y: -19, rot: lean + 11 }
	];
}
export const HAND: Pt = [300, 640];
export const HAND_W = 64;
export const HAND_FAN: [HeldCard, HeldCard] = [
	{ x: -26, y: 32, rot: -9 },
	{ x: 22, y: 28, rot: 7 }
];

const TOP_BAR_H = 56;
const DOCK_H = 170;
const MIN_SCALE = 0.48;
export const MIN_SCREEN = {
	width: 320,
	height: Math.ceil(TOP_BAR_H + DOCK_H + STAGE_H * MIN_SCALE)
};

export const clampX = (x: number, half = 62) => Math.min(STAGE_W - half, Math.max(half, x));
