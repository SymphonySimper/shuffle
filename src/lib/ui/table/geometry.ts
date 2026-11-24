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

/** Table-plane point -> stage pixels, plus the perspective scale at that point. */
export function project(u: number, v: number): [number, number, number] {
	const dx = u - TW / 2;
	const dy = v - TH / 2;
	const y = dy * Math.cos(ANG);
	const z = dy * Math.sin(ANG);
	const k = PERSPECTIVE / (PERSPECTIVE - z);
	return [ORIGIN_X + dx * k, ORIGIN_Y + (TABLE_TOP + y - ORIGIN_Y) * k, k];
}

export interface Slot {
	/** Avatar position (table plane; projected for the overlay). */
	avatar: Pt;
	/** Where the face-down cards lie, and their angle. */
	cards: Pt;
	rot: number;
	/** Where this player's bet sits. */
	bet: Pt;
	/** Where this player's own chips sit (their stack), beside their cards. */
	stack: Pt;
}

/**
 * Slot 0 is you (bottom, in the dock); slots 1..7 run clockwise from your
 * left, which is the dealing order. Slot 0's rim spot is used only for
 * spectators, who have no dock.
 */
export const SLOTS: Slot[] = [
	{ avatar: [160, 610], cards: [160, 520], rot: 0, bet: [160, 450], stack: [110, 560] },
	{ avatar: [14, 436], cards: [58, 390], rot: -66, bet: [108, 392], stack: [36, 346] },
	{ avatar: [-6, 262], cards: [58, 302], rot: -84, bet: [102, 352], stack: [98, 298] },
	{ avatar: [14, 92], cards: [92, 150], rot: -12, bet: [126, 184], stack: [56, 176] },
	{ avatar: [160, -40], cards: [150, 90], rot: 0, bet: [160, 170], stack: [196, 86] },
	{ avatar: [306, 92], cards: [228, 150], rot: 12, bet: [194, 184], stack: [264, 176] },
	{ avatar: [326, 262], cards: [262, 302], rot: 84, bet: [218, 352], stack: [222, 298] },
	{ avatar: [306, 436], cards: [262, 390], rot: 66, bet: [212, 392], stack: [284, 346] }
];
export const MAX_SEATS = 8;

/**
 * Which rim spots to use for n opponents, so a small table fills the far
 * side instead of crowding your cards. Listed clockwise from your left.
 */
const SPREAD: number[][] = [
	[],
	[4],
	[3, 5],
	[2, 4, 6],
	[2, 3, 5, 6],
	[2, 3, 4, 5, 6],
	[1, 2, 3, 5, 6, 7],
	[1, 2, 3, 4, 5, 6, 7]
];

/**
 * Rim slot for each seated opponent, keeping the real clockwise order
 * starting from your left. Spectators have no dock, so everyone is on the rim.
 */
export function slotsFor(
	seats: { userId: string; seat: number }[],
	mySeat: number | null
): Map<string, number> {
	const base = mySeat ?? 0;
	const order = seats
		.filter((s) => s.seat !== mySeat)
		.sort(
			(a, b) =>
				((a.seat - base + MAX_SEATS) % MAX_SEATS) - ((b.seat - base + MAX_SEATS) % MAX_SEATS)
		);
	const spots = SPREAD[Math.min(order.length, 7)]!;
	return new Map(order.map((s, i) => [s.userId, spots[i] ?? 0]));
}

/** Board card centres. */
export const BOARD: Pt[] = [52, 106, 160, 214, 268].map((u) => [u, 236] as Pt);
export const POT_LABEL: Pt = [160, 318];
export const POT_PILE: Pt = [160, 378];
export const DECK: Pt = [160, 40];
/** Centre of your own two cards. */
export const MY_CARDS: Pt = [130, 478];
/** Where chips you toss land, spread out. */
export const STAGE_AREA = { u0: 196, u1: 268, v0: 448, v1: 512 };
/** Where your committed bet sits. */
export const MY_BET: Pt = [212, 410];

export function dealerButtonSpot(slot: number): Pt {
	const s = SLOTS[slot]!;
	const [u, v] = s.avatar;
	return [u + (160 - u) * 0.42 + 18, v + (280 - v) * 0.42];
}

/** Keep overlay x inside the stage so edge seats are not cut off. */
export const clampX = (x: number, half = 62) => Math.min(STAGE_W - half, Math.max(half, x));
