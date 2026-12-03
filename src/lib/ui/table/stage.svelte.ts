// The table's stage: a logical STAGE_W-wide box scaled to fit the screen, and
// where everything on it sits. Positions are in stage px unless they say screen.
import type { Chips, PublicPlayer, PublicView } from '#lib/rules/client.ts';
import type { Dealer } from './dealer.svelte';
import type { Flights } from './flights.svelte';
import {
	clampX,
	DECK,
	HAND,
	HAND_FAN,
	HAND_W,
	HELD_W,
	heldFan,
	ME_SLOT,
	MY_BET,
	MY_CARDS,
	POT_PILE,
	project,
	slotsFor,
	STAGE_H,
	STAGE_W,
	type Pt
} from './geometry';
import type { Lying } from './Pickup.svelte';

/** A point on the felt, as it shows on the stage. */
export const flat = (u: number, v: number): Pt => project(u, v).slice(0, 2) as Pt;
/** Scale that undoes the felt's perspective at a point, so far things keep their size. */
export const even = (p: Pt) => 1 / project(...p)[2];
/** The deck, on the stage. */
export const DECK_PT = flat(...DECK);

/** Anyone with (or without) a place at the table, whatever the game. */
export interface Seated {
	userId: string;
	seat: number | null;
}

/** What chips moving round the table need from a game's view: poker's, or Peek's. */
export interface ChipView {
	handNo: number;
	turnNo: number;
	pot: Chips;
	potValue: number;
	players: (Seated & { streetBet: number; stack: Chips; stackValue: number })[];
}

/** What the chip moves work with. */
export interface ChipParts {
	view: () => ChipView;
	/** you, when you have a seat */
	me: () => Seated | null;
	stage: Stage;
	dealer: Dealer;
	flights: Flights;
}

/** What poker's moving parts (chipMoves, dealing) work with. */
export interface TableParts extends ChipParts {
	view: () => PublicView;
	me: () => PublicPlayer | null;
}

/** A card lying on the felt, by its centre in felt coordinates. */
export interface FeltCard {
	u: number;
	v: number;
	rot: number;
	w: number;
}

/** Create it while a component initialises: it measures the page as it changes. */
export class Stage {
	/** the box the stage is fitted into, in screen px */
	boxW = $state(STAGE_W);
	boxH = $state(STAGE_H);
	el = $state<HTMLElement>();
	/** your avatar in the dock, below the stage */
	myFace = $state<HTMLElement>();
	myAvatar = $state<Pt>([36, STAGE_H + 60]);
	/** where the dock starts: anything said about you floats above it */
	dockTop = $state(STAGE_H);

	#players: () => Seated[];
	#me: () => Seated | null;

	/** a spectator has no dock, so the table gets its room */
	readonly height = $derived.by(() => (this.#me?.() ? STAGE_H : STAGE_H + 64));
	readonly scale = $derived(Math.min(this.boxW / STAGE_W, this.boxH / this.height));
	readonly offX = $derived((this.boxW - STAGE_W * this.scale) / 2);
	readonly offY = $derived(this.boxH - this.height * this.scale);
	readonly slots = $derived.by(() =>
		slotsFor(
			this.#players()
				.filter((p) => p.seat !== null)
				.map((p) => ({ userId: p.userId, seat: p.seat! })),
			this.#me()?.seat ?? null
		)
	);

	constructor(players: () => Seated[], me: () => Seated | null) {
		this.#players = players;
		this.#me = me;
		$effect(() => {
			void [this.boxW, this.boxH];
			this.#rect = null;
			const frame = requestAnimationFrame(() => {
				if (!this.myFace || !this.el) return;
				const a = this.myFace.getBoundingClientRect();
				const r = this.el.getBoundingClientRect();
				this.myAvatar = [
					(a.left + a.width / 2 - r.left) / this.scale,
					(a.top + a.height / 2 - r.top) / this.scale
				];
				const d = this.myFace.closest('.dock')?.getBoundingClientRect();
				if (d) this.dockTop = (d.top - r.top) / this.scale;
			});
			return () => cancelAnimationFrame(frame);
		});
		$effect(() => {
			const moved = () => (this.#rect = null);
			addEventListener('resize', moved);
			addEventListener('scroll', moved, { capture: true, passive: true });
			return () => {
				removeEventListener('resize', moved);
				removeEventListener('scroll', moved, { capture: true });
			};
		});
	}

	#isMe = (userId: string) => userId === this.#me()?.userId;

	/**
	 * Where the stage is on the screen, kept till its box changes size: moves
	 * read it just after the page changed, and reading it then lays the whole
	 * page out again, once for each card that flies.
	 */
	#rect: DOMRect | null = null;
	#corner(): DOMRect {
		this.#rect ??= this.el!.getBoundingClientRect();
		return this.#rect;
	}

	/** a stage point, on the screen */
	toScreen([x, y]: Pt): Pt {
		const r = this.#corner();
		return [r.left + x * this.scale, r.top + y * this.scale];
	}
	/** the middle of your avatar, on the screen */
	myStack(): Pt | null {
		const r = this.myFace?.getBoundingClientRect();
		return r ? [r.left + r.width / 2, r.top + r.height / 2] : null;
	}
	/** you, or a player with a place at the table */
	has(userId: string) {
		return this.#isMe(userId) || this.slots.has(userId);
	}
	slotOf(userId: string) {
		return this.slots.get(userId) ?? ME_SLOT;
	}
	avatarAt(userId: string): Pt {
		if (this.#isMe(userId)) return this.myAvatar;
		if (!this.slots.has(userId)) return [STAGE_W / 2, 40];
		const [x, y] = this.slotOf(userId).seat;
		return [clampX(x, 42), y];
	}
	/** which half of the table a player sits on */
	sideOf(userId: string): -1 | 1 {
		return this.avatarAt(userId)[0] < STAGE_W / 2 ? -1 : 1;
	}
	/** where a player's bet sits on the felt */
	betSpot(userId: string): Pt {
		if (this.#isMe(userId)) return MY_BET;
		return this.slots.has(userId) ? this.slotOf(userId).bet : POT_PILE;
	}
	/** A label over a player; yours sits just above the dock, which would cover it. */
	labelAt(userId: string): Pt {
		if (!this.#isMe(userId)) return this.avatarAt(userId);
		return [Math.max(this.myAvatar[0], 64), this.dockTop + 14];
	}
	/** Leaning toward someone who is all in: never down, the tile would cover its own name. */
	lean(userId: string, toward: string | null) {
		if (!toward || userId === toward) return null;
		const [ax, ay] = this.avatarAt(userId);
		const [tx, ty] = this.avatarAt(toward);
		const d = Math.hypot(tx - ax, ty - ay) || 1;
		const ux = (tx - ax) / d;
		const r = Math.abs(ux) < 0.15 ? 0 : Math.sign(ux) * Math.max(5, 9 * Math.abs(ux));
		return { x: ux * 8, y: Math.min(0, ((ty - ay) / d) * 7), r };
	}
	/** A player's two cards as they lie on the felt after the deal. */
	feltPair(userId: string): [FeltCard, FeltCard] {
		if (this.#isMe(userId))
			return [
				{ u: MY_CARDS[0] - 35, v: MY_CARDS[1], rot: -7, w: 62 },
				{ u: MY_CARDS[0] + 35, v: MY_CARDS[1] + 2, rot: 6, w: 62 }
			];
		const s = this.slotOf(userId);
		const w = 34 * even(s.cards);
		return [
			{ u: s.cards[0] - 6, v: s.cards[1], rot: s.rot - 6, w },
			{ u: s.cards[0] + 6, v: s.cards[1] - 2, rot: s.rot + 6, w }
		];
	}
	/** Where a player holds their cards once picked up. */
	handOf(userId: string) {
		return this.#isMe(userId)
			? { anchor: HAND, to: HAND_FAN, w: HAND_W }
			: { anchor: this.avatarAt(userId), to: heldFan(this.sideOf(userId)), w: HELD_W };
	}
	/** The felt pair, seen from where the cards will be held (for picking them up). */
	lying(userId: string, anchor: Pt, w: number): [Lying, Lying] {
		const [a, b] = this.feltPair(userId).map((c) => {
			const [x, y, k] = project(c.u, c.v);
			const sx = (c.w * k) / w;
			const sy = sx * 0.7;
			const t = (c.rot * Math.PI) / 180;
			const half = 0.7 * w * sy;
			return {
				x: x - Math.sin(t) * half - anchor[0],
				y: y + Math.cos(t) * half - anchor[1],
				rot: c.rot,
				sx,
				sy
			};
		});
		return [a!, b!];
	}
}
