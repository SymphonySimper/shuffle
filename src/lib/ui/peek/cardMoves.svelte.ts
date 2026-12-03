// Peek's cards on the move: last round's cards gathered into the deck, the
// shuffle, the deal and the pile's first card, a card drawn up into Telly's
// beam, put into someone's four or thrown on the pile, two cards swapping
// places, a card lifting while someone looks at it, the ones you're shown
// turning face up for a moment, and everyone's four turning up at the end,
// one player at a time up in the beam. Everyone else's four are in their
// hands, so their cards fly to and from their seat unless a row is showing
// them. The table shows what has landed, not what the server already counts.
import { quality } from '#lib/client/quality.svelte.ts';
import { play } from '#lib/client/sound.svelte.ts';
import type { Card, Glimpse, PeekHand, Spot } from '#lib/rules/client.ts';
import type { Dealer } from '../table/dealer.svelte';
import { dealFlyMs, type Flights } from '../table/flights.svelte';
import type { Pt } from '../table/geometry';
import { Shuffler, shuffleMs } from '../table/shuffler.svelte';
import type { Stage } from '../table/stage.svelte';
import {
	beamRow,
	deckSpot,
	HELD_AT,
	HELD_W,
	mineAt,
	MINE_LIFT,
	MINE_W,
	pileSpot,
	ROW_LIFT,
	SEAT_W,
	plateRow
} from './geometry';

/** how long a card you're shown stays face up */
const SHOWN_MS = 3200;
/** your opening two, at the deal */
const OPENING_MS = 5000;
/** a card someone looks at stays lifted */
const LIT_MS = 1700;
/** the card every flight draws (Flights), scaled to fit where it goes */
const FLY_W = 34;
/** between one card of the deal and the next */
const DEAL_GAP = 85;
/** someone's four up in the beam for someone else's power */
const BEAM_MS = 2400;
/** at the round's end, each player's four up in the beam: coming up, between one card turning up and the next, then held */
const ARRIVE_MS = 320;
const FLIP_GAP = 85;
const HOLD_MS = 520;
/** a card being swapped out turns up where it is for this long before it goes */
const TURN_MS = 320;
/** the card put in shows face up where it landed for this long, then turns down */
const PUT_MS = 450;

/** What was left on the table when a round ended, to gather into the deck. */
export interface LeftOver {
	/** whose four, with the faces that showed */
	fours: { owner: string; cards: (Card | null)[] }[];
	/** the pile's top card, if there was a pile */
	top: Card | null;
}

export interface MoveParts {
	stage: Stage;
	dealer: Dealer;
	flights: Flights;
	/** your id, when you have a seat */
	me: () => string | null;
	/** whose four your power has brought up to you */
	up: () => string | null;
}

/** Someone's four up in Telly's beam, for everyone. */
export interface Beamed {
	owner: string;
	lit: number[];
	label: string;
}

export class PeekMoves {
	/** cards of the deal still in the air, per player: theirs show as they land */
	dealing = $state<Record<string, number>>({});
	/** cards on their way to the pile: its top shows once they land */
	pileHold = $state(0);
	/** the card in play is still flying up into the beam */
	heldLanding = $state(false);
	/** the card in play, waiting in the beam once it's been put in, until it flies there */
	parked = $state.raw<{ card: Card | null } | null>(null);
	/** cards in the air out of a four, by `owner:slot`: their place shows nothing */
	away = $state<Record<string, true>>({});
	/** cards lifted (being looked at, or swapped), per owner */
	lit = $state<Record<string, number[]>>({});
	/** faces up on your screen now, by `owner:slot` */
	faceUp = $state<Record<string, Card>>({});
	/** faces up for everyone while a card is swapped into a four, by `owner:slot` */
	turned = $state<Record<string, Card>>({});
	/** when the last move lands (the round's end waits for it) */
	busyUntil = 0;
	/** the round whose deal has been shown: what you're shown waits for it */
	dealt = $state(-1);
	/** the deck is up in Telly's beam being shuffled */
	readonly shuffle = new Shuffler();
	/** the deck is away (gathered cards still landing, or being shuffled) */
	deckAway = $state(false);
	/** the round's deal is still on its way round the table: nobody moves yet */
	dealingNow = $state(false);
	/** at the round's end: how many of each player's four have turned up so far */
	flipped = $state<Record<string, number> | null>(null);
	/** whose four are up in Telly's beam */
	beam = $state<Beamed | null>(null);

	#p: MoveParts;
	#timers = new Set<ReturnType<typeof setTimeout>>();
	#shown = new Set<string>();
	#beamOff: ReturnType<typeof setTimeout> | null = null;
	#beamGrip: ReturnType<Dealer['grab']> = null;

	/** `round`: the round on the table when it opens, already dealt */
	constructor(parts: MoveParts, round: number) {
		this.#p = parts;
		this.dealt = round;
		$effect(() => () => {
			for (const t of this.#timers) clearTimeout(t);
			if (this.#beamOff) clearTimeout(this.#beamOff);
		});
	}

	#later(ms: number, f: () => void) {
		const t = setTimeout(() => {
			this.#timers.delete(t);
			f();
		}, ms);
		this.#timers.add(t);
	}

	/** A card in someone's four, on the stage, and how wide it shows: theirs are at their seat unless a row shows them. */
	spotAt(owner: string, slot: number): { at: Pt; w: number; upright: boolean } {
		if (owner === this.#p.me()) return { at: mineAt(slot), w: MINE_W, upright: true };
		const row = this.#rowOf(owner);
		if (row) return { at: row.at[slot]!, w: row.w, upright: true };
		return { at: this.#p.stage.avatarAt(owner), w: SEAT_W, upright: true };
	}

	#rowOf = (owner: string) =>
		this.beam?.owner === owner ? beamRow() : this.#p.up() === owner ? plateRow() : null;

	/** Someone's four up in Telly's beam for a while (`ms`; for good with none), the `lit` ones lifted. */
	spotlight(owner: string, lit: number[], label: string, ms: number | null = BEAM_MS) {
		const { dealer } = this.#p;
		if (this.#beamOff) clearTimeout(this.#beamOff);
		this.beam = { owner, lit, label };
		if (!this.#beamGrip) {
			const r = beamRow();
			this.#beamGrip = dealer.grab([HELD_AT[0], r.at[0]![1]], { quiet: true });
		}
		this.#beamOff = ms === null ? null : setTimeout(() => this.unspotlight(), ms);
	}
	unspotlight() {
		if (this.#beamOff) clearTimeout(this.#beamOff);
		this.#beamOff = null;
		this.beam = null;
		this.#p.dealer.release(this.#beamGrip);
		this.#beamGrip = null;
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

	/**
	 * A new round: what's left of the last one flies back into the deck, Telly
	 * shuffles it, deals four each one at a time round the table and turns the
	 * pile's first card. `order`: who's dealt in, from the dealer's left.
	 */
	deal(round: number, order: string[], top: Card, left: LeftOver) {
		const { stage, dealer } = this.#p;
		this.dealt = round;
		this.lit = {};
		this.flipped = null;
		this.faceUp = {};
		this.turned = {};
		this.away = {};
		this.parked = null;
		if (this.beam) this.unspotlight();
		this.#shown.clear();
		if (quality.low || !stage.el) {
			this.dealing = {};
			this.pileHold = 0;
			return;
		}
		this.dealing = Object.fromEntries(order.map((id) => [id, 4]));
		this.pileHold = 1;
		this.deckAway = true;
		this.dealingNow = true;
		const deck = deckSpot();
		let n = 0;
		for (const f of left.fours)
			f.cards.forEach((card, slot) => {
				if (!stage.has(f.owner) && f.owner !== this.#p.me()) return;
				this.#fly(this.spotAt(f.owner, slot), deck, { card, delay: n++ * 35 });
			});
		if (left.top !== null) this.#fly(pileSpot(), deck, { card: left.top, delay: n++ * 35 });
		const gathered = n ? n * 35 + dealFlyMs() : 0;
		const start = gathered + shuffleMs();
		let i = 0;
		for (let r = 0; r < 4; r++)
			for (const id of order) {
				const delay = start + i++ * DEAL_GAP;
				this.#fly(deck, this.spotAt(id, r), {
					delay,
					done: () => {
						const rest = (this.dealing[id] ?? 1) - 1;
						if (rest > 0) this.dealing[id] = rest;
						else delete this.dealing[id];
					}
				});
				play('deal', { volume: 0.6, delayMs: delay });
				if (id !== this.#p.me()) this.#later(delay, () => dealer.look(stage.avatarAt(id)[0]));
			}
		const turn = start + i * DEAL_GAP + 120;
		this.#shuffle(gathered, turn + dealFlyMs());
		this.#later(start, () => dealer.show('focus'));
		this.#fly(deck, pileSpot(), {
			card: top,
			delay: turn,
			done: () => {
				this.pileHold = 0;
				this.dealingNow = false;
				play('flip', { volume: 0.7 });
				dealer.rest();
			}
		});
	}

	/** The deck goes up in the beam once the gathered cards are in; his beam lets go at `until`. */
	#shuffle(after: number, until: number) {
		const { dealer, stage } = this.#p;
		this.#later(after, () => {
			const ms = this.shuffle.start();
			const beam = this.shuffle.hold(
				dealer,
				deckSpot().at,
				() => stage.el?.querySelectorAll('[data-tag="peek-deck"]') ?? [],
				ms
			);
			this.#later(ms, () => (this.deckAway = false));
			this.#later(until - after, () => dealer.release(beam));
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
		const src = from === 'deck' ? deckSpot() : pileSpot();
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

	/**
	 * The card in play goes into a four, `after` ms from now (once that four
	 * is up): the one it replaces turns up where it is, then the two change
	 * places, the one put in (face up if it showed) turning down once there.
	 */
	placed(owner: string, slot: number, out: Card, held: Card | null, after = 0) {
		const at = `${owner}:${slot}`;
		this.#lift(owner, [slot]);
		if (quality.low || !this.#p.stage.el)
			return void this.#toPile(this.spotAt(owner, slot), out, 0);
		const parked = { card: held };
		this.parked = parked;
		this.pileHold += 1;
		this.busyUntil = Math.max(this.busyUntil, Date.now() + after + TURN_MS + dealFlyMs() + 200);
		this.#later(after, () => this.#face(at, out));
		this.#later(after + TURN_MS, () => {
			const spot = this.#liftedAt(owner, slot);
			if (this.parked === parked) this.parked = null;
			// turned to what lands while it's away, so nothing flips as it lands
			this.#face(at, held);
			this.away = { ...this.away, [at]: true };
			this.#toPile(spot, out, 0, true);
			this.#fly({ at: HELD_AT, w: HELD_W, upright: true }, spot, { card: held });
			// by the clock, not the flight's end: a flight in a hidden tab may never end
			this.#later(dealFlyMs(), () => {
				const { [at]: _, ...rest } = this.away;
				this.away = rest;
			});
			if (held !== null) this.#later(dealFlyMs() + PUT_MS, () => this.#face(at, null));
		});
	}
	/** which of a player's four are in the air */
	awayOf(owner: string): number[] {
		return [0, 1, 2, 3].filter((slot) => this.away[`${owner}:${slot}`]);
	}
	#face(at: string, card: Card | null) {
		const { [at]: _, ...rest } = this.turned;
		this.turned = card === null ? rest : { ...rest, [at]: card };
	}
	/** where a lifted card is: yours rise further */
	#liftedAt(owner: string, slot: number) {
		const spot = this.spotAt(owner, slot);
		const lift = owner === this.#p.me() ? MINE_LIFT : this.#rowOf(owner) ? ROW_LIFT : 0;
		return { ...spot, at: [spot.at[0], spot.at[1] - lift] as Pt };
	}

	/** Thrown from the beam onto the pile. */
	tossed(card: Card) {
		this.#toPile({ at: HELD_AT, w: HELD_W, upright: true }, card, 0);
	}

	/** `held`: the pile's top was already held back for it */
	#toPile(from: { at: Pt; w: number; upright?: boolean }, card: Card, delay: number, held = false) {
		if (!held) this.pileHold += 1;
		play('flip', { volume: 0.7, delayMs: delay + 200 });
		this.#fly(from, pileSpot(), {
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

	#each = (hands: PeekHand[]) =>
		ARRIVE_MS + 4 * FLIP_GAP + (hands.length > 4 ? HOLD_MS / 2 : HOLD_MS);
	/** whose four turn up in the beam at the round's end: everyone's but yours, which turn up where they are */
	#beamed = (hands: PeekHand[]) => hands.filter((h) => h.userId !== this.#p.me());
	/** how long everyone's four takes to turn up at the round's end */
	revealMs(hands: PeekHand[]) {
		if (quality.low || !this.#p.stage.el) return 0;
		return Math.max(1, this.#beamed(hands).length) * this.#each(hands);
	}

	/**
	 * The round is over: nobody's four shows until it turns up, `after` ms
	 * from now (the round's end waits for it).
	 */
	expectReveal(hands: PeekHand[], after: number) {
		if (quality.low || !this.#p.stage.el) return;
		this.flipped = Object.fromEntries(hands.map((h) => [h.userId, 0]));
		this.busyUntil = Math.max(this.busyUntil, Date.now() + after + this.revealMs(hands) + 1400);
	}

	/**
	 * Everyone's four turns up, a card at a time: yours where they are, then
	 * everyone else's up in the beam, one player after another, the winners
	 * last. How long it takes.
	 */
	reveal(hands: PeekHand[], nameOf: (userId: string) => string, winners: Set<string>): number {
		if (!this.flipped) return 0;
		const each = this.#each(hands);
		const ms = this.revealMs(hands);
		const flip = (owner: string, at: number) => {
			for (let slot = 0; slot < 4; slot++)
				this.#later(at + slot * FLIP_GAP, () => {
					if (!this.flipped) return;
					this.flipped = { ...this.flipped, [owner]: slot + 1 };
					play('flip', { volume: 0.45 });
				});
		};
		const mine = hands.find((h) => h.userId === this.#p.me());
		if (mine) flip(mine.userId, 0);
		const beamed = this.#beamed(hands).sort(
			(a, b) => +winners.has(a.userId) - +winners.has(b.userId)
		);
		beamed.forEach((h, p) => {
			this.#later(p * each, () =>
				this.spotlight(h.userId, [], nameOf(h.userId).toUpperCase(), null)
			);
			flip(h.userId, p * each + ARRIVE_MS);
		});
		// a winner's four stay up while the table takes it in
		this.#later(ms, () => {
			if (this.beam && !winners.has(this.beam.owner)) this.unspotlight();
			this.#p.dealer.rest();
		});
		return ms;
	}
	/** a player's four has all turned up (or there was nothing to wait for) */
	allUp(owner: string) {
		return (this.flipped?.[owner] ?? 4) >= 4;
	}

	/** A player's four as you see them now: faces where you're shown one, or the round's end has turned it up. */
	facesOf(owner: string, reveal: Card[] | null): (Card | null)[] {
		const up = this.flipped?.[owner] ?? 4;
		return [0, 1, 2, 3].map(
			(i) =>
				(i < up ? reveal?.[i] : undefined) ??
				this.turned[`${owner}:${i}`] ??
				this.faceUp[`${owner}:${i}`] ??
				null
		);
	}
}
