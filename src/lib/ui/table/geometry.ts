/**
 * Table geometry. Things lying on the felt are placed in table-plane
 * coordinates (u across, v away from you, in a 320 x 560 plane) inside a CSS
 * 3D-tilted element. Flat overlays (avatars, labels, flights) use project()
 * to land on the same spot. Both live in a fixed 412 px wide stage that is
 * scaled to the screen, so the numbers below are stage pixels.
 */
export const STAGE_W = 412;
export const STAGE_H = 650;
export const TW = 320;
export const TH = 560;
/** Stage y of the table's centre, before tilt. */
export const TABLE_TOP = 336;
export const TILT_DEG = 46;
export const PERSPECTIVE = 900;
/** Perspective origin (stage px). */
export const ORIGIN_X = 206;
export const ORIGIN_Y = 160;

const ANG = (TILT_DEG * Math.PI) / 180;
/** Circles on the felt appear squashed by this factor. */
export const SQUASH = Math.cos(ANG);

export type Pt = [number, number];

/**
 * The whole table is drawn at this size about its centre, leaving room round
 * it for the seats, which sit outside the rail.
 */
export const TABLE_SCALE = 0.8;
/** Stage point the table shrinks towards (its centre). */
export const TABLE_CENTRE: Pt = [ORIGIN_X, TABLE_TOP];
/** Width of the wooden rail round the felt (table plane). */
export const RAIL = 24;

/** Table-plane point -> stage pixels, plus the perspective scale at that point. */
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
	/** The rail's outer edge in front of this seat (table plane). */
	avatar: Pt;
	/** Where the avatar sits on screen: just outside the rail (stage px). */
	seat: Pt;
	/** Where the dealt cards land, face down, before the player picks them up; and their angle. */
	cards: Pt;
	rot: number;
	/** Where this player's bet sits. */
	bet: Pt;
	/** Where this player's own chips sit (their stack), straight in front of them. */
	stack: Pt;
}

/** You, at the bottom (your avatar and stack live in the dock). */
export const ME_SLOT: Slot = {
	avatar: [160, 610],
	seat: [36, STAGE_H + 60],
	cards: [160, 520],
	rot: 0,
	bet: [160, 450],
	stack: [110, 560]
};
export const MAX_SEATS = 8;

// ---- the rim ----------------------------------------------------------------------
// The felt is a stadium: two half circles (radius TW / 2) joined by straight
// sides. Seats sit on its edge, spaced evenly by how many people are seated.
// A stretch at the top is the dealer's; a stretch at the bottom is yours
// when you play (spectators have no dock, so they get the whole rim).

const R = TW / 2;
const QUARTER = (Math.PI * R) / 2;
const SIDE = TH - TW;
/** Length of the felt's edge. */
export const RIM = 4 * QUARTER + 2 * SIDE;
/** Half the dealer's stretch at the top, and of yours at the bottom (edge length). */
const DEALER_GAP = 160;
const YOUR_GAP = 150;

/**
 * Point on the felt's edge at distance s, measured clockwise from the top
 * centre, with the outward normal there.
 */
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

/** Avatar centre, on screen, this far beyond the rail's outer edge (stage px). */
const SEAT_OUT = 34;
/** Screen point SEAT_OUT px straight out from rail point r (outward normal n, table plane). */
function outside(r: Pt, n: Pt): Pt {
	const [ax, ay] = project(...r);
	const [bx, by] = project(r[0] + n[0] * 8, r[1] + n[1] * 8);
	const l = Math.hypot(bx - ax, by - ay) || 1;
	return [ax + ((bx - ax) / l) * SEAT_OUT, ay + ((by - ay) / l) * SEAT_OUT];
}

/** Everything that belongs to the seat at rim distance s. */
export function seatAt(s: number): Slot {
	const { at, out } = rimAt(s);
	const [ox, oy] = out;
	// along the rim, clockwise
	const [tx, ty] = [-oy, ox];
	const p = (inward: number, along = 0): Pt => [
		at[0] - ox * inward + tx * along,
		at[1] - oy * inward + ty * along
	];
	// Cards lie facing the player; turned less than the rim so they stay readable.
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

/** Rim stretches beside the board, on both sides; seats avoid them when there is room. */
const BOARD_BAND: [number, number] = [150, 310];
/** Closest two avatars may sit, and how far apart they like to be (on screen, stage px). */
const MIN_GAP = 92;
const EASY_GAP = 150;

// The far end of the table is drawn smaller, so spacing is measured on screen:
// SCREEN[i] is how far an avatar travels on screen going from rim 0 to rim i.
const SCREEN: number[] = [0];
{
	let prev = seatAt(0).seat;
	for (let i = 1; i <= Math.ceil(RIM); i++) {
		const q = seatAt(i).seat;
		SCREEN.push(SCREEN[i - 1]! + Math.hypot(q[0] - prev[0], q[1] - prev[1]));
		prev = q;
	}
}
/** Screen distance travelled from rim a to rim b (a <= b, either may exceed RIM). */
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

/** The rim minus some stretches, flattened into one line that can be walked. */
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
	// lengths along the free line are on-screen distances
	const len = (a: number, b: number) => screenLen(from + a, from + b);
	const length = spans.reduce((t, [a, b]) => t + len(a, b), 0);
	/** Distance along the free line of rim point s (which should not be blocked). */
	const along = (s: number) => {
		const r = (((s - from) % RIM) + RIM) % RIM;
		return spans.reduce((t, [a, b]) => t + (r > a ? len(a, Math.min(b, r)) : 0), 0);
	};
	/** Rim distance of the point d along the free line. */
	const walk = (d: number) => {
		for (const [a, b] of spans) {
			const l = len(a, b);
			if (d <= l) {
				// invert screenLen inside this span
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

/**
 * Seat for each seated player other than you, spread evenly round the free
 * rim in clockwise order from your left (from the dealer's left for a
 * spectator). The dealer's stretch is always kept clear, yours too when you
 * play, and the stretches beside the board whenever there is room to spare.
 */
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
	// the board's rows: right side runs down (v = R + d), left side runs up (v = TH - R - d)
	const bands: [number, number][] = [
		[QUARTER + BOARD_BAND[0] - R, QUARTER + BOARD_BAND[1] - R],
		[3 * QUARTER + SIDE + (TH - R - BOARD_BAND[1]), 3 * QUARTER + SIDE + (TH - R - BOARD_BAND[0])]
	];
	const tight = freeRim([...blocked, ...bands], from);
	const rim = tight.length / Math.max(1, n) >= MIN_GAP ? tight : freeRim(blocked, from);
	// A small table fills the far side first (across from you, beside the dealer);
	// a spectator's table is spread all the way round.
	const used = playing ? Math.min(rim.length, n * EASY_GAP) : rim.length;
	const mid = playing ? rim.along(RIM - DEALER_GAP) : rim.length / 2;
	const lo = Math.min(Math.max(0, mid - used / 2), rim.length - used);
	return new Map(order.map((o, i) => [o.userId, seatAt(rim.walk(lo + (used * (i + 0.5)) / n))]));
}

/** Board card centres. */
export const BOARD: Pt[] = [52, 106, 160, 214, 268].map((u) => [u, 236] as Pt);
/** Board card width. */
export const BOARD_W = 50;
export const POT_LABEL: Pt = [160, 318];
export const POT_PILE: Pt = [160, 378];
export const DECK: Pt = [160, 40];
/** Centre of your own two cards. */
export const MY_CARDS: Pt = [130, 478];
/** Where chips you toss land, spread out: the near edge of the felt, right in front of you. */
export const STAGE_AREA = { u0: 108, u1: 212, v0: 490, v1: 530 };
/** Where your committed bet sits: in front of you, between your tossed chips and the pot. */
export const MY_BET: Pt = [160, 446];

// ---- cards held in hand ------------------------------------------------------------
// Once dealt, everyone picks their two cards up off the felt. Opponents hold
// theirs behind their tile, peeking over its outer top corner; yours are held
// at the bottom right, above the dock. A card is placed by its bottom centre and
// turns about that point, so the pair fans out at the top like a real hand.

/** A held card: bottom centre (stage px, from the anchor) and turn (degrees). */
export interface HeldCard {
	x: number;
	y: number;
	rot: number;
}
/** Width of an opponent's held cards (stage px). */
export const HELD_W = 26;
/**
 * An opponent's pair, from their avatar's centre. `side` is -1 for a seat on
 * the left half of the screen, 1 on the right: the pair leans outwards.
 */
export function heldFan(side: -1 | 1): [HeldCard, HeldCard] {
	const x = side * 13;
	const lean = side * 9;
	return [
		{ x: x - 4, y: -20, rot: lean - 11 },
		{ x: x + 4, y: -19, rot: lean + 11 }
	];
}
/** Your hand: anchor (stage px), card width, and the pair from the anchor. Held at the bottom right. */
export const HAND: Pt = [300, 640];
export const HAND_W = 64;
export const HAND_FAN: [HeldCard, HeldCard] = [
	{ x: -26, y: 32, rot: -9 },
	{ x: 22, y: 28, rot: 7 }
];

/** Keep overlay x inside the stage so edge seats are not cut off. */
export const clampX = (x: number, half = 62) => Math.min(STAGE_W - half, Math.max(half, x));
