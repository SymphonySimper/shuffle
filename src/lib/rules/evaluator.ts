import { rankLabel, rankOf, suitOf, type Card } from './cards';

export const CATEGORIES = [
	'highCard',
	'pair',
	'twoPair',
	'threeOfAKind',
	'straight',
	'flush',
	'fullHouse',
	'fourOfAKind',
	'straightFlush',
	'royalFlush'
] as const;
export type Category = (typeof CATEGORIES)[number];

export const CATEGORY_NAMES: Record<Category, string> = {
	highCard: 'High card',
	pair: 'Pair',
	twoPair: 'Two pair',
	threeOfAKind: 'Three of a kind',
	straight: 'Straight',
	flush: 'Flush',
	fullHouse: 'Full house',
	fourOfAKind: 'Four of a kind',
	straightFlush: 'Straight flush',
	royalFlush: 'Royal flush'
};

export interface HandValue {
	category: Category;
	score: number[];
	cards: Card[];
}

function evaluate5(cards: Card[]): HandValue {
	const ranks = cards.map(rankOf).sort((a, b) => b - a);
	const flush = cards.every((c) => suitOf(c) === suitOf(cards[0]!));
	const unique = [...new Set(ranks)];
	let straightHigh = 0;
	if (unique.length === 5) {
		if (ranks[0]! - ranks[4]! === 4) straightHigh = ranks[0]!;
		else if (ranks.join() === '14,5,4,3,2') straightHigh = 5;
	}
	const counts = new Map<number, number>();
	for (const r of ranks) counts.set(r, (counts.get(r) ?? 0) + 1);
	const groups = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
	const byGroup = groups.map(([r]) => r);
	const shape = groups.map(([, n]) => n).join('');

	let category: Category;
	let tiebreak: number[];
	if (straightHigh && flush) {
		category = straightHigh === 14 ? 'royalFlush' : 'straightFlush';
		tiebreak = [straightHigh];
	} else if (shape === '41') {
		category = 'fourOfAKind';
		tiebreak = byGroup;
	} else if (shape === '32') {
		category = 'fullHouse';
		tiebreak = byGroup;
	} else if (flush) {
		category = 'flush';
		tiebreak = ranks;
	} else if (straightHigh) {
		category = 'straight';
		tiebreak = [straightHigh];
	} else if (shape === '311') {
		category = 'threeOfAKind';
		tiebreak = byGroup;
	} else if (shape === '221') {
		category = 'twoPair';
		tiebreak = byGroup;
	} else if (shape === '2111') {
		category = 'pair';
		tiebreak = byGroup;
	} else {
		category = 'highCard';
		tiebreak = ranks;
	}
	return { category, score: [CATEGORIES.indexOf(category), ...tiebreak], cards: [...cards] };
}

export function compareScores(a: number[], b: number[]): number {
	for (let i = 0; i < Math.max(a.length, b.length); i++) {
		const d = (a[i] ?? 0) - (b[i] ?? 0);
		if (d !== 0) return d;
	}
	return 0;
}

export function bestHand(cards: Card[]): HandValue {
	if (cards.length < 5 || cards.length > 7) throw new Error('bestHand needs 5 to 7 cards');
	let best: HandValue | null = null;
	const n = cards.length;
	for (let a = 0; a < n; a++)
		for (let b = a + 1; b < n; b++)
			for (let c = b + 1; c < n; c++)
				for (let d = c + 1; d < n; d++)
					for (let e = d + 1; e < n; e++) {
						const v = evaluate5([cards[a]!, cards[b]!, cards[c]!, cards[d]!, cards[e]!]);
						if (!best || compareScores(v.score, best.score) > 0) best = v;
					}
	return best!;
}

const RANK_WORD: Record<number, [string, string]> = {
	2: ['two', 'twos'],
	3: ['three', 'threes'],
	4: ['four', 'fours'],
	5: ['five', 'fives'],
	6: ['six', 'sixes'],
	7: ['seven', 'sevens'],
	8: ['eight', 'eights'],
	9: ['nine', 'nines'],
	10: ['ten', 'tens'],
	11: ['jack', 'jacks'],
	12: ['queen', 'queens'],
	13: ['king', 'kings'],
	14: ['ace', 'aces']
};
const one = (r: number) => RANK_WORD[r]![0];
const many = (r: number) => RANK_WORD[r]![1];
const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);

export function describeHand(v: HandValue): string {
	const [, a = 0, b = 0] = v.score;
	switch (v.category) {
		case 'highCard':
			return `${cap(one(a))} high`;
		case 'pair':
			return `Pair of ${many(a)}`;
		case 'twoPair':
			return `${cap(many(a))} and ${many(b)}`;
		case 'threeOfAKind':
			return `Three ${many(a)}`;
		case 'straight':
			return `Straight, ${one(a)} high`;
		case 'flush':
			return `Flush, ${one(a)} high`;
		case 'fullHouse':
			return `${cap(many(a))} full of ${many(b)}`;
		case 'fourOfAKind':
			return `Four ${many(a)}`;
		case 'straightFlush':
			return `Straight flush, ${one(a)} high`;
		case 'royalFlush':
			return 'Royal flush';
	}
}

const NAMED_BY: Partial<Record<Category, number>> = {
	highCard: 1,
	pair: 1,
	twoPair: 2,
	threeOfAKind: 1,
	fourOfAKind: 1,
	flush: 1
};

export function describeShowdown(bests: Card[][]): string[] {
	const values = bests.map((b) => bestHand(b));
	const names = values.map(describeHand);
	return values.map((v, i) => {
		const shared = names.some((n, j) => j !== i && n === names[i]);
		const named = NAMED_BY[v.category];
		if (!shared || named === undefined) return names[i]!;
		const kickers = v.score.slice(1 + named);
		return `${names[i]}, ${kickers.map((r) => (r === 10 ? '10' : rankLabel(r))).join(' ')}`;
	});
}

/** Places for the showdown list: 1 for the best hand, tied hands share a place. */
export function rankShowdown(bests: Card[][]): number[] {
	const scores = bests.map((b) => bestHand(b).score);
	return scores.map((s) => 1 + scores.filter((o) => compareScores(o, s) > 0).length);
}

export function describeHolding(hole: Card[], board: Card[]): string | null {
	if (hole.length !== 2) return null;
	if (board.length >= 3) return describeHand(bestHand([...hole, ...board]));
	const [x, y] = hole.map(rankOf).sort((p, q) => q - p) as [number, number];
	return x === y ? `Pocket ${many(x)}` : `${cap(one(x))}-${one(y)}`;
}
