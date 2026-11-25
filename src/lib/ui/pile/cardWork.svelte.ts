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
const gap = () => (quality.low ? 0 : 70);

export class CardWork {
	thrown = $state<Throw[]>([]);
	/** played cards not on the pile yet (nor in their hand any more) */
	readonly hidden = $derived(new Set(this.thrown.map((t) => t.card)));

	#stage: Stage;
	#dealer: Dealer;
	#flights: Flights;
	#me: () => string | null;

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

	/** Cards off the deck into hands, `each` apiece, while the beam holds the deck. */
	give(to: string[], each: number) {
		const stage = this.#stage;
		if (!stage.el || !to.length || each < 1) return;
		const dealer = this.#dealer;
		const from = stage.toScreen(DECK_PT);
		const deckK = (DRAW_W / FLIGHT_W) * project(...DRAW_AT)[2] * stage.scale;
		const beam = dealer.grab(DECK_PT, {
			halo: 16,
			hold: () => stage.el?.querySelectorAll('[data-tag="deck"]') ?? []
		});
		let n = 0;
		for (let i = 0; i < each; i++)
			for (const id of to) {
				const at = this.handAt(id);
				const delay = n++ * gap();
				this.#flights.add({
					kind: 'card',
					d: 0,
					from,
					to: stage.toScreen(at),
					startScale: deckK,
					endScale: (this.#heldW(id) / FLIGHT_W) * stage.scale,
					rot: id === this.#me() ? 0 : stage.sideOf(id) * 8,
					delay
				});
				play('deal', { volume: 0.6, delayMs: delay });
				gsap.delayedCall(delay / 1000, () => dealer.look(at[0]));
			}
		gsap.delayedCall((n * gap() + dealFlyMs() + 80) / 1000, () => {
			dealer.release(beam);
			if (!dealer.busy) dealer.rest();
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
				delay: i * gap()
			});
		gsap.delayedCall((n * gap() + dealFlyMs() + 80) / 1000, () => {
			dealer.release(beam);
			if (!dealer.busy) dealer.rest();
		});
	}

	/** Hands changing places (a 7): the beam carries each across. */
	swap(a: string, b: string) {
		const stage = this.#stage;
		if (!stage.el) return;
		const dealer = this.#dealer;
		for (const [from, to] of [
			[a, b],
			[b, a]
		] as const) {
			const at = this.handAt(to);
			const beam = dealer.grab(at, { halo: 14 });
			for (let i = 0; i < 3; i++)
				this.#flights.add({
					kind: 'card',
					d: 0,
					from: stage.toScreen(this.handAt(from)),
					to: stage.toScreen(at),
					startScale: (this.#heldW(from) / FLIGHT_W) * stage.scale,
					endScale: (this.#heldW(to) / FLIGHT_W) * stage.scale,
					rot: 0,
					delay: i * gap()
				});
			gsap.delayedCall((3 * gap() + dealFlyMs()) / 1000, () => dealer.release(beam));
		}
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
