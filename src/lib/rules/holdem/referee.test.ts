import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { fullDeck, rankOf, suitOf, type Card } from '../cards';
import { valueOf } from '../chips';
import { deriveDeck } from '../deck';
import { bestHand, compareScores } from '../evaluator';
import { act, canStartHand, conservationGap, createGame, legalActions, startHand } from './engine';
import { DEFAULT_SETTINGS, MAX_SEATS, minBet } from './settings';
import type { HoldemState, Intent, Player, Settings } from './types';

// The referee re-derives every rule on its own (hand ranking, side pots, turn
// order, minimum bets and raises, when betting reopens) and checks the engine
// against it after every action. Shared code is limited to card and chip data.

// `pnpm test` plays a sample on every run (fast-check picks new cases each
// time); `just test-deep` (DEEP=1) plays the full count and also checks that
// the games reached every hard case often enough.
const DEEP = !!process.env.DEEP;
const GAMES = DEEP ? 400 : 50;

const desc = (a: number[]) => [...a].sort((x, y) => y - x);

function straightTop(ranks: number[]): number {
	const set = new Set(ranks);
	if (set.has(14)) set.add(1);
	for (let top = 14; top >= 5; top--)
		if ([0, 1, 2, 3, 4].every((k) => set.has(top - k))) return top;
	return 0;
}

export function score7(cards: Card[]): number[] {
	const ranks = cards.map(rankOf);
	const suits = new Map<string, number[]>();
	for (const c of cards) suits.set(suitOf(c), [...(suits.get(suitOf(c)) ?? []), rankOf(c)]);
	const flush = [...suits.values()].find((rs) => rs.length >= 5);
	if (flush) {
		const sf = straightTop(flush);
		if (sf) return [sf === 14 ? 9 : 8, sf];
	}
	const count = new Map<number, number>();
	for (const r of ranks) count.set(r, (count.get(r) ?? 0) + 1);
	const ofSize = (n: number) => desc([...count].filter(([, c]) => c === n).map(([r]) => r));
	const [quads, trips, pairs] = [ofSize(4), ofSize(3), ofSize(2)];
	const kickers = (skip: number[], n: number) =>
		desc(ranks.filter((r) => !skip.includes(r))).slice(0, n);
	if (quads.length) return [7, quads[0]!, ...kickers([quads[0]!], 1)];
	if (trips.length && trips.length + pairs.length >= 2)
		return [6, trips[0]!, desc([...trips.slice(1), ...pairs])[0]!];
	if (flush) return [5, ...desc(flush).slice(0, 5)];
	const st = straightTop(ranks);
	if (st) return [4, st];
	if (trips.length) return [3, trips[0]!, ...kickers([trips[0]!], 2)];
	if (pairs.length >= 2) return [2, pairs[0]!, pairs[1]!, ...kickers(pairs.slice(0, 2), 1)];
	if (pairs.length) return [1, pairs[0]!, ...kickers([pairs[0]!], 3)];
	return [0, ...desc(ranks).slice(0, 5)];
}

const stackOf = (p: Player) => valueOf(p.stack);
const seen = { showdowns: 0, sidePots: 0, splits: 0, shortRaises: 0, pocketed: 0, runOuts: 0 };
const bySeat = (s: HoldemState) =>
	s.players.filter((p) => p.seat !== null).sort((a, b) => a.seat! - b.seat!);
function clockwise(s: HoldemState, from: number, pred: (p: Player) => boolean): Player | null {
	for (let i = 1; i <= MAX_SEATS; i++) {
		const p = bySeat(s).find((q) => q.seat === (from + i) % MAX_SEATS);
		if (p && pred(p)) return p;
	}
	return null;
}

interface Street {
	bet: number;
	raiseBy: number;
	acted: Set<string>;
	capped: Set<string>;
}

class Referee {
	street!: Street;
	put = new Map<string, number>();
	stackAtStart = new Map<string, number>();
	constructor(readonly settings: Settings) {}

	canAct = (p: Player) => p.inHand && !p.folded && !p.allIn;

	needs(s: HoldemState, p: Player): boolean {
		if (!this.canAct(p)) return false;
		if (p.streetBet < this.street.bet) return true;
		const actors = s.players.filter(this.canAct).length;
		return !this.street.acted.has(p.userId) && actors >= 2;
	}

	newStreet(bet: number, raiseBy: number) {
		this.street = { bet, raiseBy, acted: new Set(), capped: new Set() };
	}

	expectedNext(s: HoldemState, fromSeat: number): string | null {
		return clockwise(s, fromSeat, (p) => this.needs(s, p))?.userId ?? null;
	}

	startHand(before: HoldemState, after: HoldemState) {
		const dealt = bySeat(before).filter((p) => p.status === 'active' && stackOf(p) > 0);
		const expectButton =
			before.button === null
				? dealt[0]!.seat!
				: clockwise(before, before.button, (p) => dealt.includes(p))!.seat!;
		expect(after.button, 'button moves one dealt seat clockwise').toBe(expectButton);
		const inHand = after.players.filter((p) => p.inHand);
		expect(inHand.map((p) => p.userId).sort()).toEqual(dealt.map((p) => p.userId).sort());

		const holes = inHand.flatMap((p) => p.hole);
		expect(
			inHand.every((p) => p.hole.length === 2),
			'two hole cards each'
		).toBe(true);
		const seen = [...holes, ...after.board, ...after.deck];
		expect(new Set(seen).size, 'no card appears twice').toBe(seen.length);

		this.put.clear();
		this.stackAtStart.clear();
		const b = this.settings.blinds;
		const button = after.players.find((p) => p.seat === after.button)!;
		const sb = !b
			? null
			: dealt.length === 2
				? button
				: clockwise(after, button.seat!, (p) => p.inHand)!;
		const bb = !b ? null : clockwise(after, sb!.seat!, (p) => p.inHand)!;
		for (const p of dealt) {
			const start = stackOf(p);
			this.stackAtStart.set(p.userId, start);
			let owed = Math.min(this.settings.ante, start);
			if (b && p.userId === sb!.userId) owed += Math.min(b.small, start - owed);
			if (b && p.userId === bb!.userId) owed += Math.min(b.big, start - owed);
			const q = after.players.find((x) => x.userId === p.userId)!;
			expect(q.contributed, `${p.userId} posts ante and blinds`).toBe(owed);
			if (after.phase !== 'between') expect(stackOf(q)).toBe(start - owed);
			this.put.set(p.userId, owed);
		}
		if (this.settings.skipPreflop) {
			this.newStreet(0, minBet(this.settings));
			if (after.phase === 'between') return;
			expect(after.phase, 'the hand starts at the flop').toBe('flop');
			expect(after.toAct, 'first to act').toBe(this.expectedNext(after, after.button!));
			return;
		}
		const bet = Math.max(0, ...inHand.map((p) => p.streetBet));
		this.newStreet(bet, b ? b.big : minBet(this.settings));
		if (after.phase !== 'preflop') return;
		const from = b ? bb!.seat! : after.button!;
		expect(after.toAct, 'first to act').toBe(this.expectedNext(after, from));
	}

	legal(s: HoldemState, p: Player) {
		const stack = stackOf(p);
		const { bet, raiseBy, capped } = this.street;
		const toCall = Math.min(bet - p.streetBet, stack);
		const maxTo = p.streetBet + stack;
		return {
			canCheck: toCall === 0,
			toCall,
			canBet: bet === 0 && stack > 0,
			canRaise: bet > 0 && !capped.has(p.userId) && stack > bet - p.streetBet,
			minTo: bet === 0 ? Math.min(minBet(this.settings), maxTo) : Math.min(bet + raiseBy, maxTo),
			maxTo
		};
	}

	allowed(s: HoldemState, p: Player, intent: Intent): boolean {
		const l = this.legal(s, p);
		const amountOk = (n: number) => n % 5 === 0 && n > 0;
		switch (intent.kind) {
			case 'fold':
				return true;
			case 'check':
				return l.canCheck;
			case 'call':
				return l.toCall > 0;
			case 'bet':
				return (
					l.canBet &&
					amountOk(intent.amount) &&
					intent.amount <= l.maxTo &&
					intent.amount >= l.minTo
				);
			case 'raise':
				return l.canRaise && amountOk(intent.to) && intent.to <= l.maxTo && intent.to >= l.minTo;
			case 'allIn':
				return !(
					l.maxTo > this.street.bet &&
					this.street.bet > 0 &&
					this.street.capped.has(p.userId)
				);
			default:
				return false;
		}
	}

	acted(before: HoldemState, after: HoldemState, userId: string) {
		const p0 = before.players.find((p) => p.userId === userId)!;
		const p1 = after.players.find((p) => p.userId === userId)!;
		const paid = p1.contributed - p0.contributed;
		expect(paid).toBeGreaterThanOrEqual(0);
		if (after.phase !== 'between')
			expect(stackOf(p0) - stackOf(p1), 'stack drops by exactly what went in').toBe(paid);
		this.put.set(userId, (this.put.get(userId) ?? 0) + paid);
		const st = this.street;
		const newBet = p0.streetBet + paid;
		if (newBet > st.bet) {
			const by = newBet - st.bet;
			if (by >= st.raiseBy) {
				st.raiseBy = by;
				st.acted = new Set([userId]);
				st.capped = new Set();
			} else {
				seen.shortRaises++;
				for (const q of before.players)
					if (st.bet > 0 && st.acted.has(q.userId) && q.streetBet === st.bet)
						st.capped.add(q.userId);
				st.acted.add(userId);
			}
			st.bet = newBet;
		} else st.acted.add(userId);
	}

	payouts(s: HoldemState): { won: Map<string, number>; pocket: number } {
		const inHand = s.players.filter((p) => p.inHand);
		const live = inHand.filter((p) => !p.folded);
		const won = new Map<string, number>();
		if (live.length === 1) {
			won.set(
				live[0]!.userId,
				[...this.put.values()].reduce((a, b) => a + b, 0)
			);
			return { won, pocket: 0 };
		}
		const score = new Map(live.map((p) => [p.userId, score7([...p.hole, ...s.board])]));
		const levels = [...new Set(live.map((p) => this.put.get(p.userId)!))].sort((a, b) => a - b);
		const pots: { amount: number; eligible: string[] }[] = [];
		let prev = 0;
		for (const level of levels) {
			const amount = inHand.reduce((sum, p) => {
				const c = this.put.get(p.userId)!;
				return sum + Math.max(0, Math.min(c, level) - Math.min(c, prev));
			}, 0);
			const eligible = live.filter((p) => this.put.get(p.userId)! >= level).map((p) => p.userId);
			pots.push({ amount, eligible });
			prev = level;
		}
		const dead =
			[...this.put.values()].reduce((a, c) => a + c, 0) - pots.reduce((a, p) => a + p.amount, 0);
		pots.at(-1)!.amount += dead;
		seen.showdowns++;
		if (pots.filter((p) => p.eligible.length).length > 1) seen.sidePots++;
		let pocket = 0;
		for (const pot of pots) {
			const top = pot.eligible.reduce(
				(t, id) => (compareScores(score.get(id)!, t) > 0 ? score.get(id)! : t),
				[-1]
			);
			const winners = pot.eligible.filter((id) => compareScores(score.get(id)!, top) === 0);
			if (winners.length > 1) seen.splits++;
			const share = Math.floor(pot.amount / winners.length / 5) * 5;
			pocket += pot.amount - share * winners.length;
			for (const id of winners) won.set(id, (won.get(id) ?? 0) + share);
		}
		return { won, pocket };
	}

	finished(s: HoldemState) {
		const { won, pocket } = this.payouts(s);
		const got = new Map(s.lastHand!.winners.map((w) => [w.userId, w.amount]));
		expect(Object.fromEntries(got), 'who wins what').toEqual(Object.fromEntries(won));
		expect(s.lastHand!.pocketed, 'remainder the dealer pockets').toBe(pocket);
		if (pocket) seen.pocketed++;
		for (const p of s.players.filter((x) => x.inHand)) {
			expect(p.folded && got.has(p.userId), 'a folded hand never wins').toBe(false);
			const expected =
				this.stackAtStart.get(p.userId)! - this.put.get(p.userId)! + (won.get(p.userId) ?? 0);
			expect(stackOf(p), `${p.userId} stack after the hand`).toBe(expected);
		}
		expect(valueOf(s.pot)).toBe(0);
	}
}

const BOARD_SIZE: Record<string, number> = { preflop: 0, flop: 3, turn: 4, river: 5 };

function pickIntent(
	s: HoldemState,
	l: ReturnType<Referee['legal']>,
	pick: number,
	size: number
): Intent {
	const amounts = [l.minTo, l.minTo + 5 * size, l.maxTo, l.minTo - 5, l.maxTo + 5, l.minTo + 3];
	const amount = amounts[size % amounts.length]!;
	const intents: Intent[] = [
		{ kind: 'fold' },
		{ kind: 'check' },
		{ kind: 'call' },
		{ kind: 'call' },
		{ kind: 'check' },
		{ kind: 'bet', amount },
		{ kind: 'raise', to: amount },
		{ kind: 'allIn' }
	];
	void s;
	return intents[pick % intents.length]!;
}

function playGame(n: number, settings: Settings, seed: string, moves: [number, number][]) {
	const ids = 'abcdefgh'.slice(0, n).split('');
	const seats = fc.sample(
		fc.shuffledSubarray([0, 1, 2, 3, 4, 5, 6, 7], { minLength: n, maxLength: n }),
		{
			seed: parseInt(seed.slice(0, 8), 16),
			numRuns: 1
		}
	)[0]!;
	let s = createGame(
		settings,
		1,
		ids.map((id, i) => ({ userId: id, name: id, seat: seats[i]! }))
	);
	const ref = new Referee(settings);
	let i = 0;
	for (let hand = 1; hand <= 15 && canStartHand(s) && i < moves.length; hand++) {
		const before = s;
		const r = startHand(s, deriveDeck(seed, 1, hand), 0);
		expect(r.ok).toBe(true);
		if (!r.ok) return;
		s = r.value;
		ref.startHand(before, s);
		let guard = 0;
		while (s.phase !== 'between') {
			expect(++guard).toBeLessThan(300);
			expect(s.board.length, `board on the ${s.phase}`).toBe(BOARD_SIZE[s.phase]);
			const actor = s.players.find((p) => p.userId === s.toAct)!;
			expect(actor, 'someone is to act while betting is open').toBeTruthy();
			const l = ref.legal(s, actor);
			expect(legalActions(s, actor.userId), `${actor.userId}'s options`).toMatchObject(l);

			const other = s.players.find((p) => p.inHand && p.userId !== actor.userId);
			if (other)
				for (const kind of ['check', 'fold'] as const)
					expect(act(s, other.userId, { kind }, 0).ok, `${kind} out of turn`).toBe(false);

			const [pick, size] = moves[i++ % moves.length]!;
			const intent = pickIntent(s, l, pick, size);
			const res = act(s, actor.userId, intent, 0);
			expect(res.ok, `${actor.userId} ${JSON.stringify(intent)} legality`).toBe(
				ref.allowed(s, actor, intent)
			);
			const next = res.ok
				? res
				: act(s, actor.userId, l.canCheck ? { kind: 'check' } : { kind: 'fold' }, 0);
			expect(next.ok).toBe(true);
			if (!next.ok) return;
			const prev = s;
			s = next.value;
			ref.acted(prev, s, actor.userId);
			expect(conservationGap(s), 'chips are conserved').toBe(0);
			if (s.phase === 'between') break;
			expect(
				s.turnNo,
				'every turn gets a new number, so a stale move cannot land on it'
			).toBeGreaterThan(prev.turnNo);
			if (s.phase === prev.phase) {
				expect(s.toAct, 'next to act, clockwise').toBe(ref.expectedNext(s, actor.seat!));
			} else {
				expect(BOARD_SIZE[s.phase]!, 'one street at a time').toBe(
					BOARD_SIZE[prev.phase]! + (prev.phase === 'preflop' ? 3 : 1)
				);
				ref.newStreet(0, minBet(settings));
				expect(s.toAct, `first to act on the ${s.phase}`).toBe(ref.expectedNext(s, s.button!));
			}
		}
		const live = s.players.filter((p) => p.inHand && !p.folded);
		if (live.length > 1) expect(s.board.length, 'a showdown has the full board').toBe(5);
		if (live.filter((p) => !p.allIn).length <= 1 && live.length > 1) seen.runOuts++;
		ref.finished(s);
	}
}

describe('referee', () => {
	it('ranks any seven cards the same way as an independent evaluator', () => {
		fc.assert(
			fc.property(fc.shuffledSubarray(fullDeck(), { minLength: 7, maxLength: 7 }), (cards) => {
				expect(bestHand(cards).score).toEqual(score7(cards));
			}),
			{ numRuns: DEEP ? 20_000 : 2_000 }
		);
	});

	it('every hand follows the rules, with antes', () => {
		fc.assert(
			fc.property(
				fc.integer({ min: 2, max: 8 }),
				fc.string({ unit: fc.constantFrom(...'0123456789abcdef'), minLength: 64, maxLength: 64 }),
				fc.array(fc.tuple(fc.nat(), fc.nat(30)), { minLength: 40, maxLength: 300 }),
				(n, seed, moves) => playGame(n, { ...DEFAULT_SETTINGS, skipPreflop: false }, seed, moves)
			),
			{ numRuns: GAMES }
		);
	});

	it('every hand follows the rules, with blinds', () => {
		fc.assert(
			fc.property(
				fc.integer({ min: 2, max: 8 }),
				fc.string({ unit: fc.constantFrom(...'0123456789abcdef'), minLength: 64, maxLength: 64 }),
				fc.array(fc.tuple(fc.nat(), fc.nat(30)), { minLength: 40, maxLength: 300 }),
				(n, seed, moves) =>
					playGame(
						n,
						{ ...DEFAULT_SETTINGS, skipPreflop: false, blinds: { small: 5, big: 10 } },
						seed,
						moves
					)
			),
			{ numRuns: GAMES }
		);
	});

	it('every hand follows the rules, starting at the flop', () => {
		fc.assert(
			fc.property(
				fc.integer({ min: 2, max: 8 }),
				fc.boolean(),
				fc.string({ unit: fc.constantFrom(...'0123456789abcdef'), minLength: 64, maxLength: 64 }),
				fc.array(fc.tuple(fc.nat(), fc.nat(30)), { minLength: 40, maxLength: 300 }),
				(n, blinds, seed, moves) =>
					playGame(
						n,
						{
							...DEFAULT_SETTINGS,
							skipPreflop: true,
							blinds: blinds ? { small: 5, big: 10 } : null
						},
						seed,
						moves
					)
			),
			{ numRuns: GAMES }
		);
	});

	// rare cases (a split pot with a remainder the dealer pockets) turn up a few
	// times per hundred games, too seldom to count on in the everyday sample
	it.runIf(DEEP)('those games reached the hard cases', () => {
		for (const [what, n] of Object.entries(seen)) expect(n, what).toBeGreaterThan(20);
	});
});
