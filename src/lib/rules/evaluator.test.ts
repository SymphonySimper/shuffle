import { describe, expect, it } from 'vitest';
import { cardName, parseCards } from './cards';
import {
	bestHand,
	compareScores,
	describeHand,
	describeHolding,
	describeShowdown,
	rankShowdown
} from './evaluator';

const cat = (s: string) => bestHand(parseCards(s)).category;
const cmp = (a: string, b: string) =>
	Math.sign(compareScores(bestHand(parseCards(a)).score, bestHand(parseCards(b)).score));

describe('bestHand', () => {
	it.each([
		['Ah Kh Qh Jh Th 2c 3d', 'royalFlush'],
		['9h 8h 7h 6h 5h Ac Ad', 'straightFlush'],
		['As Ac Ad Ah Kh 2c 3d', 'fourOfAKind'],
		['As Ac Ad Kh Kc 2c 3d', 'fullHouse'],
		['Kc Tc 8c 7c 5c 2h 3d', 'flush'],
		['Th 9c 8d 7s 6h 2c 2d', 'straight'],
		['Ah 2c 3d 4s 5h Kc Qd', 'straight'],
		['As Ac Ad Kh Qc 2c 7d', 'threeOfAKind'],
		['As Ac Kd Kh 7c 2c 3d', 'twoPair'],
		['As Ac Kd Jh 7c 2c 3d', 'pair'],
		['Ah Kc Qd 9s 7h 2c 3d', 'highCard']
	])('%s is %s', (cards, category) => {
		expect(cat(cards)).toBe(category);
	});

	it('returns the five cards used', () => {
		const v = bestHand(parseCards('Ah 2c 3d 4s 5h Kc Qd'));
		expect(v.cards.map(cardName).sort()).toEqual(['2c', '3d', '4s', '5h', 'Ah'].sort());
	});

	it('ranks the wheel below a six-high straight', () => {
		expect(cmp('Ah 2c 3d 4s 5h', '2c 3d 4s 5h 6d')).toBe(-1);
	});

	it('uses kickers', () => {
		expect(cmp('As Ac Kd 9h 7c', 'Ad Ah Kc 8h 7d')).toBe(1);
		expect(cmp('As Ac Kd 9h 7c', 'Ad Ah Kc 9d 7d')).toBe(0);
	});

	it('board plays for both players', () => {
		const board = 'Ah Kh Qh Jh Th';
		expect(cmp(`2c 3d ${board}`, `4c 5d ${board}`)).toBe(0);
	});

	it('full house compares trips first', () => {
		expect(cmp('3s 3c 3d 2h 2c', '2s 2c 2d Ah Ac')).toBe(1);
	});

	it('rejects wrong card counts', () => {
		expect(() => bestHand(parseCards('Ah Kh Qh Jh'))).toThrow();
	});
});

describe('describeHand', () => {
	const name = (s: string) => describeHand(bestHand(parseCards(s)));
	it('names each category in plain English', () => {
		expect(name('Kc 7d Ks 9h 4c 9d 2s')).toBe('Kings and nines');
		expect(name('Qs Qh Qd 2c 2s')).toBe('Queens full of twos');
		expect(name('Kc 7d Ks 9h 4c')).toBe('Pair of kings');
		expect(name('Ah 2d 3c 4s 5h')).toBe('Straight, five high');
		expect(name('Ah Kh Qh Jh Th')).toBe('Royal flush');
		expect(name('As Jd 8c 6h 3s')).toBe('Ace high');
		expect(name('6s 6d 6c 6h 3s')).toBe('Four sixes');
	});
	it('describes hole cards before the flop', () => {
		expect(describeHolding(parseCards('Kc Kd'), [])).toBe('Pocket kings');
		expect(describeHolding(parseCards('7d Kc'), [])).toBe('King-seven');
		expect(describeHolding(parseCards('7d Kc'), parseCards('Ks 9h 4c'))).toBe('Pair of kings');
		expect(describeHolding([], [])).toBeNull();
	});
});

describe('describeShowdown', () => {
	const best = (hole: string, board: string) => bestHand(parseCards(`${hole} ${board}`)).cards;
	const board = '7d Qs Kc Jc 9d';

	it('a shared pair with board kickers is a tie, and says which cards play', () => {
		const you = best('4h Jd', board);
		const them = best('2s Js', board);
		expect(compareScores(bestHand(you).score, bestHand(them).score)).toBe(0);
		expect(describeShowdown([you, them])).toEqual(['Pair of jacks, K Q 9', 'Pair of jacks, K Q 9']);
	});

	it('names the kickers when a kicker decides it', () => {
		const labels = describeShowdown([best('Ah Jd', board), best('2s Js', board)]);
		expect(labels).toEqual(['Pair of jacks, A K Q', 'Pair of jacks, K Q 9']);
	});

	it('leaves different hands, and hands without kickers, as they are', () => {
		expect(describeShowdown([best('Jd Js', board), best('Ts 8h', board)])).toEqual([
			'Three jacks',
			'Straight, king high'
		]);
		expect(describeShowdown([best('Th 8c', board), best('Ts 8h', board)])).toEqual([
			'Straight, king high',
			'Straight, king high'
		]);
	});
});

describe('rankShowdown', () => {
	const best = (hole: string, board: string) => bestHand(parseCards(`${hole} ${board}`)).cards;
	const board = '7d Qs Kc Jc 9d';

	it('places the best hand first and lets tied hands share a place', () => {
		const hands = [
			best('2s Js', board), // pair of jacks, K Q 9
			best('Th 8c', board), // straight
			best('Ah Jd', board), // pair of jacks, A K Q
			best('Ts 8h', board), // the same straight
			best('4h Jd', board) // pair of jacks, K Q 9 again
		];
		expect(rankShowdown(hands)).toEqual([4, 1, 3, 1, 4]);
	});
});
