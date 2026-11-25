import { describe, expect, it } from 'vitest';
import { shuffleWith } from '../deck';
import { allCards, cardOf, COLORS, DECK_SIZE, drawValue, find, type Color } from './cards';
import {
	act,
	canStartRound,
	cardsInPlay,
	createGame,
	endGame,
	everyoneSkipped,
	forcedSkip,
	leaveSeat,
	legalActions,
	sitDown,
	startRound
} from './engine';
import { PILE_DEFAULTS, validatePileSettings } from './settings';
import type { PileIntent, PileSettings, PileState } from './types';
import { pileSeatView, pileView } from './views';

const T = 1_000;
const KEY = '0'.repeat(64);
const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

function game(n = 3, settings: Partial<PileSettings> = {}) {
	return createGame(
		{ ...PILE_DEFAULTS, ...settings },
		1,
		ids.slice(0, n).map((id, i) => ({ userId: id, name: id.toUpperCase(), seat: i })),
		KEY
	);
}

function must(r: ReturnType<typeof act>): PileState {
	if (!r.ok) throw new Error(r.code);
	return r.value;
}

/** A round in play with the hands and top card a test wants; the rest is the draw pile. */
function table(
	hands: Record<string, number[]>,
	top: number,
	opts: { n?: number; toAct?: string; settings?: Partial<PileSettings>; draw?: number[] } = {}
): PileState {
	const s = must(
		startRound(game(opts.n ?? Object.keys(hands).length, opts.settings), allCards(), T)
	);
	const used = new Set([top, ...Object.values(hands).flat(), ...(opts.draw ?? [])]);
	for (const p of s.players) p.hand = [...(hands[p.userId] ?? [])];
	s.discard = [top];
	s.color = cardOf(top).color;
	s.draw = [...(opts.draw ?? []), ...allCards().filter((c) => !used.has(c))];
	s.toAct = opts.toAct ?? 'a';
	return s;
}

const n = (color: Color, num: number, copy = 0) => find('number', color, num, copy);

describe('a round', () => {
	it('deals seven each and turns up a number card', () => {
		const s = must(startRound(game(4), shuffleWith(KEY, 't', allCards()), T));
		expect(s.players.map((p) => p.hand.length)).toEqual([7, 7, 7, 7]);
		expect(cardOf(s.discard[0]!).kind).toBe('number');
		expect(s.color).toBe(cardOf(s.discard[0]!).color);
		expect(cardsInPlay(s)).toBe(DECK_SIZE);
		expect(s.toAct).toBe('a');
	});

	it('needs two players and a whole deck', () => {
		expect(canStartRound(game(1))).toBe(false);
		expect(startRound(game(3), allCards().slice(1), T)).toEqual({ ok: false, code: 'BAD_DECK' });
	});

	it('the next round starts with the next seat', () => {
		let s = must(startRound(game(3), allCards(), T));
		s = { ...s, phase: 'between' };
		s = must(startRound(s, allCards(), T));
		expect(s.toAct).toBe('b');
	});

	it('playing your last card wins the round', () => {
		const s = table({ a: [n('red', 3)], b: [n('blue', 1)] }, n('red', 5));
		const r = must(act(s, 'a', { kind: 'play', card: n('red', 3) }, T));
		expect(r.phase).toBe('between');
		expect(r.lastRound?.winner).toBe('a');
		expect(r.players[0]!.wins).toBe(1);
	});
});

describe('playing a card', () => {
	it('matches the colour or the face; anything else is refused', () => {
		const s = table(
			{ a: [n('red', 3), n('blue', 5), n('green', 8)], b: [n('blue', 1)] },
			n('red', 5)
		);
		expect(legalActions(s, 'a')?.playable.sort()).toEqual([n('red', 3), n('blue', 5)].sort());
		expect(act(s, 'a', { kind: 'play', card: n('green', 8) }, T)).toEqual({
			ok: false,
			code: 'ILLEGAL_ACTION'
		});
		expect(act(s, 'b', { kind: 'play', card: n('blue', 1) }, T)).toEqual({
			ok: false,
			code: 'NOT_YOUR_TURN'
		});
	});

	it('a wild needs a colour, and sets it', () => {
		const wild = find('wild', null);
		const s = table({ a: [wild, n('red', 1)], b: [n('blue', 1)] }, n('green', 5));
		expect(act(s, 'a', { kind: 'play', card: wild }, T)).toEqual({ ok: false, code: 'NEED_COLOR' });
		const r = must(act(s, 'a', { kind: 'play', card: wild, color: 'red' }, T));
		expect(r.color).toBe('red');
		expect(r.toAct).toBe('b');
	});

	it('skip jumps the next player; skip all comes back to you', () => {
		const s = table(
			{ a: [find('skip', 'red'), find('skipAll', 'red'), n('red', 1)], b: [1], c: [2] },
			n('red', 5)
		);
		expect(must(act(s, 'a', { kind: 'play', card: find('skip', 'red') }, T)).toAct).toBe('c');
		const again = must(act(s, 'a', { kind: 'play', card: find('skipAll', 'red') }, T));
		expect(again.toAct).toBe('a');
		expect(again.turnNo).toBeGreaterThan(s.turnNo);
	});

	it('turn back flips the way play goes; with two players you go again', () => {
		const rev = find('reverse', 'red');
		const three = table({ a: [rev, n('red', 1)], b: [1], c: [2] }, n('red', 5));
		const r = must(act(three, 'a', { kind: 'play', card: rev }, T));
		expect(r.direction).toBe(-1);
		expect(r.toAct).toBe('c');
		const two = table({ a: [rev, n('red', 1)], b: [1] }, n('red', 5));
		expect(must(act(two, 'a', { kind: 'play', card: rev }, T)).toAct).toBe('a');
	});

	it('dump throws away every card of its colour', () => {
		const dump = find('dump', 'gold');
		const s = table(
			{ a: [dump, n('gold', 1), n('gold', 2), n('blue', 3)], b: [n('red', 1)] },
			n('gold', 5)
		);
		const r = must(act(s, 'a', { kind: 'play', card: dump }, T));
		expect(r.players[0]!.hand).toEqual([n('blue', 3)]);
		expect(r.discard.at(-1)).toBe(dump);
		expect(r.color).toBe('gold');
		expect(cardsInPlay(r)).toBe(DECK_SIZE);
	});

	it('7 swaps hands with someone you pick', () => {
		const seven = n('red', 7);
		const s = table(
			{ a: [seven, n('red', 1)], b: [n('blue', 1), n('blue', 2), n('blue', 3)], c: [5] },
			n('red', 5)
		);
		expect(act(s, 'a', { kind: 'play', card: seven }, T)).toEqual({
			ok: false,
			code: 'NEED_TARGET'
		});
		const r = must(act(s, 'a', { kind: 'play', card: seven, target: 'b' }, T));
		expect(r.players[0]!.hand).toHaveLength(3);
		expect(r.players[1]!.hand).toEqual([n('red', 1)]);
	});

	it('0 passes every hand along', () => {
		const zero = n('red', 0);
		const s = table({ a: [zero, 10], b: [20, 21], c: [30, 31, 32] }, n('red', 5));
		const r = must(act(s, 'a', { kind: 'play', card: zero }, T));
		expect(r.players.map((p) => p.hand)).toEqual([[30, 31, 32], [10], [20, 21]]);
	});

	it('with 7/0 off they are plain numbers', () => {
		const seven = n('red', 7);
		const s = table({ a: [seven, 1], b: [2] }, n('red', 5), { settings: { sevenZero: false } });
		expect(legalActions(s, 'a')?.needsTarget).toEqual([]);
		expect(must(act(s, 'a', { kind: 'play', card: seven }, T)).players[1]!.hand).toEqual([2]);
	});
});

describe('pile-ups', () => {
	const d2 = find('draw', 'red', 2);
	const d4 = find('draw', 'blue', 4);
	const w6 = find('wildDraw', null, 6);

	it('the next player adds a draw card as big or bigger, or takes the lot', () => {
		const w10 = find('wildDraw', null, 10);
		let s = table(
			{ a: [d2, 1, w10], b: [d4, n('blue', 1), find('draw', 'green', 2, 1)], c: [w6, 9] },
			n('red', 5)
		);
		s = must(act(s, 'a', { kind: 'play', card: d2 }, T));
		expect(s.pending).toBe(2);
		expect(legalActions(s, 'b')?.playable.sort()).toEqual([d4, find('draw', 'green', 2, 1)].sort());
		expect(legalActions(s, 'b')?.take).toBe(2);
		s = must(act(s, 'b', { kind: 'play', card: d4 }, T));
		expect(s.pending).toBe(6);
		expect(legalActions(s, 'c')?.playable).toEqual([w6]);
		s = must(act(s, 'c', { kind: 'play', card: w6, color: 'green' }, T));
		expect(s.pending).toBe(12);
		const before = s.players[0]!.hand.length;
		s = must(act(s, 'a', { kind: 'take' }, T));
		expect(s.players[0]!.hand.length).toBe(before + 12);
		expect(s.pending).toBe(0);
		expect(s.toAct).toBe('b');
	});

	it('with nothing to pile on, the next player takes them straight away: no choice to make', () => {
		const s = table({ a: [d4, 1], b: [find('draw', 'green', 2)], c: [n('blue', 3)] }, n('blue', 5));
		const r = must(act(s, 'a', { kind: 'play', card: d4 }, T));
		expect(r.players[1]!.hand).toHaveLength(5);
		expect(r.pending).toBe(0);
		expect(r.toAct).toBe('c');
	});

	it('without pile-ups the next player takes them straight away and misses the turn', () => {
		const s = table({ a: [d2, 1], b: [2], c: [3] }, n('red', 5), { settings: { pileUps: false } });
		const r = must(act(s, 'a', { kind: 'play', card: d2 }, T));
		expect(r.players[1]!.hand).toHaveLength(3);
		expect(r.toAct).toBe('c');
		expect(r.pending).toBe(0);
	});
});

describe('drawing', () => {
	it('draws until a card you can play turns up, then you play it or keep it', () => {
		const draw = [n('green', 1), n('green', 2), n('red', 9)];
		const s = table({ a: [n('blue', 1)], b: [2] }, n('red', 5), { draw });
		const r = must(act(s, 'a', { kind: 'draw' }, T));
		expect(r.players[0]!.hand).toHaveLength(4);
		expect(r.stage).toBe('drawn');
		expect(legalActions(r, 'a')?.playable).toEqual([n('red', 9)]);
		expect(must(act(r, 'a', { kind: 'keep' }, T)).toAct).toBe('b');
		expect(must(act(r, 'a', { kind: 'play', card: n('red', 9) }, T)).toAct).toBe('b');
	});

	it('with nothing to play, your turn draws for you; you still choose to play or keep what turns up', () => {
		const draw = [n('green', 1), n('red', 9)];
		const s = table({ a: [n('red', 3), 9], b: [n('blue', 1)], c: [4] }, n('red', 5), { draw });
		const r = must(act(s, 'a', { kind: 'play', card: n('red', 3) }, T));
		expect(r.toAct).toBe('b');
		expect(r.stage).toBe('drawn');
		expect(r.players[1]!.hand).toEqual([n('blue', 1), n('green', 1), n('red', 9)]);
		expect(legalActions(r, 'b')).toMatchObject({ playable: [n('red', 9)], keep: true });
	});

	it('reshuffles the discards when the draw pile runs out', () => {
		const s = table({ a: [n('blue', 1)], b: [2] }, n('red', 5));
		s.discard = [...s.draw.splice(0), n('red', 5)];
		const r = must(act(s, 'a', { kind: 'draw' }, T));
		expect(r.reshuffles).toBe(1);
		expect(cardsInPlay(r)).toBe(DECK_SIZE);
	});
});

describe('no mercy', () => {
	it('holding the limit knocks you out; your cards go under the pile', () => {
		const hand = allCards()
			.filter((c) => cardOf(c).color === 'green')
			.slice(0, 24);
		const s = table({ a: [find('draw', 'red', 2), 1], b: hand, c: [3, 4] }, n('red', 5), {
			settings: { pileUps: false }
		});
		const r = must(act(s, 'a', { kind: 'play', card: find('draw', 'red', 2) }, T));
		expect(r.players[1]!.out).toBe(true);
		expect(r.players[1]!.hand).toEqual([]);
		expect(cardsInPlay(r)).toBe(DECK_SIZE);
		expect(r.toAct).toBe('c');
	});

	it('the last one standing wins the round', () => {
		const hand = allCards()
			.filter((c) => cardOf(c).color === 'green')
			.slice(0, 24);
		const s = table({ a: [find('draw', 'red', 2), 1], b: hand }, n('red', 5), {
			settings: { pileUps: false }
		});
		const r = must(act(s, 'a', { kind: 'play', card: find('draw', 'red', 2) }, T));
		expect(r.phase).toBe('between');
		expect(r.lastRound).toMatchObject({ winner: 'a', out: ['b'] });
	});
});

describe('spin', () => {
	const spin = find('spin', null);
	const draw = [n('red', 1), find('wild', null), n('blue', 2), n('green', 3), n('gold', 4)];

	it('the player it hits names the colour, flips till it shows and keeps them all', () => {
		let s = table({ a: [spin, 1], b: [2], c: [n('green', 8)] }, n('red', 5), { draw });
		s = must(act(s, 'a', { kind: 'play', card: spin }, T));
		expect(s.toAct).toBe('b');
		expect(s.stage).toBe('pick');
		expect(legalActions(s, 'b')).toMatchObject({ pick: true, playable: [] });
		s = must(act(s, 'b', { kind: 'pick', color: 'green' }, T));
		expect(s.players[1]!.hand).toHaveLength(5);
		expect(s.color).toBe('green');
		expect(s.toAct).toBe('c');
	});

	it('with the house rule, whoever plays it names the colour', () => {
		const s = table({ a: [spin, 1], b: [2], c: [n('blue', 8)] }, n('red', 5), {
			draw,
			settings: { spinVictimPicks: false }
		});
		expect(act(s, 'a', { kind: 'play', card: spin }, T)).toEqual({ ok: false, code: 'NEED_COLOR' });
		const r = must(act(s, 'a', { kind: 'play', card: spin, color: 'blue' }, T));
		expect(r.players[1]!.hand).toHaveLength(4);
		expect(r.toAct).toBe('c');
	});
});

describe('seats', () => {
	it('leaving mid-round puts your cards under the pile and passes the turn', () => {
		const s = table({ a: [1, 2], b: [3], c: [4] }, n('red', 5));
		const r = leaveSeat(s, 'a', T);
		if (!r.ok) throw new Error(r.code);
		expect(r.value.toAct).toBe('b');
		expect(cardsInPlay(r.value)).toBe(DECK_SIZE);
	});

	it('the last one left at the table wins', () => {
		const s = table({ a: [1, 2], b: [3] }, n('red', 5));
		const r = leaveSeat(s, 'b', T);
		if (!r.ok) throw new Error(r.code);
		expect(r.value.lastRound?.winner).toBe('a');
	});

	it('a skip vote moves for them and sits them out', () => {
		const s = table({ a: [n('blue', 1)], b: [3], c: [4] }, n('red', 5), { draw: [n('red', 9)] });
		const r = forcedSkip(s, 'a', s.turnNo, T);
		if (!r.ok) throw new Error(r.code);
		expect(r.value.players[0]!.status).toBe('sitting_out');
		expect(r.value.toAct).toBe('b');
		expect(r.value.players[0]!.hand).toHaveLength(2);
	});

	it('someone sitting down plays from the next round', () => {
		const s = must(startRound(game(2), allCards(), T));
		const r = sitDown(s, 'z', 'Z', 5);
		if (!r.ok) throw new Error(r.code);
		expect(r.value.players.at(-1)).toMatchObject({ inRound: false, hand: [] });
	});

	it('everyone asking for the next round deals it', () => {
		let s: PileState = {
			...game(2),
			phase: 'between',
			lastRound: { roundNo: 1, winner: 'a', out: [] }
		};
		s = must(act(s, 'a', { kind: 'skip' }, T));
		expect(everyoneSkipped(s)).toBe(false);
		s = must(act(s, 'b', { kind: 'skip' }, T));
		expect(everyoneSkipped(s)).toBe(true);
	});

	it('ending the game stops play', () => {
		const s = must(startRound(game(2), allCards(), T));
		const r = endGame(s, T);
		if (!r.ok) throw new Error(r.code);
		expect(r.value.phase).toBe('ended');
		expect(r.value.toAct).toBe(null);
	});
});

describe('views', () => {
	it('show counts, never the cards in other hands or the draw pile', () => {
		const s = must(startRound(game(3), shuffleWith(KEY, 'v', allCards()), T));
		const v = pileView(s);
		expect(v.players.map((p) => p.count)).toEqual([7, 7, 7]);
		expect(JSON.stringify(v)).not.toContain('"hand"');
		expect(JSON.stringify(v)).not.toContain('"draw"');
		expect(pileSeatView(s, 'b')?.hand).toEqual(s.players[1]!.hand);
		expect(pileSeatView(s, 'b')?.legal).toBe(null);
	});

	it('settings are checked', () => {
		expect(validatePileSettings(PILE_DEFAULTS)).toBe(null);
		expect(validatePileSettings({ ...PILE_DEFAULTS, outAt: 5 })).toBe('BAD_OUT_AT');
	});
});

/** Random games of legal moves: every card stays somewhere and the rules hold. */
describe('a referee', () => {
	const GAMES = process.env.DEEP ? 300 : 40;
	const pickFrom = <T>(xs: T[], r: number): T => xs[Math.floor(r * xs.length) % xs.length]!;

	it(`plays ${GAMES} games without breaking a rule`, () => {
		for (let g = 0; g < GAMES; g++) {
			let rng = g * 7919 + 1;
			const rand = () => (rng = (rng * 48271) % 2147483647) / 2147483647;
			const size = 2 + (g % 7);
			const settings: Partial<PileSettings> = {
				pileUps: g % 3 !== 1,
				sevenZero: g % 4 !== 2,
				spinVictimPicks: g % 2 === 0,
				outAt: 15 + (g % 3) * 10
			};
			let s = createGame(
				{ ...PILE_DEFAULTS, ...settings },
				g,
				ids.slice(0, size).map((id, i) => ({ userId: id, name: id, seat: i * (g % 2 ? 1 : 1) })),
				KEY
			);
			for (let round = 0; round < 2; round++) {
				s = must(startRound(s, shuffleWith(KEY, `r${g}:${round}`, allCards()), T));
				let moves = 0;
				while (s.phase === 'playing' && moves++ < 3000) {
					expect(cardsInPlay(s)).toBe(DECK_SIZE);
					expect(new Set([...s.draw, ...s.discard, ...s.players.flatMap((q) => q.hand)]).size).toBe(
						DECK_SIZE
					);
					const who = s.toAct!;
					const p = s.players.find((q) => q.userId === who)!;
					expect(p.inRound && !p.out && p.status === 'active').toBe(true);
					for (const q of s.players)
						if (q.inRound && !q.out) expect(q.hand.length).toBeLessThan(s.settings.outAt);
					if (!s.settings.pileUps) expect(s.pending).toBe(0);
					// your turn means you can play something: otherwise you drew already
					const left = s.draw.length + Math.max(0, s.discard.length - 1);
					if (s.stage === 'play' && s.pending === 0 && left > 0)
						expect(legalActions(s, who)!.playable.length).toBeGreaterThan(0);
					// facing a pile-up means you can add to it: otherwise you took it already
					if (s.pending > 0 && s.stage === 'play')
						expect(p.hand.some((c) => drawValue(c) >= s.lastDraw)).toBe(true);
					const legal = legalActions(s, who)!;
					expect(legal).not.toBe(null);
					let intent: PileIntent;
					if (legal.pick) intent = { kind: 'pick', color: pickFrom([...COLORS], rand()) };
					else if (legal.playable.length && rand() < 0.85) {
						const card = pickFrom(legal.playable, rand());
						const others = s.players.filter((q) => q.userId !== who && q.inRound && !q.out);
						intent = {
							kind: 'play',
							card,
							color: legal.needsColor.includes(card) ? pickFrom([...COLORS], rand()) : undefined,
							target: legal.needsTarget.includes(card) ? pickFrom(others, rand()).userId : undefined
						};
					} else if (legal.take) intent = { kind: 'take' };
					else if (legal.keep) intent = { kind: 'keep' };
					else intent = { kind: 'draw' };
					if (rand() < 0.01) {
						const r = forcedSkip(s, who, s.turnNo, T);
						if (!r.ok) throw new Error(r.code);
						s = must(act(r.value, who, { kind: 'return' }, T));
						continue;
					}
					s = must(act(s, who, intent, T));
				}
				expect(s.phase).toBe('between');
				expect(cardsInPlay(s)).toBe(DECK_SIZE);
				const w = s.lastRound!.winner;
				if (w) {
					const winner = s.players.find((q) => q.userId === w)!;
					const othersIn = s.players.filter((q) => q !== winner && q.inRound && !q.out);
					expect(winner.hand.length === 0 || othersIn.length === 0).toBe(true);
				}
			}
		}
	});
});
