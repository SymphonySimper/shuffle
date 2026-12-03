// Telly's card work in Pile-Up: his beam does all of it, as in poker. It holds
// the deck while cards fly off it to a hand, lifts a played card out of its
// hand and lays it on the pile, carries a hand back under the deck when its
// player is knocked out, and swaps hands across the table. A few cards fly to
// a hand at a time (FLY_MAX); each one counts its share in as it lands, so a
// deal or a big pile-up is a handful of flights, not dozens.
import { gsap } from 'gsap';
import { quality } from '#lib/client/quality.svelte.ts';
import { play } from '#lib/client/sound.svelte.ts';
import type { Dealer } from '../table/dealer.svelte';
import { dealFlyMs, uid, type Flights } from '../table/flights.svelte';
import { HELD_W, project, STAGE_W, type Pt } from '../table/geometry';
import { DECK_PT, flat, type Stage } from '../table/stage.svelte';
import {
	DISCARD_AT,
	DRAW_AT,
	DRAW_W,
	HAND_CARD_W,
	HAND_Y,
	messy,
	PILE_CARD_W,
	PILE_SHOWN_W
} from './geometry';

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
export const THROW_MS = 850;
/** at most this many cards fly to one hand at a time */
const FLY_MAX = 3;
/** a landed flight's cards count into the hand this far apart */
const COUNT_MS = 45;

/** `count` cards in at most FLY_MAX flights: how many each one carries */
function shares(count: number): number[] {
	const n = Math.min(FLY_MAX, count);
	return Array.from(
		{ length: n },
		(_, i) => Math.floor((count * (i + 1)) / n) - Math.floor((count * i) / n)
	);
}
/** `n` cards counted in one after another */
const countIn = (n: number, one: () => void) => {
	for (let i = 0; i < n; i++) setTimeout(one, i * COUNT_MS);
};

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
	/** bumped when a player's whole hand goes: cards still flying to the old one count no more */
	#hands: Record<string, number> = {};
	/** A delivery to a player's hand: `n` cards off their count when it lands. */
	#lands(userId: string, n: number) {
		const hand = this.#hands[userId] ?? 0;
		return () => {
			const left = this.owed[userId] ?? 0;
			if (hand === (this.#hands[userId] ?? 0) && left > 0)
				this.owed[userId] = Math.max(0, left - n);
		};
	}
	/** who is taking a pile-up right now: the total counts down as their cards land */
	takers = $state.raw(new Set<string>());
	/** a pile-up's total before the draw card on its way lands (null: show the real one) */
	heldPile = $state<number | null>(null);
	/** cards still flying to whoever took the latest pile-up (an earlier take finishes quietly) */
	get takingLeft(): number {
		const id = [...this.takers].at(-1);
		if (!id) return 0;
		return id === this.#me() ? this.incoming.size : (this.owed[id] ?? 0);
	}

	/** how many deliveries are taking cards off the deck right now */
	holdingDeck = $state(0);
	/** when the card being thrown lands: cards dealt meanwhile wait for it */
	#landsAt = 0;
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
	/**
	 * How long a delivery waits: only for a card being thrown onto the pile.
	 * Deliveries never queue behind each other, so a busy table never falls behind.
	 */
	#wait(): number {
		return Math.max(0, this.#landsAt - performance.now());
	}
	/** A draw card is on its way: the pile-up's total shows its old value till it lands. */
	holdPile(before: number) {
		if (quality.low) return;
		this.heldPile = before;
		const left = this.#wait();
		setTimeout(() => {
			if (this.heldPile === before) this.heldPile = null;
		}, left);
	}
	/** Something is about to be thrown: whatever comes next waits for it to land. */
	reserve(ms: number) {
		if (!quality.low) this.#landsAt = Math.max(this.#landsAt, performance.now() + ms);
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
			w1: PILE_SHOWN_W,
			rot1: m.rot
		});
	}
	landed(id: number) {
		this.thrown = this.thrown.filter((t) => t.id !== id);
	}

	/**
	 * Cards are on their way to a hand: called the moment the news arrives,
	 * before it paints, so a seat's count (or a pile-up's total) never shows
	 * the cards before they have flown. `give` flies them later.
	 */
	expect(userId: string, count: number, take = false) {
		if (userId === this.#me() || count < 1) return;
		this.owed[userId] = (this.owed[userId] ?? 0) + count;
	}

	/** A pile-up is being taken: the felt counts it down while the cards go. */
	taking(userId: string) {
		this.takers = new Set([...this.takers, userId]);
		const done = () => {
			const left = userId === this.#me() ? this.incoming.size : (this.owed[userId] ?? 0);
			if (left > 0) return void setTimeout(done, 500);
			const next = new Set(this.takers);
			next.delete(userId);
			this.takers = next;
		};
		setTimeout(done, 1_500);
	}
	/** The next new cards in your hand come from someone's hand, not the deck. */
	fromHand(userId: string) {
		this.#source = this.#stage.avatarAt(userId);
	}

	/**
	 * New cards in your hand: held back, then flown in a few at a time, each
	 * flight's cards shown one after another as it lands, so none just appears.
	 */
	arrive(cards: number[]) {
		const stage = this.#stage;
		const me = this.#me();
		if (!cards.length || !me) return;
		if (quality.low || !stage.el) return;
		this.incoming = new Set([...this.incoming, ...cards]);
		const source = this.#source;
		this.#source = null;
		const landed = (card: number) => () => {
			const next = new Set(this.incoming);
			next.delete(card);
			this.incoming = next;
		};
		let at = 0;
		const flights = shares(cards.length).map((n) => {
			const chunk = cards.slice(at, (at += n));
			return {
				userId: me,
				landed: () => chunk.forEach((c, i) => setTimeout(landed(c), i * COUNT_MS))
			};
		});
		// waits for a card being thrown in the same move (your hand updates as the move arrives)
		this.#deliver(flights, 140, this.#wait(), source);
	}

	/** Cards off the deck to other players, `each` apiece, their counts climbing as they land. */
	give(to: string[], each: number, take = false) {
		const stage = this.#stage;
		const others = to.filter((id) => id !== this.#me());
		if (!others.length || each < 1) return;
		if (quality.low || !stage.el) {
			for (const id of others) this.owed[id] = Math.max(0, (this.owed[id] ?? 0) - each);
			return;
		}
		const gap = others.length > 1 && !take ? 70 : 140;
		// the table already waited for this move's thrown card: start now, one beam for the lot
		const cards: { userId: string; landed: () => void }[] = [];
		for (const n of shares(each))
			for (const id of others) {
				const one = this.#lands(id, 1);
				cards.push({ userId: id, landed: () => countIn(n, one) });
			}
		this.#deliver(cards, gap, 0, null);
	}

	/**
	 * Cards flying `gap` ms apart, after `wait`, each to its player's hand, while
	 * one beam holds where they come from (the deck, or a swapped hand).
	 */
	#deliver(
		cards: { userId: string; landed: () => void }[],
		gap: number,
		wait: number,
		source: Pt | null,
		beam = true
	) {
		const stage = this.#stage;
		const dealer = this.#dealer;
		if (!cards.length) return;
		const from = source ?? DECK_PT;
		const fromK = source
			? (HELD_W / FLIGHT_W) * stage.scale
			: (DRAW_W / FLIGHT_W) * project(...DRAW_AT)[2] * stage.scale;
		gsap.delayedCall(wait / 1000, () => {
			if (!stage.el) return cards.forEach((c) => c.landed());
			// the deck glows while the beam holds it (FlatPiles), as a fade, not the beam's
			// per-frame filter: in Pile-Up the beam is at the deck nearly all the time
			const held = beam ? dealer.grab(from, { halo: 16 }) : null;
			if (!source) this.holdingDeck += 1;
			let lookedAt = '';
			cards.forEach((c, i) => {
				const at = this.handAt(c.userId);
				this.#flights.add({
					kind: 'card',
					d: 0,
					from: stage.toScreen(from),
					to: stage.toScreen(at),
					startScale: fromK,
					endScale: (this.#heldW(c.userId) / FLIGHT_W) * stage.scale,
					rot: c.userId === this.#me() ? 0 : stage.sideOf(c.userId) * 8,
					delay: i * gap,
					done: c.landed
				});
				play('deal', { volume: 0.6, delayMs: i * gap });
				// Telly follows the cards round the table, not every single one
				if (beam && c.userId !== lookedAt) {
					lookedAt = c.userId;
					gsap.delayedCall((i * gap) / 1000, () => dealer.look(at[0]));
				}
			});
			gsap.delayedCall((cards.length * gap + dealFlyMs()) / 1000, () => {
				if (!source) this.holdingDeck = Math.max(0, this.holdingDeck - 1);
				dealer.release(held);
				if (!dealer.busy) dealer.rest();
			});
		});
	}

	/** A knocked-out player's hand goes back under the deck, in the beam. */
	takeBack(userId: string, count: number) {
		const stage = this.#stage;
		if (!stage.el || count < 1 || quality.low) return;
		const dealer = this.#dealer;
		const deckK = (DRAW_W / FLIGHT_W) * project(...DRAW_AT)[2] * stage.scale;
		const from = this.handAt(userId);
		dealer.look(from[0]);
		const beam = dealer.grab(DECK_PT, { halo: 16, flow: -1 });
		const n = Math.min(FLY_MAX, count);
		for (let i = 0; i < n; i++)
			this.#flights.add({
				kind: 'card',
				d: 0,
				from: stage.toScreen(from),
				to: stage.toScreen(DECK_PT),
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

	/** Before it paints: a hand about to change owner (a 7, a 0) shows its old count till it moves. */
	holdHand(userId: string, was: number, now: number) {
		if (userId === this.#me() || quality.low || !this.#stage.el) return;
		this.owed[userId] = (this.owed[userId] ?? 0) + now - was;
	}

	/**
	 * A whole hand going to another player: their count starts from nothing and
	 * climbs as the cards land, as yours does (`arrive`).
	 */
	handOver(from: string, to: string, count: number, beam: boolean) {
		if (to === this.#me()) return this.fromHand(from);
		this.#hands[to] = (this.#hands[to] ?? 0) + 1;
		if (quality.low || !this.#stage.el || count < 1) return void (this.owed[to] = 0);
		this.owed[to] = count;
		const one = this.#lands(to, 1);
		this.#deliver(
			shares(count).map((n) => ({ userId: to, landed: () => countIn(n, one) })),
			140,
			0,
			this.handAt(from),
			beam
		);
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
