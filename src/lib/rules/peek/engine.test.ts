import { describe, expect, it } from 'vitest';
import { conservationGap, LOAN_OFFER_MS, results } from '../bank';
import { fullDeck, parseCard, parseCards } from '../cards';
import { valueOf } from '../chips';
import { shuffleWith } from '../deck';
import {
	act,
	beforeRound,
	canStartRound,
	cardsInPlay,
	createGame,
	endGame,
	everyoneSkipped,
	forcedSkip,
	leaveSeat,
	legalActions,
	pendingOffer,
	sitDown,
	startRound
} from './engine';
import { PEEK_DEFAULTS, pointsOf, powerOf, validatePeekSettings } from './settings';
import type { PeekIntent, PeekSettings, PeekState } from './types';
import { peekSeatView, peekView } from './views';

const T = 1_000;
const KEY = '0'.repeat(64);
const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

function game(n = 3, settings: Partial<PeekSettings> = {}) {
	return createGame(
		{ ...PEEK_DEFAULTS, ...settings },
		1,
		ids.slice(0, n).map((id, i) => ({ userId: id, name: id.toUpperCase(), seat: i })),
		KEY
	);
}

function must(r: { ok: true; value: PeekState } | { ok: false; code: string }): PeekState {
	if (!r.ok) throw new Error(r.code);
	return r.value;
}
const play = (s: PeekState, userId: string, intent: PeekIntent) => must(act(s, userId, intent, T));

/** A round in play with the cards a test wants; the rest is the deck, `deck` on top. */
function table(
	hands: Record<string, string>,
	top: string,
	opts: { deck?: string; toAct?: string } = {}
): PeekState {
	const s = must(startRound(game(Object.keys(hands).length), fullDeck(), T));
	const deck = opts.deck ? parseCards(opts.deck) : [];
	const used = new Set([parseCard(top), ...deck]);
	for (const p of s.players) {
		p.cards = parseCards(hands[p.userId]!);
		p.cards.forEach((c) => used.add(c));
	}
	s.discard = [parseCard(top)];
	s.deck = [...deck, ...fullDeck().filter((c) => !used.has(c))];
	s.toAct = opts.toAct ?? 'a';
	return s;
}

describe('the cards', () => {
	it('count ace 1, numbers as shown, faces 10 and a red king 0', () => {
		expect(parseCards('Ah 2c Td Js Qh Kc Kd Kh').map(pointsOf)).toEqual([
			1, 2, 10, 10, 10, 10, 0, 0
		]);
	});
	it('7-8 look at yours, 9-10 at theirs, J-Q swap, a black king looks then swaps', () => {
		expect(parseCards('6h 7h 8c 9d Ts Jc Qd Ks Kh').map(powerOf)).toEqual([
			null,
			'lookMine',
			'lookMine',
			'lookTheirs',
			'lookTheirs',
			'swap',
			'swap',
			'lookSwap',
			null
		]);
	});
	it('settings are checked', () => {
		expect(validatePeekSettings(PEEK_DEFAULTS)).toBe(null);
		expect(validatePeekSettings({ ...PEEK_DEFAULTS, ante: 7 })).toBe('BAD_ANTE');
		expect(validatePeekSettings({ ...PEEK_DEFAULTS, ante: 0 })).toBe('BAD_ANTE');
		expect(validatePeekSettings({ ...PEEK_DEFAULTS, startingChips: [1, 0, 0, 0] })).toBe(
			'BAD_STARTING_CHIPS'
		);
	});
});

describe('a round', () => {
	it('takes everyone’s ante, deals four each, turns one up and shows you your outside two', () => {
		const s = must(startRound(game(3), shuffleWith(KEY, 'x', fullDeck()), T));
		expect(s.phase).toBe('playing');
		expect(valueOf(s.pot)).toBe(30);
		for (const p of s.players) {
			expect(p.cards).toHaveLength(4);
			expect(p.known).toEqual([true, false, false, true]);
			expect(p.glimpses.map((g) => [g.slot, g.card])).toEqual([
				[0, p.cards[0]],
				[3, p.cards[3]]
			]);
		}
		expect(s.discard).toHaveLength(1);
		expect(cardsInPlay(s)).toBe(52);
		expect(s.toAct).toBe('a');
		expect(conservationGap(s)).toBe(0);
	});

	it('shows nobody else’s cards: the views hold only what you were shown', () => {
		const s = must(startRound(game(3), shuffleWith(KEY, 'x', fullDeck()), T));
		const pub = peekView(s);
		expect(pub.players.every((p) => !('cards' in p) && !('known' in p))).toBe(true);
		expect([pub.top, ...pub.under]).toEqual(s.discard);
		const mine = peekSeatView(s, 'b')!;
		expect(mine.glimpses.every((g) => g.owner === 'b')).toBe(true);
		expect(mine.legal).toBe(null);
		expect(peekSeatView(s, 'a')!.legal!.draw).toBe(true);
	});

	it('draw, then swap it in: the old card goes face up on the pile and you know the new one', () => {
		let s = table({ a: '9c 9d 9h 9s', b: '2c 2d 2h 2s' }, '5c', { deck: '3h' });
		s = play(s, 'a', { kind: 'draw' });
		expect(s.stage).toBe('drawn');
		expect(peekSeatView(s, 'a')!.legal!.held).toBe(parseCard('3h'));
		expect(peekView(s).taken).toBe(null);
		s = play(s, 'a', { kind: 'place', slot: 1 });
		expect(s.players[0]!.cards[1]).toBe(parseCard('3h'));
		expect(s.players[0]!.known[1]).toBe(true);
		expect(s.discard.at(-1)).toBe(parseCard('9d'));
		expect(s.toAct).toBe('b');
		expect(s.stage).toBe('draw');
	});

	it('take the pile’s top card: everyone sees it, and it has to go in', () => {
		let s = table({ a: '9c 9d 9h 9s', b: '2c 2d 2h 2s' }, 'Ah');
		s = play(s, 'a', { kind: 'take' });
		expect(peekView(s).taken).toBe(parseCard('Ah'));
		expect(act(s, 'a', { kind: 'toss' }, T)).toEqual({ ok: false, code: 'ILLEGAL_ACTION' });
		s = play(s, 'a', { kind: 'place', slot: 0 });
		expect(s.players[0]!.cards[0]).toBe(parseCard('Ah'));
	});

	it('a 7 thrown away: look at one of yours, then the turn moves on', () => {
		let s = table({ a: '9c 9d 9h 9s', b: '2c 2d 2h 2s' }, '5c', { deck: '7h' });
		s = play(s, 'a', { kind: 'draw' });
		s = play(s, 'a', { kind: 'toss' });
		expect(s.stage).toBe('power');
		expect(legalActions(s, 'a')!.power).toBe('lookMine');
		expect(act(s, 'a', { kind: 'look', target: 'b', slot: 0 }, T).ok).toBe(false);
		s = play(s, 'a', { kind: 'look', target: 'a', slot: 2 });
		expect(s.players[0]!.known[2]).toBe(true);
		expect(peekSeatView(s, 'a')!.glimpses).toEqual([
			{ owner: 'a', slot: 2, card: parseCard('9h') }
		]);
		expect(s.toAct).toBe('b');
	});

	it('what you were shown stays till your next turn starts', () => {
		let s = table({ a: '9c 9d 9h 9s', b: '2c 2d 2h 2s' }, '5c', { deck: '9c 4d 4h' });
		s.deck = [parseCard('Td'), ...s.deck.filter((c) => c !== parseCard('Td'))];
		s = play(s, 'a', { kind: 'draw' });
		s = play(s, 'a', { kind: 'toss' });
		s = play(s, 'a', { kind: 'look', target: 'b', slot: 3 });
		expect(peekSeatView(s, 'a')!.glimpses).toEqual([
			{ owner: 'b', slot: 3, card: parseCard('2s') }
		]);
		s = play(s, 'b', { kind: 'draw' });
		s = play(s, 'b', { kind: 'place', slot: 0 });
		expect(peekSeatView(s, 'a')!.glimpses).toHaveLength(1);
		s = play(s, 'a', { kind: 'draw' });
		expect(peekSeatView(s, 'a')!.glimpses).toEqual([]);
	});

	it('a jack swaps blind; a black king looks first and may swap what it saw', () => {
		let s = table({ a: '9c 9d 9h 9s', b: '2c 2d 2h 2s' }, '5c', { deck: 'Jh' });
		s = play(s, 'a', { kind: 'draw' });
		s = play(s, 'a', { kind: 'toss' });
		s = play(s, 'a', { kind: 'trade', slot: 0, target: 'b', theirs: 1 });
		expect(s.players[0]!.cards[0]).toBe(parseCard('2d'));
		expect(s.players[1]!.cards[1]).toBe(parseCard('9c'));
		expect(s.players[0]!.known[0]).toBe(false);

		s = table({ a: '9c 9d 9h 9s', b: '2c 2d 2h 2s' }, '5c', { deck: 'Ks' });
		s = play(s, 'a', { kind: 'draw' });
		s = play(s, 'a', { kind: 'toss' });
		s = play(s, 'a', { kind: 'look', target: 'b', slot: 2 });
		expect(s.stage).toBe('trade');
		expect(act(s, 'a', { kind: 'trade', slot: 0, target: 'b', theirs: 1 }, T).ok).toBe(false);
		s = play(s, 'a', { kind: 'trade', slot: 3, target: 'b', theirs: 2 });
		expect(s.players[0]!.cards[3]).toBe(parseCard('2h'));
		expect(s.players[0]!.known[3]).toBe(true);
		expect(s.toAct).toBe('b');
	});

	it('a power can be passed up', () => {
		let s = table({ a: '9c 9d 9h 9s', b: '2c 2d 2h 2s' }, '5c', { deck: 'Qh' });
		s = play(s, 'a', { kind: 'draw' });
		s = play(s, 'a', { kind: 'toss' });
		s = play(s, 'a', { kind: 'pass' });
		expect(s.toAct).toBe('b');
		expect(s.players[1]!.cards).toEqual(parseCards('2c 2d 2h 2s'));
	});

	it('a knock gives everyone else one turn, then the lowest total takes the pot', () => {
		let s = table({ a: 'Ah 2c 3d Kh', b: '9c 9d 9h 9s', c: 'Tc Td Th Ts' }, '5c');
		s = play(s, 'a', { kind: 'knock' });
		expect(s.knocker).toBe('a');
		expect(s.toAct).toBe('b');
		expect(legalActions(s, 'b')!.knock).toBe(false);
		s = play(s, 'b', { kind: 'take' });
		s = play(s, 'b', { kind: 'place', slot: 0 });
		expect(s.toAct).toBe('c');
		s = play(s, 'c', { kind: 'draw' });
		s = play(s, 'c', { kind: 'place', slot: 0 });
		expect(s.phase).toBe('between');
		const r = s.lastRound!;
		expect(r.winners).toEqual([{ userId: 'a', amount: 30 }]);
		expect(r.hands.find((h) => h.userId === 'a')!.total).toBe(6);
		expect(r.penalty).toBe(0);
		expect(valueOf(s.players[0]!.stack)).toBe(valueOf(PEEK_DEFAULTS.startingChips) + 20);
		expect(conservationGap(s)).toBe(0);
	});

	it('a knock that doesn’t win pays twice the ante more, to the winner', () => {
		let s = table({ a: '9c 9d 9h 9s', b: 'Ah Ac Ad As' }, '5c');
		s = play(s, 'a', { kind: 'knock' });
		s = play(s, 'b', { kind: 'take' });
		s = play(s, 'b', { kind: 'place', slot: 0 });
		const r = s.lastRound!;
		expect(r.penalty).toBe(20);
		expect(r.winners).toEqual([{ userId: 'b', amount: 40 }]);
		expect(conservationGap(s)).toBe(0);
	});

	it('a knocker’s cards can’t be swapped', () => {
		let s = table({ a: '9c 9d 9h 9s', b: 'Ah Ac Ad As' }, '5c', { deck: 'Jh' });
		s = play(s, 'a', { kind: 'knock' });
		s = play(s, 'b', { kind: 'draw' });
		// nobody to swap with: the jack is just thrown away
		s = play(s, 'b', { kind: 'toss' });
		expect(s.phase).toBe('between');
	});

	it('a tie splits the pot; a 5 that can’t be shared goes to Telly', () => {
		let s = table({ a: 'Ah Ac Ad As', b: '2h Kh Kd 2c', c: 'Kc Ks Qc Qs' }, '5c', {
			deck: '4c 6c'
		});
		s.pot = [3, 0, 0, 0];
		s.dealer.issued -= 15;
		s = play(s, 'a', { kind: 'knock' });
		s = play(play(s, 'b', { kind: 'draw' }), 'b', { kind: 'toss' });
		s = play(play(s, 'c', { kind: 'draw' }), 'c', { kind: 'toss' });
		const r = s.lastRound!;
		expect(r.winners).toEqual([
			{ userId: 'a', amount: 5 },
			{ userId: 'b', amount: 5 }
		]);
		expect(r.pocketed).toBe(5);
		expect(conservationGap(s)).toBe(0);
	});

	it('leaving mid-round folds you; the last one in takes the pot', () => {
		let s = table({ a: '9c 9d 9h 9s', b: 'Ah Ac Ad As' }, '5c');
		s = play(s, 'a', { kind: 'draw' });
		s = must(leaveSeat(s, 'a', T, false));
		expect(s.phase).toBe('between');
		expect(s.lastRound!.uncontested).toBe(true);
		expect(s.lastRound!.winners).toEqual([{ userId: 'b', amount: 20 }]);
		expect(cardsInPlay(s)).toBe(52);
		expect(conservationGap(s)).toBe(0);
	});

	it('a skipped turn folds and sits you out', () => {
		let s = table({ a: '9c 9d 9h 9s', b: 'Ah Ac Ad As', c: '2c 2d 2h 2s' }, '5c');
		s = must(forcedSkip(s, 'a', s.turnNo, T));
		expect(s.players[0]!.folded).toBe(true);
		expect(s.players[0]!.status).toBe('sitting_out');
		expect(s.toAct).toBe('b');
		expect(cardsInPlay(s)).toBe(52);
	});

	it('the next round waits for everyone’s NEXT ROUND, and starts with the next seat', () => {
		let s = table({ a: 'Ah Ac Ad As', b: '9c 9d 9h 9s' }, '5c');
		s = play(s, 'a', { kind: 'knock' });
		s = play(s, 'b', { kind: 'take' });
		s = play(s, 'b', { kind: 'place', slot: 0 });
		expect(everyoneSkipped(s)).toBe(false);
		s = play(play(s, 'a', { kind: 'skip' }), 'b', { kind: 'skip' });
		expect(everyoneSkipped(s)).toBe(true);
		s = must(startRound(s, fullDeck(), T));
		expect(s.toAct).toBe('b');
	});

	it('the broke get Telly’s offer before the next round', () => {
		let s = table({ a: 'Ah Ac Ad As', b: '9c 9d 9h 9s' }, '5c');
		s.players[1]!.stack = [0, 0, 0, 0];
		s.dealer.issued -= valueOf(PEEK_DEFAULTS.startingChips) - 10;
		s.pot = [0, 2, 0, 0];
		s = play(s, 'a', { kind: 'knock' });
		s = play(s, 'b', { kind: 'take' });
		s = play(s, 'b', { kind: 'place', slot: 0 });
		expect(canStartRound(s)).toBe(false);
		const offered = beforeRound(s, T);
		expect(offered.wait).toBe(LOAN_OFFER_MS);
		expect(pendingOffer(offered.value)).toEqual(['b']);
		expect(peekSeatView(offered.value, 'b')!.loan.offered).toBe(true);
		s = play(offered.value, 'b', { kind: 'borrow', amount: 100 });
		expect(canStartRound(s)).toBe(true);
		s = must(startRound(s, fullDeck(), T));
		expect(s.players[1]!.debt).toBe(100);
		expect(conservationGap(s)).toBe(0);
	});

	it('someone sitting down mid-round waits for the next one', () => {
		let s = table({ a: 'Ah Ac Ad As', b: '9c 9d 9h 9s' }, '5c');
		s = must(sitDown(s, 'z', 'Z', 5));
		const z = s.players.find((p) => p.userId === 'z')!;
		expect(z.inRound).toBe(false);
		expect(conservationGap(s)).toBe(0);
	});

	it('ending mid-round gives every ante back', () => {
		const s = must(endGame(must(startRound(game(3), fullDeck(), T)), T));
		for (const p of s.players) expect(valueOf(p.stack)).toBe(valueOf(PEEK_DEFAULTS.startingChips));
		expect(results(s).players.every((p) => p.net === 0)).toBe(true);
	});
});

/** Random games of legal moves: every card stays somewhere and every chip adds up. */
describe('a referee', () => {
	const GAMES = process.env.DEEP ? 300 : 40;
	const pick = <T>(xs: T[], r: number): T => xs[Math.floor(r * xs.length) % xs.length]!;

	it(`plays ${GAMES} games without breaking a rule`, () => {
		for (let g = 0; g < GAMES; g++) {
			let rng = g * 7919 + 1;
			const rand = () => (rng = (rng * 48271) % 2147483647) / 2147483647;
			const size = 2 + (g % 7);
			let s = createGame(
				{ ...PEEK_DEFAULTS, ante: 5 * (1 + (g % 4)) },
				g,
				ids.slice(0, size).map((id, i) => ({ userId: id, name: id, seat: i })),
				KEY
			);
			for (let round = 0; round < 6; round++) {
				const before = beforeRound(s, T);
				s = before.value;
				for (const id of pendingOffer(s)) s = play(s, id, { kind: 'borrow', amount: 50 });
				if (!canStartRound(s)) break;
				s = must(startRound(s, shuffleWith(KEY, `r${g}:${round}`, fullDeck()), T));
				let moves = 0;
				while (s.phase === 'playing' && moves++ < 2000) {
					expect(cardsInPlay(s)).toBe(52);
					expect(conservationGap(s)).toBe(0);
					const who = s.toAct!;
					const legal = legalActions(s, who)!;
					expect(legal).not.toBe(null);
					const me = s.players.find((q) => q.userId === who)!;
					const slot = Math.floor(rand() * 4);
					let intent: PeekIntent;
					if (legal.stage === 'draw')
						intent =
							legal.knock && rand() < 0.06
								? { kind: 'knock' }
								: legal.take && (rand() < 0.3 || !legal.draw)
									? { kind: 'take' }
									: { kind: 'draw' };
					else if (legal.stage === 'drawn')
						intent = rand() < 0.5 ? { kind: 'toss' } : { kind: 'place', slot };
					else if (legal.stage === 'taken') intent = { kind: 'place', slot };
					else if (legal.stage === 'trade')
						intent =
							rand() < 0.5
								? { kind: 'pass' }
								: { kind: 'trade', slot, target: legal.looked!.owner, theirs: legal.looked!.slot };
					else if (legal.power === 'lookMine') intent = { kind: 'look', target: who, slot };
					else if (legal.power === 'swap')
						intent = { kind: 'trade', slot, target: pick(legal.targets, rand()), theirs: slot };
					else intent = { kind: 'look', target: pick(legal.targets, rand()), slot };
					if (rand() < 0.01) {
						s = must(forcedSkip(s, who, s.turnNo, T));
						s = play(s, who, { kind: 'return' });
						continue;
					}
					s = play(s, who, intent);
					expect(me.userId).toBe(who);
				}
				expect(s.phase).toBe('between');
				expect(valueOf(s.pot)).toBe(0);
				expect(cardsInPlay(s)).toBe(52);
				expect(conservationGap(s)).toBe(0);
				const r = s.lastRound!;
				if (!r.uncontested && r.hands.length) {
					const low = Math.min(...r.hands.map((h) => h.total));
					for (const w of r.winners)
						expect(r.hands.find((h) => h.userId === w.userId)!.total).toBe(low);
				}
			}
			s = must(endGame(s, T));
			expect(results(s).players.reduce((a, p) => a + p.net, 0) + results(s).dealer.net).toBe(0);
		}
	});
});
