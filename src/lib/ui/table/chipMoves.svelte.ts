// Chips moving round the table: bets swept into the pot, winnings carried
// home by the dealer's beam, chips you throw from the bet sheet. The pot and
// the bets on the felt and the stacks show what has landed, not what the
// server already counts.
import { untrack } from 'svelte';
import { quality } from '#lib/client/quality.svelte.ts';
import { play } from '#lib/client/sound.svelte.ts';
import { DENOMS, type Chips, type GameEvent } from '#lib/rules/client.ts';
import { chipList, looksLike, pilesAround, seeded, without } from './chips';
import { TV_PIVOT } from './dealer.svelte';
import { flyMs, uid, type Flight } from './flights.svelte';
import { DECK, MY_BET, POT_PILE, project, STAGE_AREA, type Pt } from './geometry';
import { flat, type ChipParts } from './stage.svelte';

/** a bet on the felt, next to the player's own chips */
export const BET_K = 0.7;
/** a chip landing on your avatar */
const MINE_K = 0.6;

/** a chip you threw on the felt from the bet sheet, before the server takes it */
interface Tossed {
	id: number;
	d: number;
	u: number;
	v: number;
}
/** the dealer's beam carrying a chip from one spot to another */
export interface CarryJob {
	id: number;
	pick: Pt;
	drop: Pt;
	chip: number;
	delay: number;
	onpick?: () => void;
	ondrop?: () => void;
}

const valueOf = (chips: Chips) => chips.reduce((s, n, i) => s + n * DENOMS[i]!, 0);
const topChip = (amount: number) => looksLike(amount).at(-1) ?? 5;

export class ChipMoves {
	/** bets the beam has yet to pick up: they stay drawn where they were */
	held = $state<{ key: number; userId: string; amount: number; at: Pt }[]>([]);
	/** on its way to the pot, not shown in it yet */
	inbound = $state(0);
	/** the pot as shown while its winnings are being carried off */
	potHold = $state<number | null>(null);
	/** bets still flying, per player, not shown on the felt yet */
	landing = $state<Record<string, number>>({});
	carries = $state<CarryJob[]>([]);
	/** when the beam is free again (the board waits for it) */
	busyUntil = 0;
	tossed = $state<Tossed[]>([]);
	flying = $state<Tossed[]>([]);
	/** chips the server already counts in a stack that haven't got there on screen (or left it) */
	unlanded = $state<Record<string, number>>({});
	#landsWith = new WeakMap<GameEvent, () => void>();
	/** Telly's cut and its change, shown on the stack once he takes it (`repaid`) */
	#cuts = new Map<string, (() => void)[]>();
	/** the hand the holds are for: a new hand starts with every stack as the server has it */
	#holdsFor = $state(-1);

	#view: ChipParts['view'];
	#me: ChipParts['me'];
	#stage: ChipParts['stage'];
	#dealer: ChipParts['dealer'];
	#flights: ChipParts['flights'];
	#round = 0;
	/** your thrown chips, kept a moment after your turn so the bet can push them on */
	#committed: { at: number; chips: Tossed[] } | null = null;
	#landRnd = seeded(11);

	readonly bets = $derived.by(() =>
		this.#view()
			.players.filter((p) => p.streetBet > 0 && p.seat !== null)
			.map((p) => ({ userId: p.userId, amount: p.streetBet, at: this.#stage.betSpot(p.userId) }))
	);
	readonly streetBets = $derived.by(() =>
		this.#view().players.reduce((a, p) => a + p.streetBet, 0)
	);
	/** the pot in the middle, as it shows */
	readonly middle = $derived.by(() =>
		Math.max(0, (this.potHold ?? this.#view().potValue - this.streetBets) - this.inbound)
	);
	readonly potPiles = $derived.by(() => {
		const view = this.#view();
		const chips =
			(this.potHold === null ? without(view.pot, view.potValue - this.middle) : null) ??
			looksLike(this.middle);
		return pilesAround(chips, POT_PILE, view.handNo);
	});
	/**
	 * The bets on the felt, as they show. A player can have a bet still waiting
	 * for the beam from an earlier street (an all-in run-out on a slow phone),
	 * so each pile has its own `id`, not the player's.
	 */
	readonly shownBets = $derived([
		...this.bets
			.map((b) => ({ ...b, id: b.userId, amount: b.amount - (this.landing[b.userId] ?? 0) }))
			.filter((b) => b.amount > 0),
		...this.held
			.filter((h) => !this.bets.some((b) => b.userId === h.userId))
			.map((h) => ({ ...h, id: `held${h.key}` }))
	]);

	constructor({ view, me, stage, dealer, flights }: ChipParts) {
		this.#view = view;
		this.#me = me;
		this.#stage = stage;
		this.#dealer = dealer;
		this.#flights = flights;

		// a new turn: your thrown chips are either the bet now, or nothing
		$effect(() => {
			void view().turnNo;
			untrack(() => {
				if (this.tossed.length) this.#committed = { at: Date.now(), chips: this.tossed };
				this.clearTossed();
			});
		});

		// the street is over: the beam sweeps each bet into the pot
		let lastBets = new Map<string, { amount: number; at: Pt }>();
		let lastHand = -1;
		$effect.pre(() => {
			const now = this.bets;
			const hand = view().handNo;
			const cleared = this.streetBets === 0;
			untrack(() => {
				const was = lastBets;
				const same = hand === lastHand;
				lastBets = new Map(now.map((b) => [b.userId, { amount: b.amount, at: b.at }]));
				lastHand = hand;
				if (!same || !cleared || quality.low || !stage.el) return;
				let i = 0;
				for (const [userId, b] of was) {
					if (now.some((x) => x.userId === userId)) continue;
					const key = uid();
					this.held.push({ key, userId, amount: b.amount, at: b.at });
					this.inbound += b.amount;
					const delay = i * 220;
					this.carries.push({
						id: uid(),
						pick: flat(...b.at),
						drop: flat(POT_PILE[0] + ((i % 3) - 1) * 14, POT_PILE[1] + 6),
						chip: topChip(b.amount),
						delay,
						onpick: () => (this.held = this.held.filter((h) => h.key !== key)),
						ondrop: () => {
							this.inbound -= b.amount;
							play('bet', { volume: 0.35 });
						}
					});
					this.busyUntil = Date.now() + delay + 1400;
					i++;
				}
			});
		});
	}

	/** A stack as it shows: winnings count once they land, Telly's cut once he takes it. */
	stackOf(userId: string, value: number) {
		if (this.#view().handNo !== this.#holdsFor) return value;
		return Math.max(0, value - (this.unlanded[userId] ?? 0));
	}
	stackChips(p: { userId: string; stack: Chips; stackValue: number }): Chips {
		if (this.stackOf(p.userId, p.stackValue) === p.stackValue) return p.stack;
		const list = looksLike(this.stackOf(p.userId, p.stackValue));
		return DENOMS.map((d) => list.filter((x) => x === d).length) as unknown as Chips;
	}

	/** As a commit arrives, before it paints: a hand's winnings stay off the stacks till they land. */
	expect(e: GameEvent) {
		if (e.t !== 'chips' || quality.low || !this.#stage.el) return;
		const v = valueOf(e.chips);
		const [userId, amount] =
			e.reason === 'win' || e.reason === 'change'
				? [e.to, v]
				: e.reason === 'repay'
					? [e.from, -v]
					: [null, 0];
		if (!userId || !amount) return;
		const hand = this.#view().handNo;
		if (hand !== this.#holdsFor) {
			this.#holdsFor = hand;
			this.unlanded = {};
			this.#cuts.clear();
		}
		// only the change from Telly's cut waits for him; an ante's or a bet's shows as it's given
		if (e.reason === 'change' && !this.#cuts.has(userId)) return;
		this.unlanded[userId] = (this.unlanded[userId] ?? 0) + amount;
		let done = false;
		const land = () => {
			if (done || hand !== this.#holdsFor) return;
			done = true;
			const left = (this.unlanded[userId] ?? 0) - amount;
			if (left) this.unlanded[userId] = left;
			else delete this.unlanded[userId];
		};
		setTimeout(land, 15_000);
		if (e.reason === 'win') this.#landsWith.set(e, land);
		else this.#cuts.set(userId, [...(this.#cuts.get(userId) ?? []), land]);
	}

	/** The table is done with the hand (the showdown is coming up): every stack shows what it holds. */
	settle() {
		this.#holdsFor = -1;
		this.unlanded = {};
		this.#cuts.clear();
	}

	clearTossed() {
		this.tossed = [];
		this.flying = [];
		this.#round++;
	}

	carried(id: number) {
		this.carries = this.carries.filter((c) => c.id !== id);
	}

	/** A chip thrown from the bet sheet onto the felt in front of you. */
	throwChip(d: number, from: DOMRect) {
		play('throw', { volume: 0.7, delayMs: flyMs() - 40 });
		const [u, v] = this.#landingSpot();
		const id = uid();
		const round = this.#round;
		const chip = { id, d, u, v };
		this.flying.push(chip);
		const [x, y, k] = project(u, v);
		const [sx, sy] = this.#stage.toScreen([x, y]);
		this.#flights.add({
			kind: 'chip',
			d,
			from: [from.left + from.width / 2, from.top + from.height / 2],
			to: [sx, sy],
			startScale: from.width / 40,
			endScale: 0.75 * k * this.#stage.scale,
			delay: 0,
			done: () => {
				if (round !== this.#round) return;
				this.flying = this.flying.filter((f) => f.id !== id);
				this.tossed.push(chip);
			}
		});
	}

	#landingSpot(): Pt {
		const { u0, u1, v0, v1 } = STAGE_AREA;
		const r = this.#landRnd;
		for (let i = 0; i < 40; i++) {
			const u = u0 + r() * (u1 - u0);
			const v = v0 + r() * (v1 - v0);
			if ([...this.tossed, ...this.flying].every((t) => Math.hypot(t.u - u, (t.v - v) * 0.8) > 24))
				return [u, v];
		}
		return [u0 + r() * (u1 - u0), v0 + r() * (v1 - v0)];
	}

	/**
	 * Telly takes his cut of a pot to pay back a loan: his beam lifts a few of
	 * the player's chips off their stack and up into his screen.
	 */
	repaid(userId: string, amount: number) {
		for (const land of this.#cuts.get(userId) ?? []) land();
		this.#cuts.delete(userId);
		const dealer = this.#dealer;
		const stage = this.#stage;
		dealer.show('cash', 2.6);
		play('pot', { volume: 0.75 });
		if (quality.low || !stage.has(userId)) return;
		const from: Pt =
			userId === this.#me()?.userId ? stage.avatarAt(userId) : flat(...stage.slotOf(userId).stack);
		const into: Pt = [TV_PIVOT[0], TV_PIVOT[1] + 6];
		looksLike(amount)
			.slice(-3)
			.forEach((chip, i) =>
				this.carries.push({
					id: uid(),
					pick: [from[0] + (i - 1) * 8, from[1]],
					drop: into,
					chip,
					delay: i * 200,
					ondrop: () => {
						dealer.kick(0.5);
						play('throw', { volume: 0.5 });
					}
				})
			);
	}

	/** Winnings carried from the pot to a player's stack by the beam. */
	#deliver(to: string, chips: Chips, landed: () => void) {
		const amount = valueOf(chips);
		const me = this.#me();
		const dest: Pt | null =
			to === me?.userId
				? flat(...MY_BET)
				: this.#stage.slots.has(to)
					? flat(...this.#stage.slotOf(to).stack)
					: null;
		if (!dest || !amount) return false;
		this.potHold = (this.potHold ?? 0) + amount;
		this.carries.push({
			id: uid(),
			pick: flat(...POT_PILE),
			drop: dest,
			chip: topChip(amount),
			delay: Math.max(200, this.busyUntil - Date.now()),
			onpick: () => {
				this.potHold =
					this.potHold !== null && this.potHold > amount ? this.potHold - amount : null;
				this.#dealer.show('happy', 1.8);
			},
			ondrop: () => {
				play('pot', { volume: 0.8 });
				if (to === me?.userId) this.#toMe(this.#stage.toScreen(dest), chips, undefined, landed);
				else landed();
			}
		});
		return true;
	}

	/** Chips headed for the pot don't show in it until they land. Returns "landed". */
	#arriving(e: Extract<GameEvent, { t: 'chips' }>): () => void {
		const v = valueOf(e.chips);
		if (e.to !== 'pot' || !v) return () => {};
		const bet = e.reason === 'bet';
		if (bet) this.landing[e.from] = (this.landing[e.from] ?? 0) + v;
		else this.inbound += v;
		let landed = false;
		const done = () => {
			if (landed) return;
			landed = true;
			if (bet) this.landing[e.from] = Math.max(0, (this.landing[e.from] ?? 0) - v);
			else this.inbound = Math.max(0, this.inbound - v);
		};
		setTimeout(done, 2500);
		return done;
	}

	#toMe(src: Pt, chips: Chips, startScale = 0.75 * this.#stage.scale, done?: () => void) {
		const r = this.#stage.myStack();
		const list = chipList(chips).slice(0, 5);
		if (!r || !list.length) return done?.();
		this.#flights.add(
			...list.map((d, i) => ({
				kind: 'chip' as const,
				d,
				from: src,
				to: r,
				startScale,
				endScale: MINE_K,
				endSq: 1,
				delay: i * 60,
				done: i === list.length - 1 ? done : undefined
			}))
		);
	}

	/** Some chips that move between two stage points. */
	#flyStage(d: number, from: Pt, to: Pt, delay = 0, done?: () => void): boolean {
		if (!this.#stage.el || this.#flights.list.length > 24) return false;
		const k = 0.75 * BET_K * this.#stage.scale;
		this.#flights.add({
			done,
			kind: 'chip',
			d,
			from: this.#stage.toScreen(from),
			to: this.#stage.toScreen(to),
			startScale: k,
			endScale: k,
			delay
		});
		return true;
	}

	/** Chips changed hands: show them going there. */
	moved(e: Extract<GameEvent, { t: 'chips' }>) {
		const stage = this.#stage;
		const me = this.#me();
		const landed = this.#landsWith.get(e) ?? (() => {});
		if (
			e.reason === 'win' &&
			e.from === 'pot' &&
			!quality.low &&
			stage.el &&
			this.#deliver(e.to, e.chips, landed)
		)
			return;
		landed();
		// Telly's cut is shown once the pot has landed (`repaid`)
		if (e.reason === 'repay') return;
		if (e.reason === 'change') this.#dealer.show('cash', 1.3);
		if (e.reason === 'win') play('pot', { volume: 0.8, delayMs: 60 });
		else if (e.reason === 'change') play('throw', { volume: 0.55, delayMs: flyMs() - 40 });
		else play(e.reason === 'ante' ? 'throw' : 'bet', { volume: 0.7, delayMs: flyMs() - 40 });
		const fromSpot = e.from === 'pot' ? POT_PILE : e.from === 'dealer' ? DECK : null;
		const toSpot = e.to === 'pot' ? POT_PILE : e.to === 'dealer' ? DECK : null;

		if (me && e.from === me.userId && toSpot && stage.el) {
			const [bx, by, bk] = project(...(e.reason === 'bet' ? stage.betSpot(e.from) : toSpot));
			const dest = stage.toScreen([bx, by]);
			const thrown =
				this.#committed && Date.now() - this.#committed.at < 4000 ? this.#committed.chips : null;
			this.#committed = null;
			const land = this.#arriving(e);
			let chips: Omit<Flight, 'id'>[] = [];
			if (thrown) {
				// the chips you threw slide on to where the bet sits
				chips = thrown.map((t, i) => {
					const [x, y, k] = project(t.u, t.v);
					return {
						kind: 'chip',
						d: t.d,
						from: stage.toScreen([x, y]),
						to: dest,
						startScale: 0.75 * k * stage.scale,
						endScale: 0.75 * bk * stage.scale,
						slide: true,
						delay: i * 40
					};
				});
			} else {
				const r = stage.myStack();
				if (r)
					chips = chipList(e.chips)
						.slice(0, 5)
						.map((d, i) => ({
							kind: 'chip',
							d,
							from: r,
							to: dest,
							startScale: MINE_K,
							startSq: 1,
							endScale: 0.75 * bk * stage.scale,
							delay: i * 60
						}));
			}
			if (chips.length) {
				chips.at(-1)!.done = land;
				this.#flights.add(...chips);
			} else land();
			return;
		}
		if (me && e.to === me.userId && stage.el) {
			this.#toMe(stage.toScreen(fromSpot ? flat(...fromSpot) : stage.avatarAt(e.from)), e.chips);
			return;
		}
		const d =
			DENOMS[
				Math.max(
					0,
					e.chips.findLastIndex((n) => n > 0)
				)
			]!;
		const a: Pt = fromSpot ? flat(...fromSpot) : stage.avatarAt(e.from);
		const b: Pt = toSpot
			? flat(...(e.reason === 'bet' ? stage.betSpot(e.from) : toSpot))
			: stage.avatarAt(e.to);
		const n = Math.min(
			5,
			Math.max(
				1,
				e.chips.reduce((s, x) => s + x, 0)
			)
		);
		if (e.reason === 'change' && !quality.low && stage.el) {
			const drop = stage.slots.has(e.to) ? flat(...stage.slotOf(e.to).stack) : b;
			this.carries.push({ id: uid(), pick: a, drop, chip: d, delay: 0 });
			return;
		}
		const land = this.#arriving(e);
		let flew = false;
		for (let i = 0; i < n; i++)
			flew = this.#flyStage(d, a, b, i * 60, i === n - 1 ? land : undefined) || flew;
		if (!flew) land();
	}
}
