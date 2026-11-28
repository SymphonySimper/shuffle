// The dealer's card work: the shuffle, dealing two cards to each player,
// everyone picking theirs up, mucking a fold, and turning the board.
import { gsap } from 'gsap';
import { untrack } from 'svelte';
import { quality } from '#lib/client/quality.svelte.ts';
import { play } from '#lib/client/sound.svelte.ts';
import type { GameEvent } from '#lib/rules/client.ts';
import { RISE_S, SETTLE_S, type ShuffleBeam } from './ShuffleDeck.svelte';
import { flyMs, uid } from './flights.svelte';
import { BOARD, BOARD_W, DECK, MY_CARDS, project, type HeldCard, type Pt } from './geometry';
import type { Lying } from './Pickup.svelte';
import { DECK_PT, even, type TableParts } from './stage.svelte';

/** between one board card and the next */
export const FLIP_GAP = 200;
/** before the first board card leaves the deck */
export const BOARD_IN = 160;
/** seconds of the shuffle's own moves */
export const SHUFFLE_MOVES = 1.3;
const shuffleMs = () => (quality.low ? 300 : (RISE_S + SHUFFLE_MOVES + SETTLE_S) * 1000);
const dealGap = () => (quality.low ? 60 : 110);
const pickMs = () => (quality.low ? 420 : 950);
const pickGap = () => (quality.low ? 40 : 110);
/** the colours of a card's back, and of its face, for dissolving them */
const BACKS = ['#2a3f9a', '#16225a', '#fff6e6', '#ffcf4a'];
const FACE_BITS = ['#fffdf6', '#f1e6d0', '#d81f36', '#1d1520'];

/** a player's two cards rising off the felt into their hand (or a fold's, out of it) */
export interface PickJob {
	id: number;
	userId: string;
	anchor: Pt;
	from: [Lying, Lying];
	to: [HeldCard, HeldCard];
	w: number;
	delay: number;
	duration: number;
	toss: boolean;
}

export class Dealing {
	shuffling = $state(false);
	pickups = $state<PickJob[]>([]);
	/** how many board cards have been dealt out on screen */
	boardOut = $state(0);
	#hand = $state<{
		hand: number;
		landed: Record<string, number>;
		picked: Record<string, boolean>;
		held: Record<string, boolean>;
	} | null>(null);
	/** the shuffle in the air: where the beam aims and what it holds */
	#shuffled: ShuffleBeam | null = null;
	#boardSeen = 0;

	#parts: TableParts;
	#beam: { busyUntil: number };

	readonly #dealingNow = $derived.by(
		() => this.#hand !== null && this.#hand.hand === this.#parts.view().handNo
	);

	/**
	 * `beam.busyUntil`: when the beam is done with chips. The board waits for
	 * it, then pushes it on, so the pot goes to the winner after the river.
	 */
	constructor(parts: TableParts, beam: { busyUntil: number }) {
		this.#parts = parts;
		this.#beam = beam;
		const { view, stage } = parts;
		$effect(() => {
			if (view().board.length) this.#boardSeen = view().board.length;
		});
		let started = false;
		$effect(() => {
			const n = view().board.length;
			const hand = view().handNo;
			untrack(() => {
				if (!started || n <= this.boardOut || quality.low || !stage.el) {
					if (started)
						for (let i = 0; i < n - this.boardOut; i++)
							play('flip', { volume: 0.75, delayMs: i * FLIP_GAP });
					started = true;
					this.boardOut = n;
					return;
				}
				const wait = Math.max(0, this.#beam.busyUntil - Date.now() - 500);
				this.#beam.busyUntil = Date.now() + wait + BOARD_IN + (n - this.boardOut) * FLIP_GAP + 700;
				gsap.delayedCall(wait / 1000, () => {
					const from = this.boardOut;
					if (view().handNo !== hand || from >= n) return;
					this.boardOut = n;
					this.#dealBoard(from, n);
				});
			});
		});
	}

	/** how many of a player's cards have landed on the felt */
	cardsShown(userId: string) {
		return this.#dealingNow ? (this.#hand!.landed[userId] ?? 0) : 2;
	}
	/** their cards are still lying on the felt */
	onFelt(userId: string) {
		return this.#dealingNow && !this.#hand!.picked[userId];
	}
	/** they have their cards in hand */
	holding(userId: string) {
		return !this.#dealingNow || !!this.#hand!.held[userId];
	}

	/** The ShuffleDeck in the air tells the beam what to follow. */
	shuffledBy(d: ShuffleBeam | null) {
		this.#shuffled = d;
	}

	/** A hand is coming: nobody holds cards until it is dealt (which waits a tick). */
	expect(e: Extract<GameEvent, { t: 'hand' }>) {
		this.#hand = { hand: e.handNo, landed: {}, picked: {}, held: {} };
	}

	/** A new hand: shuffle, then deal two cards round the table. */
	deal(e: Extract<GameEvent, { t: 'hand' }>) {
		const { me, stage, dealer, flights } = this.#parts;
		const hand = e.handNo;
		this.expect(e);
		if (this.#boardSeen && !quality.low)
			BOARD.slice(0, this.#boardSeen).forEach(([u, v], i) => {
				const [x, y, k] = project(u, v);
				gsap.delayedCall(i * 0.07, () =>
					dealer.dissolve([x, y], BOARD_W * k, BOARD_W * k, FACE_BITS, 14)
				);
			});
		this.#boardSeen = 0;
		this.shuffling = true;
		play('shuffle', { volume: 0.8 });
		const SHUFFLE_MS = shuffleMs();
		setTimeout(() => ((this.shuffling = false), (this.#shuffled = null)), SHUFFLE_MS);
		if (!stage.el) {
			this.#hand = null;
			return;
		}
		const deckBeam = dealer.grab(() => this.#shuffled?.aim() ?? DECK_PT, {
			halo: 16,
			hold: () => this.#shuffled?.cards() ?? stage.el?.querySelectorAll('[data-tag="deck"]') ?? [],
			cover: () => this.#shuffled?.cover() ?? []
		});
		dealer.look(DECK_PT[0]);
		(['load1', 'load2', 'load3'] as const).forEach((f, i) =>
			gsap.delayedCall(((i / 3) * SHUFFLE_MS) / 1000, () => dealer.show(f))
		);
		const from = stage.toScreen(DECK_PT);
		const deckK = (40 / 34) * project(...DECK)[2]! * stage.scale;
		const myId = me()?.userId;
		let n = 0;
		for (let r = 0; r < 2; r++)
			for (const id of e.dealt) {
				const delay = SHUFFLE_MS + n++ * dealGap();
				let target: Pt, rot: number, size: number;
				if (id === myId) {
					const [x, y, k] = project(MY_CARDS[0] + (r ? 35 : -35), MY_CARDS[1]);
					target = [x, y];
					rot = r ? 6 : -7;
					size = (62 / 34) * k;
				} else if (stage.slots.has(id)) {
					const sl = stage.slotOf(id);
					const [x, y, k] = project(sl.cards[0] + (r ? 6 : -6), sl.cards[1] - (r ? 2 : 0));
					target = [x, y];
					rot = sl.rot + (r ? 6 : -6);
					size = k * even(sl.cards);
				} else continue;
				flights.add({
					kind: 'card',
					d: 0,
					from,
					to: stage.toScreen(target),
					startScale: deckK,
					endScale: size * stage.scale,
					rot,
					delay,
					done: () => {
						if (this.#hand?.hand === hand) this.#hand.landed[id] = (this.#hand.landed[id] ?? 0) + 1;
					}
				});
				play('deal', { volume: 0.7, delayMs: delay });
				const lookAt = target[0];
				setTimeout(() => {
					if (dealer.face.startsWith('load')) dealer.show('focus');
					dealer.look(lookAt);
				}, delay);
			}
		const pickers = e.dealt.filter((id) => stage.has(id));
		const dealt = SHUFFLE_MS + n * dealGap() + flyMs();
		setTimeout(() => {
			dealer.release(deckBeam);
			dealer.show('idle');
		}, dealt);
		setTimeout(() => this.#pickUp(hand, pickers), dealt + 250);
	}

	#pickUp(hand: number, userIds: string[]) {
		const { stage, dealer } = this.#parts;
		if (!this.#hand || this.#hand.hand !== hand) return;
		if (!userIds.length) {
			this.#hand = null;
			return;
		}
		userIds.forEach((userId, i) => {
			const h = stage.handOf(userId);
			this.#hand!.picked[userId] = true;
			this.pickups.push({
				id: uid(),
				userId,
				anchor: h.anchor,
				from: stage.lying(userId, h.anchor, h.w),
				to: h.to,
				w: h.w,
				delay: i * pickGap(),
				duration: pickMs(),
				toss: false
			});
		});
		gsap.delayedCall((userIds.length * pickGap() + pickMs()) / 1000, () => dealer.rest());
	}

	/** A Pickup finished. */
	pickedUp(job: PickJob) {
		this.pickups = this.pickups.filter((j) => j.id !== job.id);
		const hand = this.#hand;
		if (job.toss || !hand) return;
		hand.held[job.userId] = true;
		if (Object.keys(hand.picked).every((id) => hand.held[id])) this.#hand = null;
	}

	/**
	 * A fold: the cards go back down on the felt and the beam dissolves them.
	 * `flicked`: you flicked yours away already, so they only dissolve.
	 */
	toss(userId: string, flicked: boolean, then?: () => void) {
		const { stage } = this.#parts;
		if (!this.holding(userId) || !stage.has(userId)) {
			if (then) gsap.delayedCall(0.4, then);
			return;
		}
		if (!flicked) {
			const h = stage.handOf(userId);
			this.pickups.push({
				id: uid(),
				userId,
				anchor: h.anchor,
				from: stage.lying(userId, h.anchor, h.w),
				to: h.to,
				w: h.w,
				delay: 0,
				duration: 450,
				toss: true
			});
		}
		this.#muck(userId, then);
	}

	#muck(userId: string, then?: () => void) {
		const { stage, dealer } = this.#parts;
		if (quality.low) {
			if (then) gsap.delayedCall(0.4, then);
			return;
		}
		const pair = stage.feltPair(userId);
		const [x, y, k] = project((pair[0].u + pair[1].u) / 2, (pair[0].v + pair[1].v) / 2);
		const w = pair[0].w * k;
		gsap.delayedCall(0.2, () => {
			dealer.show('focus', 1.4);
			dealer.look(x);
			const beam = dealer.grab([x, y], { flow: -1, halo: w * 0.8 });
			gsap.delayedCall(0.22, () => {
				dealer.release(beam);
				dealer.dissolve([x, y], w * 1.5, w * 0.9, BACKS, 18).then(() => {
					if (!dealer.busy) dealer.rest();
					then?.();
				});
			});
		});
	}

	#dealBoard(from: number, n: number) {
		const { stage, dealer } = this.#parts;
		const count = n - from;
		for (let i = 0; i < count; i++)
			play('flip', { volume: 0.75, delayMs: BOARD_IN + i * FLIP_GAP + 390 });
		const [dx, dy] = DECK_PT;
		dealer.show('focus', (BOARD_IN + count * FLIP_GAP + 900) / 1000);
		dealer.dissolve([dx + 18, dy - 14], 16, 20, BACKS, 10);
		const slide = gsap.parseEase('power3.out');
		for (let i = 0; i < count; i++) {
			const [u, v] = BOARD[Math.min(4, from + i)]!;
			const at = { k: 0 };
			const pos = (): Pt => {
				const k = slide(at.k);
				const [x, y] = project(DECK[0] + (u - DECK[0]) * k, DECK[1] + (v - DECK[1]) * k);
				return [x, y];
			};
			gsap
				.timeline({ delay: (i * FLIP_GAP) / 1000 })
				.call(() => {
					dealer.look(project(u, v)[0]);
					const tag = `[data-tag="board${from + i}"]`;
					const beam = dealer.grab(pos, {
						halo: 15,
						power: 0.75,
						hold: () => stage.el?.querySelectorAll(tag) ?? []
					});
					gsap.delayedCall(BOARD_IN / 1000 + 0.62, () => dealer.release(beam));
				})
				.to(at, { k: 1, duration: 0.26, ease: 'none' }, BOARD_IN / 1000);
		}
		gsap.delayedCall((BOARD_IN + count * FLIP_GAP + 1100) / 1000, () => {
			if (!dealer.busy) dealer.rest();
		});
	}
}
