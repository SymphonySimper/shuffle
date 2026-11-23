import { rankOf, suitOf, type Card } from './cards';

/** Hand categories, weakest first. Royal flush is a straight flush to the ace. */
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
	/** Category index then tie-break ranks; compare lexicographically. */
	score: number[];
	/** The five cards that make the hand. */
	cards: Card[];
}

function evaluate5(cards: Card[]): HandValue {
	const ranks = cards.map(rankOf).sort((a, b) => b - a);
	const flush = cards.every((c) => suitOf(c) === suitOf(cards[0]!));
	const unique = [...new Set(ranks)];
	let straightHigh = 0;
	if (unique.length === 5) {
		if (ranks[0]! - ranks[4]! === 4) straightHigh = ranks[0]!;
		else if (ranks.join() === '14,5,4,3,2') straightHigh = 5; // the wheel
	}
	const counts = new Map<number, number>();
	for (const r of ranks) counts.set(r, (counts.get(r) ?? 0) + 1);
	// Ranks grouped by count desc, then rank desc.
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
	// Royal and straight flush share a scale so a royal simply scores highest.
	const catIndex =
		category === 'royalFlush' ? CATEGORIES.indexOf('straightFlush') : CATEGORIES.indexOf(category);
	return { category, score: [catIndex, ...tiebreak], cards: [...cards] };
}

export function compareScores(a: number[], b: number[]): number {
	for (let i = 0; i < Math.max(a.length, b.length); i++) {
		const d = (a[i] ?? 0) - (b[i] ?? 0);
		if (d !== 0) return d;
	}
	return 0;
}

/** Best five-card hand from 5 to 7 cards, checking every combination. */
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
