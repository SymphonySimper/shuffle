export type Card = number;

export const SUITS = ['c', 'd', 'h', 's'] as const;
export type Suit = (typeof SUITS)[number];

export const rankOf = (card: Card): number => (card % 13) + 2;
export const suitOf = (card: Card): Suit => SUITS[Math.floor(card / 13)]!;
export const makeCard = (rank: number, suit: Suit): Card => SUITS.indexOf(suit) * 13 + (rank - 2);

const RANK_LABELS: Record<number, string> = { 10: 'T', 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
export const rankLabel = (rank: number): string => RANK_LABELS[rank] ?? String(rank);

export const cardName = (card: Card): string => `${rankLabel(rankOf(card))}${suitOf(card)}`;

export function parseCard(name: string): Card {
	const suit = name.slice(-1) as Suit;
	const r = name.slice(0, -1).toUpperCase();
	const byLabel: Record<string, number> = { T: 10, '10': 10, J: 11, Q: 12, K: 13, A: 14 };
	const rank = byLabel[r] ?? Number(r);
	if (!SUITS.includes(suit) || !(rank >= 2 && rank <= 14)) throw new Error(`bad card ${name}`);
	return makeCard(rank, suit);
}

export const parseCards = (names: string): Card[] => names.trim().split(/\s+/).map(parseCard);

export const fullDeck = (): Card[] => Array.from({ length: 52 }, (_, i) => i);
