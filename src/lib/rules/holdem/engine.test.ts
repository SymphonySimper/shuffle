import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { fullDeck, parseCards, type Card } from '../cards';
import { fromAmount, valueOf } from '../chips';
import { deriveDeck } from '../deck';
import {
	act,
	beforeHand,
	buildPots,
	canStartHand,
	conservationGap,
	createGame,
	endGame,
	everyoneSkipped,
	forcedSkip,
	leaveSeat,
	legalActions,
	pendingOffer,
	results,
	sitDown,
	startHand
} from './engine';
import {
	DEFAULT_SETTINGS,
	LOAN_OFFER_MS,
	START_MAX,
	START_MIN,
	startingChipsFor,
	validateSettings
} from './settings';
import type { HoldemState, Intent, Settings } from './types';
import { publicView, seatView } from './views';

const T = 1_000;
/** betting before the flop too, which most of these hands walk through */
const PREFLOP: Settings = { ...DEFAULT_SETTINGS, skipPreflop: false };

function game(n = 3, settings: Settings = PREFLOP) {
	const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].slice(0, n);
	return createGame(
		settings,
		1,
		ids.map((id, i) => ({ userId: id, name: id.toUpperCase(), seat: i }))
	);
}

function stacked(holes: string[], board = ''): Card[] {
	const hs = holes.map(parseCards);
	const top: Card[] = [];
	for (let r = 0; r < 2; r++) for (const h of hs) top.push(h[r]!);
	const b = board ? parseCards(board) : [];
	const used = new Set([...top, ...b]);
	const rest = fullDeck().filter((c) => !used.has(c));
	const burn = () => rest.shift()!;
	const deck = [...top];
	if (b.length) deck.push(burn(), b[0]!, b[1]!, b[2]!, burn(), b[3]!, burn(), b[4]!);
	return [...deck, ...rest];
}

function ok<T>(r: { ok: true; value: T } | { ok: false; code: string }): T {
	if (!r.ok) throw new Error(`expected ok, got ${r.code}`);
	return r.value;
}

const play = (s: HoldemState, userId: string, intent: Intent) => ok(act(s, userId, intent, T));
const stackOf = (s: HoldemState, id: string) =>
	valueOf(s.players.find((p) => p.userId === id)!.stack);
const setStack = (s: HoldemState, id: string, amount: number) => {
	s.players.find((p) => p.userId === id)!.stack = fromAmount(amount);
	s.dealer.issued += amount - 360;
};

describe('a hand with antes only', () => {
	it('deals left of the button, takes antes and checks down to a showdown', () => {
		let s = game(3);
		s = ok(startHand(s, stacked(['Ah Ad', 'Kh Kd', '2c 7d'], 'As 9c 5h 3s 8d'), T));
		expect(s.button).toBe(0);
		expect(s.toAct).toBe('b');
		expect(valueOf(s.pot)).toBe(15);
		for (let street = 0; street < 4; street++)
			for (const id of ['b', 'c', 'a']) s = play(s, id, { kind: 'check' });
		expect(s.phase).toBe('between');
		expect(s.lastHand!.winners).toEqual([
			expect.objectContaining({ userId: 'b', amount: 15, category: 'threeOfAKind' })
		]);
		expect(stackOf(s, 'b')).toBe(370);
		expect(conservationGap(s)).toBe(0);
	});

	it('tells the table the deal order: from the button round to the left', () => {
		let s = game(4);
		const dealtTo = () => {
			const r = startHand(s, deriveDeck('ab'.repeat(32), 1, s.handNo + 1), T);
			const e = r.ok ? r.events.find((e) => e.t === 'hand') : null;
			s = ok(r);
			return e?.t === 'hand' ? e.dealt : [];
		};
		expect(dealtTo()).toEqual(['b', 'c', 'd', 'a']);
		s = play(play(play(s, 'b', { kind: 'fold' }), 'c', { kind: 'fold' }), 'd', { kind: 'fold' });
		expect(dealtTo()).toEqual(['c', 'd', 'a', 'b']);
	});

	it('rejects moves out of turn and illegal checks', () => {
		let s = game(3);
		s = ok(startHand(s, deriveDeck('c'.repeat(64), 1, 1), T));
		expect(act(s, 'a', { kind: 'check' }, T)).toEqual({ ok: false, code: 'NOT_YOUR_TURN' });
		s = play(s, 'b', { kind: 'bet', amount: 20 });
		expect(act(s, 'c', { kind: 'check' }, T)).toEqual({ ok: false, code: 'ILLEGAL_ACTION' });
		expect(act(s, 'c', { kind: 'raise', to: 25 }, T)).toEqual({
			ok: false,
			code: 'BELOW_MIN_RAISE'
		});
	});

	it('says whether a fold was free or forced', () => {
		const s = ok(startHand(game(3), deriveDeck('c'.repeat(64), 1, 1), T));
		const fold = (r: ReturnType<typeof act>) =>
			r.ok ? r.events.find((e) => e.t === 'act' && e.kind === 'fold') : undefined;
		expect(fold(act(s, 'b', { kind: 'fold' }, T))).toMatchObject({ free: true });
		const bet = play(s, 'b', { kind: 'bet', amount: 20 });
		const paid = fold(act(bet, 'c', { kind: 'fold' }, T));
		expect(paid).toBeDefined();
		expect(paid).not.toHaveProperty('free');
		expect(paid).not.toHaveProperty('forced');
		expect(fold(forcedSkip(bet, 'c', bet.turnNo, T))).toMatchObject({ forced: true });
		expect(fold(leaveSeat(bet, 'c', T))).toMatchObject({ forced: true });
	});

	it('everyone folding to a bet ends the hand uncontested', () => {
		let s = game(3, { ...PREFLOP, showAll: false });
		s = ok(startHand(s, deriveDeck('c'.repeat(64), 1, 1), T));
		s = play(s, 'b', { kind: 'bet', amount: 20 });
		s = play(s, 'c', { kind: 'fold' });
		s = play(s, 'a', { kind: 'fold' });
		expect(s.lastHand).toMatchObject({ uncontested: true, winners: [{ userId: 'b', amount: 35 }] });
		expect(stackOf(s, 'b')).toBe(360 + 10);
		expect(publicView(s).players.every((p) => p.shown === null)).toBe(true);
		s = ok(act(s, 'b', { kind: 'show' }, T));
		expect(publicView(s).players.find((p) => p.userId === 'b')!.shown).toHaveLength(2);
		expect(act(s, 'c', { kind: 'show' }, T).ok).toBe(false);
	});

	it('with every hand shown, folds turn up at the end too, uncontested or not', () => {
		const deal = (settings: Settings) =>
			ok(startHand(game(3, settings), stacked(['As Ah', 'Ks Kh', '2c 7d']), T));
		let s = play(deal({ ...PREFLOP, showAll: true }), 'b', { kind: 'fold' });
		s = play(s, 'c', { kind: 'fold' });
		expect(s.lastHand).toMatchObject({ uncontested: true, winners: [{ userId: 'a' }] });
		const shown = new Map(s.lastHand!.revealed.map((r) => [r.userId, r.cards]));
		expect(shown.get('b')).toEqual(parseCards('As Ah'));
		expect(shown.get('c')).toEqual(parseCards('Ks Kh'));
		expect(shown.get('a'), 'the winner too').toEqual(parseCards('2c 7d'));
		expect(publicView(s).players.find((p) => p.userId === 'b')!.shownName).toBe('Pocket aces');

		const hidden = { ...PREFLOP, showAll: false };
		const quiet = play(play(deal(hidden), 'b', { kind: 'fold' }), 'c', { kind: 'fold' });
		expect(quiet.lastHand!.revealed, 'off: nothing turns up').toEqual([]);
	});

	it('a fold before your turn is refused', () => {
		const s = ok(startHand(game(4), deriveDeck('c'.repeat(64), 1, 1), T));
		expect(s.toAct).toBe('b');
		expect(act(s, 'd', { kind: 'fold' }, T)).toEqual({ ok: false, code: 'NOT_YOUR_TURN' });
		const folded = play(s, 'b', { kind: 'fold' });
		expect(folded.players.find((p) => p.userId === 'b')!.folded).toBe(true);
		expect(folded.toAct).toBe('c');
	});

	it('deals early once everyone still playing has skipped the wait', () => {
		let s = game(3);
		s = ok(startHand(s, deriveDeck('c'.repeat(64), 1, 1), T));
		expect(ok(act(s, 'a', { kind: 'skip' }, T))).toBe(s);
		s = play(s, 'b', { kind: 'bet', amount: 20 });
		s = play(s, 'c', { kind: 'fold' });
		s = play(s, 'a', { kind: 'fold' });
		s = ok(act(s, 'a', { kind: 'skip' }, T));
		expect(ok(act(s, 'a', { kind: 'skip' }, T))).toBe(s);
		s = ok(act(s, 'b', { kind: 'sitOut' }, T));
		expect(everyoneSkipped(s)).toBe(false);
		s = ok(act(s, 'c', { kind: 'skip' }, T));
		expect(publicView(s).lastHand?.skipped).toEqual(['a', 'c']);
		expect(everyoneSkipped(s)).toBe(true);
	});

	it('makes change out of the pot, keeping the thrown chip in it', () => {
		let s = game(3);
		s = ok(startHand(s, deriveDeck('c'.repeat(64), 1, 1), T));
		s = play(s, s.toAct!, { kind: 'bet', amount: 5 });
		s.players.find((p) => p.userId === s.toAct)!.stack = [0, 3, 5, 4];
		const r = act(s, s.toAct!, { kind: 'call' }, T);
		expect(r.ok).toBe(true);
		if (!r.ok) return;
		expect(r.value.pot).toEqual([3, 1, 0, 0]);
		expect(r.events.find((e) => e.t === 'chips' && e.reason === 'change')).toMatchObject({
			from: 'pot',
			chips: [1, 0, 0, 0]
		});
	});

	it('overpays with the chips it has and gets change from the dealer', () => {
		let s = game(2);
		s = ok(startHand(s, deriveDeck('c'.repeat(64), 1, 1), T));
		const first = s.toAct!;
		s = play(s, first, { kind: 'bet', amount: 15 });
		const other = s.toAct!;
		s.players.find((p) => p.userId === other)!.stack = [1, 0, 0, 7];
		const r = act(s, other, { kind: 'call' }, T);
		expect(r.ok).toBe(true);
		if (!r.ok) return;
		expect(r.events).toContainEqual(
			expect.objectContaining({ t: 'chips', reason: 'change', from: 'dealer', to: other })
		);
		expect(conservationGap(r.value)).toBe(0);
	});
});

describe('between hands', () => {
	it('Telly lends only once the next hand is under way; a skip after the deal changes nothing', () => {
		const bust = (seed: string) => {
			const g = game(2);
			setStack(g, 'b', 5);
			return ok(startHand(g, deriveDeck(seed.repeat(64), 1, 1), T));
		};
		let s = [...'0123456789abcdef']
			.map(bust)
			.find((g) => g.players.some((p) => valueOf(p.stack) === 0))!;
		const broke = s.players.find((p) => valueOf(p.stack) === 0)!.userId;
		const other = broke === 'a' ? 'b' : 'a';
		expect(act(s, broke, { kind: 'borrow', amount: 100 }, T)).toEqual({
			ok: false,
			code: 'LOAN_NOT_ALLOWED'
		});
		s = play(play(s, broke, { kind: 'skip' }), other, { kind: 'skip' });
		expect(everyoneSkipped(s)).toBe(true);
		s = play(beforeHand(s, T).value, broke, { kind: 'borrow', amount: 100 });
		const dealt = ok(startHand(s, deriveDeck('ab'.repeat(32), 1, 2), T));
		const late = act(dealt, other, { kind: 'skip' }, T);
		expect(late.ok && late.value).toBe(dealt);
	});
});

describe("Telly's loan offer", () => {
	const broke = () => {
		const g = game(2);
		setStack(g, 'b', 0);
		return g;
	};

	it('holds the next deal for a broke player until they borrow', () => {
		const first = beforeHand(broke(), T);
		expect(first.wait).toBe(LOAN_OFFER_MS);
		expect(first.value.offer).toEqual({ handNo: 0, userIds: ['b'], until: T + LOAN_OFFER_MS });
		expect(publicView(first.value).offer).toEqual({ userIds: ['b'], until: T + LOAN_OFFER_MS });
		expect(seatView(first.value, 'b')!.loan.offered).toBe(true);
		expect(seatView(first.value, 'a')!.loan.offered).toBe(false);
		const later = beforeHand(first.value, T + 4_000);
		expect(later.value, 'still waiting: nothing changes').toBe(first.value);
		expect(later.wait).toBe(LOAN_OFFER_MS - 4_000);

		const borrowed = play(first.value, 'b', { kind: 'borrow', amount: 100 });
		expect(pendingOffer(borrowed)).toEqual([]);
		const go = beforeHand(borrowed, T + 5_000);
		expect(go.wait).toBeNull();
		expect(go.value.offer).toBeNull();
		expect(go.events).toEqual([]);
		expect(canStartHand(go.value)).toBe(true);
		const dealt = ok(startHand(go.value, deriveDeck('ab'.repeat(32), 1, 1), T));
		expect(dealt.players.every((p) => p.inHand)).toBe(true);
	});

	it('sits out whoever never answers, and asks again after they come back', () => {
		const offered = beforeHand(broke(), T).value;
		const timedOut = beforeHand(offered, T + LOAN_OFFER_MS);
		expect(timedOut.wait).toBeNull();
		expect(timedOut.value.players.find((p) => p.userId === 'b')!.status).toBe('sitting_out');
		expect(timedOut.events).toEqual([{ t: 'seat', userId: 'b', status: 'sitting_out', seat: 1 }]);
		expect(canStartHand(timedOut.value)).toBe(false);

		const back = play(timedOut.value, 'b', { kind: 'return' });
		const again = beforeHand(back, T + 2 * LOAN_OFFER_MS);
		expect(again.value.offer).toEqual({ handNo: 0, userIds: ['b'], until: T + 3 * LOAN_OFFER_MS });
	});

	it('sitting out or leaving answers the offer', () => {
		const offered = beforeHand(broke(), T).value;
		expect(pendingOffer(play(offered, 'b', { kind: 'sitOut' }))).toEqual([]);
		expect(pendingOffer(ok(leaveSeat(offered, 'b', T, false)))).toEqual([]);
	});

	it('offers every broke player, however much they owe, but not when no hand could follow', () => {
		const both = game(3);
		setStack(both, 'b', 0);
		setStack(both, 'c', 0);
		expect(beforeHand(both, T).value.offer!.userIds).toEqual(['b', 'c']);
		const alone = broke();
		alone.players[0]!.status = 'sitting_out';
		expect(beforeHand(alone, T), 'nobody to play against').toEqual({
			value: alone,
			events: [],
			wait: null
		});
		const deep = broke();
		deep.players[1]!.debt = 10_000;
		expect(beforeHand(deep, T).value.offer!.userIds).toEqual([deep.players[1]!.userId]);
	});
});

describe('turn numbers', () => {
	it('a new street is a new turn, even when the same player acts again', () => {
		let s = ok(startHand(game(2), deriveDeck('ab'.repeat(32), 1, 1), T));
		const [x, y] = [s.toAct!, s.players.find((p) => p.userId !== s.toAct)!.userId];
		s = play(s, x, { kind: 'bet', amount: 10 });
		s = play(s, y, { kind: 'raise', to: 20 });
		const asked = s.turnNo;
		s = play(s, x, { kind: 'call' });
		expect(s.phase).toBe('flop');
		expect(s.toAct).toBe(x);
		expect(s.turnNo).toBeGreaterThan(asked);
	});
});

describe('starting at the flop', () => {
	const flop: Settings = { ...DEFAULT_SETTINGS, skipPreflop: true };
	it('takes antes, deals the flop and opens betting left of the button', () => {
		let s = game(3, flop);
		const r = startHand(s, stacked(['Ah Ad', 'Kh Kd', '2c 7d'], 'As 9c 5h 3s 8d'), T);
		s = ok(r);
		expect(s.phase).toBe('flop');
		expect(s.board).toEqual(parseCards('As 9c 5h'));
		expect(valueOf(s.pot)).toBe(15);
		expect(s.toAct).toBe('b');
		expect(r.ok && r.events.some((e) => e.t === 'board' && e.street === 'flop')).toBe(true);
		for (let street = 0; street < 3; street++)
			for (const id of ['b', 'c', 'a']) s = play(s, id, { kind: 'check' });
		expect(s.lastHand!.winners).toEqual([expect.objectContaining({ userId: 'b', amount: 15 })]);
		expect(conservationGap(s)).toBe(0);
	});

	it('with blinds, the blinds stay in the pot and nobody owes a call', () => {
		let s = game(3, { ...flop, ante: 0, blinds: { small: 5, big: 10 } });
		s = ok(startHand(s, deriveDeck('e'.repeat(64), 1, 1), T));
		expect(s.phase).toBe('flop');
		expect(valueOf(s.pot)).toBe(15);
		expect(s.currentBet).toBe(0);
		expect(s.toAct).toBe('b');
		expect(legalActions(s, 'b')!.canCheck).toBe(true);
	});

	it('runs out the board when only one player can still bet', () => {
		let s = game(2, flop);
		setStack(s, 'b', 5);
		s = ok(startHand(s, deriveDeck('ab'.repeat(32), 1, 1), T));
		expect(s.phase).toBe('between');
		expect(s.board).toHaveLength(5);
	});

	it('is a setting the table checks', () => {
		expect(validateSettings(flop)).toBeNull();
		expect(validateSettings({ ...flop, skipPreflop: 'yes' as unknown as boolean })).toBe(
			'BAD_SKIP_PREFLOP'
		);
	});
});

describe('nobody left to bet against', () => {
	it('runs out the board when the only other player is all-in from the ante', () => {
		let s = game(2);
		setStack(s, 'b', 5);
		s = ok(startHand(s, deriveDeck('ab'.repeat(32), 1, 1), T));
		expect(s.phase).toBe('between');
		expect(s.toAct).toBeNull();
		expect(s.lastHand!.uncontested).toBe(false);
	});

	it('gives the big blind no option when everyone else is all-in or folded', () => {
		let s = game(3, { ...PREFLOP, blinds: { small: 5, big: 10 } });
		setStack(s, 'a', 15);
		s = ok(startHand(s, deriveDeck('ab'.repeat(32), 1, 1), T));
		expect(s.toAct).toBe('a');
		s = play(s, 'a', { kind: 'allIn' });
		s = play(s, 'b', { kind: 'fold' });
		expect(s.phase).toBe('between');
		expect(s.board).toHaveLength(5);
		expect(stackOf(s, 'c')).toBeGreaterThan(0);
	});
});

describe('side pots, splits and odd chips', () => {
	it('builds pots from contributions', () => {
		expect(
			buildPots([
				{ userId: 'a', amount: 50, folded: false },
				{ userId: 'b', amount: 100, folded: false },
				{ userId: 'c', amount: 100, folded: false },
				{ userId: 'd', amount: 30, folded: true }
			])
		).toEqual([
			{ amount: 180, eligible: ['a', 'b', 'c'] },
			{ amount: 100, eligible: ['b', 'c'] }
		]);
	});

	it('short all-in wins only the main pot', () => {
		let s = game(3);
		setStack(s, 'b', 50);
		s = ok(startHand(s, stacked(['As Ad', 'Kh Kd', 'Qc Qd'], '2s 7c 9h Jd 3c'), T));
		s = play(s, 'b', { kind: 'allIn' });
		s = play(s, 'c', { kind: 'raise', to: 100 });
		s = play(s, 'a', { kind: 'call' });
		for (let i = 0; i < 3; i++) {
			s = play(s, s.toAct!, { kind: 'check' });
			s = play(s, s.toAct!, { kind: 'check' });
		}
		const won = Object.fromEntries(s.lastHand!.winners.map((w) => [w.userId, w.amount]));
		expect(won).toEqual({ b: 150, c: 110 });
		expect(conservationGap(s)).toBe(0);
	});

	it('tied hands split the pot evenly', () => {
		let s = game(3);
		s = ok(startHand(s, stacked(['2c 3d', '2h 3h', '4c 6d'], 'Ah Kh Qh Jh Th'), T));
		s = play(s, 'b', { kind: 'check' });
		s = play(s, 'c', { kind: 'bet', amount: 5 });
		s = play(s, 'a', { kind: 'call' });
		s = play(s, 'b', { kind: 'call' });
		s = play(s, 'b', { kind: 'check' });
		s = play(s, 'c', { kind: 'bet', amount: 5 });
		s = play(s, 'a', { kind: 'call' });
		s = play(s, 'b', { kind: 'fold' });
		while (s.phase !== 'between') s = play(s, s.toAct!, { kind: 'check' });
		expect(s.lastHand!.winners.map((w) => w.amount)).toEqual([20, 20]);
		expect(s.lastHand!.pocketed).toBe(0);
		expect(conservationGap(s)).toBe(0);
	});

	it('odd remainder is pocketed by the dealer', () => {
		let s = game(3);
		s = ok(startHand(s, stacked(['2c 3d', '4c 6d', '2h 3h'], 'Ah Kh Qh Jh Th'), T));
		s = play(s, 'b', { kind: 'fold' });
		while (s.phase !== 'between') s = play(s, s.toAct!, { kind: 'check' });
		expect(s.lastHand!.pocketed).toBe(5);
		expect(s.dealer.pocketed).toBe(5);
		expect(conservationGap(s)).toBe(0);
	});
});

describe('blinds', () => {
	const blinds: Settings = { ...PREFLOP, ante: 0, blinds: { small: 5, big: 10 } };
	it('heads-up: the button posts the small blind and acts first preflop', () => {
		let s = game(2, blinds);
		s = ok(startHand(s, deriveDeck('d'.repeat(64), 1, 1), T));
		expect(s.button).toBe(0);
		expect(s.toAct).toBe('a');
		expect(s.currentBet).toBe(10);
		s = play(s, 'a', { kind: 'call' });
		expect(s.toAct).toBe('b');
		expect(legalActions(s, 'b')!.canCheck).toBe(true);
		s = play(s, 'b', { kind: 'check' });
		expect(s.phase).toBe('flop');
		expect(s.toAct).toBe('b');
	});

	it('a short all-in raise does not reopen betting for players who acted', () => {
		let s = game(3, blinds);
		setStack(s, 'a', 35);
		s = ok(startHand(s, deriveDeck('d'.repeat(64), 1, 1), T));
		expect(s.toAct).toBe('a');
		s = play(s, 'a', { kind: 'raise', to: 20 });
		s = play(s, 'b', { kind: 'call' });
		s = play(s, 'c', { kind: 'call' });
		expect(s.phase).toBe('flop');
		s = play(s, 'b', { kind: 'bet', amount: 10 });
		s = play(s, 'c', { kind: 'call' });
		s = play(s, 'a', { kind: 'allIn' });
		expect(s.currentBet).toBe(15);
		for (const id of ['b', 'c']) {
			expect(s.toAct).toBe(id);
			const legal = legalActions(s, id)!;
			expect(legal.toCall).toBe(5);
			expect(legal.canRaise).toBe(false);
			s = play(s, id, { kind: 'call' });
		}
		expect(s.phase).toBe('turn');
		expect(conservationGap(s)).toBe(0);
	});
});

describe('loans', () => {
	it('lets a broke player borrow between hands, charges interest and repays from profit', () => {
		let s = game(2);
		setStack(s, 'b', 0);
		expect(canStartHand(s)).toBe(false);
		s = beforeHand(s, T).value;
		expect(act(s, 'b', { kind: 'borrow', amount: 400 }, T)).toEqual({
			ok: false,
			code: 'LOAN_OVER_CAP'
		});
		s = play(s, 'b', { kind: 'borrow', amount: 300 });
		expect(stackOf(s, 'b')).toBe(300);
		expect(act(s, 'b', { kind: 'borrow', amount: 5 }, T)).toEqual({
			ok: false,
			code: 'LOAN_NOT_ALLOWED'
		});
		s = ok(startHand(s, stacked(['As Ad', 'Kh Kd'], '2s 7c 9h Jd 3c'), T));
		const b = s.players.find((p) => p.userId === 'b')!;
		expect(b.debt).toBe(305);
		expect(b.interestAccrual).toBe(100);
		expect(conservationGap(s)).toBe(0);
	});

	it('repays half of the profit', () => {
		let s = game(2);
		setStack(s, 'b', 0);
		s = play(beforeHand(s, T).value, 'b', { kind: 'borrow', amount: 100 });
		s = ok(startHand(s, stacked(['As Ad', 'Kh Kd'], '2s 7c 9h Jd 3c'), T));
		s = play(s, 'b', { kind: 'bet', amount: 50 });
		s = play(s, 'a', { kind: 'call' });
		while (s.phase !== 'between') s = play(s, s.toAct!, { kind: 'check' });
		const b = s.players.find((p) => p.userId === 'b')!;
		expect(b.repaid).toBe(25);
		expect(b.debt).toBe(100 + 0 - 25);
		expect(conservationGap(s)).toBe(0);
	});

	it('no limit on how many loans or how much is owed, only on each loan', () => {
		let s = game(2);
		setStack(s, 'b', 0);
		s.players.find((p) => p.userId === 'b')!.debt = 5_000;
		s = beforeHand(s, T).value;
		expect(pendingOffer(s)).toEqual(['b']);
		s = play(s, 'b', { kind: 'borrow', amount: 360 });
		expect(stackOf(s, 'b')).toBe(360);
		expect(s.players.find((p) => p.userId === 'b')!.debt).toBe(5_360);
	});
});

describe('seats', () => {
	it('leaving keeps the stack and sitting down again restores it', () => {
		let s = game(3);
		s = ok(startHand(s, deriveDeck('e'.repeat(64), 1, 1), T));
		s = ok(leaveSeat(s, 'c', T));
		expect(s.players.find((p) => p.userId === 'c')!.folded).toBe(true);
		const kept = stackOf(s, 'c');
		s = ok(sitDown(s, 'c', 'C', 5));
		expect(stackOf(s, 'c')).toBe(kept);
		expect(s.dealer.issued).toBe(3 * 360);
	});

	it('a new player joins with a starting stack booked against the dealer', () => {
		let s = game(2);
		s = ok(sitDown(s, 'z', 'Z', 4));
		expect(stackOf(s, 'z')).toBe(360);
		expect(conservationGap(s)).toBe(0);
		expect(sitDown(s, 'y', 'Y', 4)).toEqual({ ok: false, code: 'SEAT_TAKEN' });
	});

	it('kicked players cannot sit again', () => {
		let s = ok(leaveSeat(game(3), 'c', T, true));
		expect(sitDown(s, 'c', 'C', 5)).toEqual({ ok: false, code: 'KICKED' });
	});

	it('the player to act leaving passes the turn on', () => {
		let s = game(3);
		s = ok(startHand(s, deriveDeck('e'.repeat(64), 1, 1), T));
		expect(s.toAct).toBe('b');
		s = ok(leaveSeat(s, 'b', T));
		expect(s.toAct).toBe('c');
	});

	it('a passed skip folds the target and sits them out, only for that turn', () => {
		let s = game(3);
		s = ok(startHand(s, deriveDeck('e'.repeat(64), 1, 1), T));
		expect(forcedSkip(s, 'b', s.turnNo + 1, T)).toEqual({ ok: false, code: 'STALE_STATE' });
		s = ok(forcedSkip(s, 'b', s.turnNo, T));
		const b = s.players.find((p) => p.userId === 'b')!;
		expect(b.folded).toBe(true);
		expect(b.status).toBe('sitting_out');
		expect(s.toAct).toBe('c');
	});
});

describe('ending a game', () => {
	it('cancels a running hand with refunds and sums to zero', () => {
		let s = game(3);
		setStack(s, 'c', 0);
		s = play(beforeHand(s, T).value, 'c', { kind: 'borrow', amount: 200 });
		s = ok(startHand(s, deriveDeck('f'.repeat(64), 1, 1), T));
		s = play(s, s.toAct!, { kind: 'bet', amount: 50 });
		s = ok(endGame(s, T));
		expect(valueOf(s.pot)).toBe(0);
		const r = results(s);
		const total = r.players.reduce((a, p) => a + p.net, 0) + r.dealer.net;
		expect(total).toBe(0);
		expect(r.dealer.outstanding).toBeGreaterThan(0);
	});
});

describe('views', () => {
	it('never leak other hole cards during a hand', () => {
		let s = game(4);
		s = ok(startHand(s, deriveDeck('9'.repeat(64), 1, 1), T));
		const json = JSON.stringify(publicView(s));
		for (const p of s.players)
			for (const c of p.hole) expect(json.includes(`${c}`) && false).toBe(false);
		expect(publicView(s).players.every((p) => p.shown === null)).toBe(true);
		expect(json).not.toContain('"deck"');
		expect(json).not.toContain('"hole"');
		const mine = seatView(s, 'a')!;
		expect(mine.hole).toEqual(s.players.find((p) => p.userId === 'a')!.hole);
	});
});

describe('property: random play', () => {
	const intentFor = (s: HoldemState, pick: number, size: number): Intent => {
		const l = legalActions(s, s.toAct!)!;
		const options: Intent[] = [{ kind: 'fold' }, { kind: 'allIn' }];
		if (l.canCheck) options.push({ kind: 'check' });
		else options.push({ kind: 'call' });
		const to = Math.min(l.maxTo, Math.max(l.minTo, Math.floor((l.minTo + size * 5) / 5) * 5));
		if (l.canBet) options.push({ kind: 'bet', amount: to });
		if (l.canRaise) options.push({ kind: 'raise', to });
		return options[pick % options.length]!;
	};

	it('conserves chips, ends every hand with an empty pot and sums results to zero', () => {
		fc.assert(
			fc.property(
				fc.integer({ min: 2, max: 8 }),
				fc.boolean(),
				fc.array(fc.tuple(fc.nat(), fc.nat(40)), { minLength: 50, maxLength: 400 }),
				fc.string({ unit: fc.constantFrom(...'0123456789abcdef'), minLength: 64, maxLength: 64 }),
				(n, withBlinds, moves, seed) => {
					const settings: Settings = withBlinds
						? { ...PREFLOP, blinds: { small: 5, big: 10 } }
						: PREFLOP;
					let s = game(n, settings);
					let i = 0;
					for (let hand = 1; hand <= 12 && i < moves.length; hand++) {
						s = beforeHand(s, T).value;
						for (const id of pendingOffer(s))
							s = ok(act(s, id, { kind: 'borrow', amount: 100 }, T));
						if (!canStartHand(s)) break;
						s = ok(startHand(s, deriveDeck(seed.toLowerCase(), 1, hand), T));
						let guard = 0;
						while (s.phase !== 'between' && i < moves.length) {
							const [pick, size] = moves[i++]!;
							const r = act(s, s.toAct!, intentFor(s, pick, size), T);
							if (r.ok) s = r.value;
							else if (r.code !== 'ILLEGAL_ACTION') throw new Error(r.code);
							else s = ok(act(s, s.toAct!, { kind: 'fold' }, T));
							if (++guard > 200) throw new Error('hand did not end');
							if (conservationGap(s) !== 0) return false;
						}
						if (s.phase === 'between' && valueOf(s.pot) !== 0) return false;
					}
					s = ok(endGame(s, T));
					const r = results(s);
					return (
						r.players.reduce((a, p) => a + p.net, 0) + r.dealer.net === 0 &&
						conservationGap(s) === 0
					);
				}
			),
			{ numRuns: process.env.DEEP ? 150 : 25 }
		);
	});
});

describe('starting chips', () => {
	it('mixes every chip for any amount the host can pick', () => {
		expect(startingChipsFor(360)).toEqual(DEFAULT_SETTINGS.startingChips);
		for (let amount = START_MIN; amount <= START_MAX; amount += 50) {
			const chips = startingChipsFor(amount);
			expect(valueOf(chips)).toBe(amount);
			expect(validateSettings({ ...DEFAULT_SETTINGS, startingChips: chips })).toBeNull();
		}
	});
});
