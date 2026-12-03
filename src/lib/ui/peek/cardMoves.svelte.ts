// Peek's cards on the move: the deal, a card drawn up into Telly's beam, put
// into someone's four or thrown on the pile, two cards swapping places, a card
// lifting while someone looks at it, and the ones you're shown turning face
// up for a moment. The felt shows what has landed, not what the server
// already counts.
import { quality } from '#lib/client/quality.svelte.ts';
import { play } from '#lib/client/sound.svelte.ts';
import type { Card, Glimpse, Spot } from '#lib/rules/client.ts';
import type { Dealer } from '../table/dealer.svelte';
import { dealFlyMs, type Flights } from '../table/flights.svelte';
import { DECK, project, type Pt } from '../table/geometry';
import type { Stage } from '../table/stage.svelte';
import { gridOf, HELD_AT, HELD_W, mineAt, MINE_W, PILE_AT, PILE_W } from './geometry';

/** how long a card you're shown stays face up */
const SHOWN_MS = 3200;
/** your opening two, at the deal */
const OPENING_MS = 5000;
/** a card someone looks at stays lifted */
const LIT_MS = 1700;
/** the card every flight draws (Flights), scaled to fit where it goes */
const FLY_W = 34;

export interface MoveParts {
	stage: Stage;
	dealer: Dealer;
	flights: Flights;
	/** your id, when you have a seat */
	me: () => string | null;
}

export class PeekMoves {
	/** cards of the deal still in the air, per player: theirs show as they land */
	dealing = $state<Record<string, number>>({});
	/** cards on their way to the pile: its top shows once they land */
	pileHold = $state(0);
	/** the card in play is still flying up into the beam */
	heldLanding = $state(false);
	/** cards lifted (being looked at, or swapped), per owner */
	lit = $state<Record<string, number[]>>({});
	/** faces up on your screen now, by `owner:slot` */
	faceUp = $state<Record<string, Card>>({});
	/** when the last move lands (the round's end waits for it) */
	busyUntil = 0;
	/** the round whose deal has been shown: what you're shown waits for it */
	dealt = $state(-1);

	#p: MoveParts;
	#timers = new Set<ReturnType<typeof setTimeout>>();
	#shown = new Set<string>();

	/** `round`: the round on the table when it opens, already dealt */
	constructor(parts: MoveParts, round: number) {
		this.#p = parts;
		this.dealt = round;
		$effect(() => () => {
			for (const t of this.#timers) clearTimeout(t);
		});
	}

	#later(ms: number, f: () => void) {
		const t = setTimeout(() => {
			this.#timers.delete(t);
			f();
		}, ms);
		this.#timers.add(t);
	}

	/** A card in someone's four, on the stage, and how wide it shows. */
	spotAt(owner: string, slot: number): { at: Pt; w: number; upright: boolean } {
		const { stage } = this.#p;
		if (owner === this.#p.me()) return { at: mineAt(slot), w: MINE_W, upright: true };
		const c = gridOf(stage.slotOf(owner))[slot]!;
		return { at: [c.x, c.y], w: c.w, upright: false };
	}
	#deck(): { at: Pt; w: number } {
		const [x, y, k] = project(...DECK);
		return { at: [x, y], w: 40 * k };
	}
	#pile(): { at: Pt; w: number } {
		const [x, y, k] = project(...PILE_AT);
		return { at: [x, y], w: PILE_W * k };
	}

	#fly(
		from: { at: Pt; w: number; upright?: boolean },
		to: { at: Pt; w: number; upright?: boolean },
		opts: { card?: Card | null; delay?: number; done?: () => void } = {}
	) {
		const { stage, flights } = this.#p;
		if (quality.low || !stage.el) return void opts.done?.();
		const k = stage.scale / FLY_W;
		flights.add({
			kind: 'card',
			d: 0,
			card: opts.card ?? null,
			from: stage.toScreen(from.at),
			to: stage.toScreen(to.at),
			startScale: from.w * k,
			endScale: to.w * k,
			startSq: from.upright ? 1 : undefined,
			endSq: to.upright ? 1 : undefined,
			delay: opts.delay ?? 0,
			done: opts.done
		});
		this.busyUntil = Math.max(this.busyUntil, Date.now() + (opts.delay ?? 0) + dealFlyMs() + 200);
	}

	/** Four each off the deck, one at a time round the table. */
	deal(round: number, order: string[]) {
		this.dealt = round;
		this.lit = {};
		this.pileHold = 0;
		if (quality.low || !this.#p.stage.el) return void (this.dealing = {});
		play('shuffle', { volume: 0.6 });
		this.dealing = Object.fromEntries(order.map((id) => [id, 4]));
		const deck = this.#deck();
		for (let i = 0; i < 4; i++)
			order.forEach((id, j) => {
				this.#fly(deck, this.spotAt(id, i), {
					delay: 300 + (i * order.length + j) * 80,
					done: () => {
						const left = (this.dealing[id] ?? 1) - 1;
						if (left > 0) this.dealing[id] = left;
						else delete this.dealing[id];
						play('flip', { volume: 0.35 });
					}
				});
			});
	}
	/** how many of a player's four have landed */
	landed(userId: string) {
		return 4 - (this.dealing[userId] ?? 0);
	}

	/** Off the deck or the pile, up into Telly's beam. */
	/**
	 * Off the deck or the pile, up in Telly's beam. He lets go once it's there:
	 * a beam held through someone's whole think would redraw every frame.
	 */
	drew(from: 'deck' | 'pile', card: Card | null) {
		const src = from === 'deck' ? this.#deck() : this.#pile();
		this.heldLanding = true;
		play('flip', { volume: 0.6 });
		const beam = this.#p.dealer.grab(HELD_AT, { halo: 18, quiet: true });
		this.#fly(
			src,
			{ at: HELD_AT, w: HELD_W, upright: true },
			{
				card,
				done: () => {
					this.heldLanding = false;
					this.#later(250, () => this.#p.dealer.release(beam));
				}
			}
		);
	}

	/** The card in play goes into a four (face up if it showed, as it did); the one it replaces goes face up on the pile. */
	placed(owner: string, slot: number, out: Card, held: Card | null) {
		const spot = this.spotAt(owner, slot);
		this.#lift(owner, [slot]);
		this.#fly({ at: HELD_AT, w: HELD_W, upright: true }, spot, { card: held });
		this.#toPile(spot, out, 160);
	}

	/** Thrown from the beam onto the pile. */
	tossed(card: Card) {
		this.#toPile({ at: HELD_AT, w: HELD_W, upright: true }, card, 0);
	}

	#toPile(from: { at: Pt; w: number; upright?: boolean }, card: Card, delay: number) {
		this.pileHold += 1;
		play('flip', { volume: 0.7, delayMs: delay + 200 });
		this.#fly(from, this.#pile(), {
			card,
			delay,
			done: () => (this.pileHold = Math.max(0, this.pileHold - 1))
		});
	}

	/** Someone looks at a card: it lifts for everyone. */
	looked(at: Spot) {
		this.#lift(at.owner, [at.slot]);
		play('flip', { volume: 0.4 });
	}

	/** Two cards change places. */
	traded(a: Spot, b: Spot) {
		const pa = this.spotAt(a.owner, a.slot);
		const pb = this.spotAt(b.owner, b.slot);
		this.#lift(a.owner, [a.slot]);
		this.#lift(b.owner, [b.slot]);
		this.#fly(pa, pb);
		this.#fly(pb, pa, { delay: 60 });
		play('flip', { volume: 0.7 });
	}

	#lift(owner: string, slots: number[]) {
		this.lit = { ...this.lit, [owner]: [...(this.lit[owner] ?? []), ...slots] };
		this.#later(LIT_MS, () => {
			const left = (this.lit[owner] ?? []).filter((s) => !slots.includes(s));
			const { [owner]: _, ...rest } = this.lit;
			this.lit = left.length ? { ...rest, [owner]: left } : rest;
		});
	}

	/** What you were shown turns face up on your screen for a moment, once each. */
	show(glimpses: Glimpse[]) {
		if (!glimpses.length) return void this.#shown.clear();
		const wait = Math.max(0, this.busyUntil - Date.now());
		for (const g of glimpses) {
			const key = `${g.owner}:${g.slot}:${g.card}`;
			if (this.#shown.has(key)) continue;
			this.#shown.add(key);
			const at = `${g.owner}:${g.slot}`;
			const opening = Object.keys(this.dealing).length > 0;
			this.#later(wait, () => {
				this.faceUp = { ...this.faceUp, [at]: g.card };
				this.#later(opening ? OPENING_MS : SHOWN_MS, () => {
					const { [at]: _, ...rest } = this.faceUp;
					this.faceUp = rest;
				});
			});
		}
	}

	/** A player's four as you see them now: faces where you're shown one. */
	facesOf(owner: string, reveal: Card[] | null): (Card | null)[] {
		return [0, 1, 2, 3].map((i) => reveal?.[i] ?? this.faceUp[`${owner}:${i}`] ?? null);
	}
}
