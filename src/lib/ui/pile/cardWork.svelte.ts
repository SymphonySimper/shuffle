// Telly's card work in Pile-Up: his beam does all of it, as in poker. It holds
// the deck while cards fly off it to a hand, lifts a played card out of its
// hand and lays it on the pile, carries a hand back under the deck when its
// player is knocked out, and swaps hands across the table.
import { gsap } from 'gsap';
import { quality } from '#lib/client/quality.svelte.ts';
import { play } from '#lib/client/sound.svelte.ts';
import type { Dealer } from '../table/dealer.svelte';
import { dealFlyMs, uid, type Flights } from '../table/flights.svelte';
import { HELD_W, project, STAGE_W, type Pt } from '../table/geometry';
import { DECK_PT, flat, type Stage } from '../table/stage.svelte';
import { DISCARD_AT, DRAW_AT, DRAW_W, HAND_CARD_W, HAND_Y, messy, PILE_CARD_W } from './geometry';

/** a played card on its way to the pile */
export interface Throw {
	id: number;
	card: number;
	from: Pt;
	to: Pt;
	w0: number;
	w1: number;
	rot0: number;
	rot1: number;
}

/** where a card left your hand, in stage px */
export interface Lift {
	at: Pt;
	w: number;
	rot: number;
}

/** the width the Flights layer draws a card back at */
const FLIGHT_W = 34;
/** how long a played card takes from hand to pile (Thrown.svelte) */
export const THROW_MS = 950;

export class CardWork {
	#stage: Stage;
	#dealer: Dealer;
	#flights: Flights;
	#me: () => string | null;

	thrown = $state<Throw[]>([]);
	/** played cards not on the pile yet (nor in their hand any more) */
	readonly hidden = $derived(new Set(this.thrown.map((t) => t.card)));
	/** cards in your hand still flying in from the deck: shown as each lands */
	incoming = $state.raw(new Set<number>());
	/** cards still flying to each other player, so their count climbs as they land */
	owed = $state<Record<string, number>>({});
	/** who is taking a pile-up right now: its total counts down as the cards land */
	taker = $state<string | null>(null);
	get takingLeft(): number {
		return !this.taker
			? 0
			: this.taker === this.#me()
				? this.incoming.size
				: (this.owed[this.taker] ?? 0);
	}

	/** when the beam is free: everything it carries waits its turn */
	#free = 0;
	/** where your next new cards come from, when not the deck (a swapped hand) */
	#source: Pt | null = null;

	constructor(p: { stage: Stage; dealer: Dealer; flights: Flights; me: () => string | null }) {
		this.#stage = p.stage;
		this.#dealer = p.dealer;
		this.#flights = p.flights;
		this.#me = p.me;
	}

	/** where a player holds their cards: yours are the fan along the bottom */
	handAt(userId: string): Pt {
		return userId === this.#me() ? [STAGE_W / 2, HAND_Y - 46] : this.#stage.avatarAt(userId);
	}
	#heldW(userId: string) {
		return userId === this.#me() ? HAND_CARD_W : HELD_W;
	}
	/** Book the beam for `ms`; returns how long to wait for it first. */
	#book(ms: number): number {
		const now = performance.now();
		const wait = Math.max(0, this.#free - now);
		this.#free = now + wait + ms;
		return wait;
	}
	/** Something is about to be thrown: whatever comes next waits for it to land. */
	reserve(ms: number) {
		if (!quality.low) this.#book(ms);
	}

	/** A card played: the beam lifts it out of the hand and lays it on the pile. */
	played(userId: string, card: number, lift: Lift | null) {
		if (quality.low || !this.#stage.el) return;
		const m = messy(card);
		const [x, y, k] = project(DISCARD_AT[0] + m.du, DISCARD_AT[1] + m.dv);
		this.thrown.push({
			id: uid(),
			card,
			from: lift?.at ?? this.handAt(userId),
			w0: lift?.w ?? this.#heldW(userId),
			rot0: lift?.rot ?? 0,
			to: [x, y],
			w1: PILE_CARD_W * k,
			rot1: m.rot
		});
	}
	landed(id: number) {
		this.thrown = this.thrown.filter((t) => t.id !== id);
	}

	/** A pile-up is being taken: the felt counts it down while the cards go. */
	taking(userId: string) {
		this.taker = userId;
		setTimeout(() => {
			if (this.taker === userId && this.takingLeft === 0) this.taker = null;
		}, 6_000);
	}
	/** The next new cards in your hand come from someone's hand, not the deck. */
	fromHand(userId: string) {
		this.#source = this.#stage.avatarAt(userId);
	}

	/**
	 * New cards in your hand: held back, then flown in one at a time and shown
	 * as each lands, so none of them just appears.
	 */
	arrive(cards: number[]) {
		const stage = this.#stage;
		const me = this.#me();
		if (!cards.length || !me) return;
		if (quality.low || !stage.el) return;
		this.incoming = new Set([...this.incoming, ...cards]);
		const source = this.#source;
		this.#source = null;
		const each = cards.length > 3 ? Math.min(150, 2400 / cards.length) : 110;
		const wait = this.#book(cards.length * each + dealFlyMs());
		this.#deliver(me, cards.length, each, wait, source, (i) => {
			const next = new Set(this.incoming);
			next.delete(cards[i]!);
			this.incoming = next;
		});
	}

	/** Cards off the deck to other players, `each` apiece, their counts climbing as they land. */
	give(to: string[], each: number, take = false) {
		const stage = this.#stage;
		const others = to.filter((id) => id !== this.#me());
		if (!others.length || each < 1 || quality.low || !stage.el) return;
		for (const id of others) this.owed[id] = (this.owed[id] ?? 0) + each;
		const gap = take || each > 3 ? Math.min(150, 2400 / each) : others.length > 1 ? 45 : 110;
		const wait = this.#book(others.length * each * gap + dealFlyMs());
		let n = 0;
		for (let i = 0; i < each; i++)
			for (const id of others)
				this.#deliver(id, 1, gap, wait + n++ * gap, null, () => {
					this.owed[id] = Math.max(0, (this.owed[id] ?? 0) - 1);
				});
	}

	/** `count` cards flying to a hand, `gap` ms apart after `wait`, the beam holding where they come from. */
	#deliver(
		userId: string,
		count: number,
		gap: number,
		wait: number,
		source: Pt | null,
		landed: (i: number) => void
	) {
		const stage = this.#stage;
		const dealer = this.#dealer;
		const at = this.handAt(userId);
		const from = source ?? DECK_PT;
		const fromK = source
			? (HELD_W / FLIGHT_W) * stage.scale
			: (DRAW_W / FLIGHT_W) * project(...DRAW_AT)[2] * stage.scale;
		gsap.delayedCall(wait / 1000, () => {
			if (!stage.el) return;
			dealer.look(at[0]);
			const beam = dealer.grab(from, {
				halo: 16,
				hold: source ? undefined : () => stage.el?.querySelectorAll('[data-tag="deck"]') ?? []
			});
			for (let i = 0; i < count; i++) {
				this.#flights.add({
					kind: 'card',
					d: 0,
					from: stage.toScreen(from),
					to: stage.toScreen(at),
					startScale: fromK,
					endScale: (this.#heldW(userId) / FLIGHT_W) * stage.scale,
					rot: userId === this.#me() ? 0 : stage.sideOf(userId) * 8,
					delay: i * gap,
					done: () => landed(i)
				});
				play('deal', { volume: 0.6, delayMs: i * gap });
			}
			gsap.delayedCall((count * gap + dealFlyMs()) / 1000, () => {
				dealer.release(beam);
				if (!dealer.busy) dealer.rest();
			});
		});
	}

	/** A knocked-out player's hand goes back under the deck. */
	takeBack(userId: string, count: number) {
		const stage = this.#stage;
		if (!stage.el || count < 1) return;
		const dealer = this.#dealer;
		const deck = stage.toScreen(DECK_PT);
		const deckK = (DRAW_W / FLIGHT_W) * project(...DRAW_AT)[2] * stage.scale;
		const from = stage.toScreen(this.handAt(userId));
		dealer.look(this.handAt(userId)[0]);
		const beam = dealer.grab(DECK_PT, { halo: 16, flow: -1 });
		const n = Math.min(10, count);
		for (let i = 0; i < n; i++)
			this.#flights.add({
				kind: 'card',
				d: 0,
				from,
				to: deck,
				startScale: (this.#heldW(userId) / FLIGHT_W) * stage.scale,
				endScale: deckK,
				rot: 0,
				delay: i * 70
			});
		gsap.delayedCall((n * 70 + dealFlyMs() + 80) / 1000, () => {
			dealer.release(beam);
			if (!dealer.busy) dealer.rest();
		});
	}

	/** Hands changing places (a 7): the beam carries the cards across. Yours come in by `arrive`. */
	swap(a: string, b: string) {
		const me = this.#me();
		if (a === me) this.fromHand(b);
		if (b === me) this.fromHand(a);
		for (const [from, to] of [
			[a, b],
			[b, a]
		] as const)
			if (to !== me && this.#stage.el && !quality.low)
				this.#deliver(to, 3, 90, this.#book(3 * 90 + dealFlyMs()), this.handAt(from), () => {});
	}

	/** The discards go back into the deck: the pile dissolves into the beam. */
	reshuffle() {
		const dealer = this.#dealer;
		if (!this.#stage.el) return;
		const [x, y, k] = project(...DISCARD_AT);
		dealer.look(x);
		dealer.dissolve([x, y], PILE_CARD_W * k * 1.4, PILE_CARD_W * k, BITS, 18);
		const beam = dealer.grab(flat(...DRAW_AT), { halo: 16, flow: -1 });
		gsap.delayedCall(0.6, () => dealer.release(beam));
	}
}

const BITS = ['#ff6b78', '#ffcf4a', '#43dc90', '#62b0ff', '#fffdf6'];
