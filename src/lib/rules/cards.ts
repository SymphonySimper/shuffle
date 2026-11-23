/**
 * Cards are integers 0..51: `suit * 13 + (rank - 2)`.
 * Suits: 0 clubs, 1 diamonds, 2 hearts, 3 spades. Ranks 2..14 (14 = ace).
 */
export type Card = number;

export const SUITS = ['c', 'd', 'h', 's'] as const;
export type Suit = (typeof SUITS)[number];

export const rankOf = (card: Card): number => (card % 13) + 2;
export const suitOf = (card: Card): Suit => SUITS[Math.floor(card / 13)]!;
export const makeCard = (rank: number, suit: Suit): Card => SUITS.indexOf(suit) * 13 + (rank - 2);

const RANK_LABELS: Record<number, string> = { 10: 'T', 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
export const rankLabel = (rank: number): string => RANK_LABELS[rank] ?? String(rank);

/** Short name such as "As", "Td", "7h". */
export const cardName = (card: Card): string => `${rankLabel(rankOf(card))}${suitOf(card)}`;

/** Parse a short name such as "As" or "10h". Used by tests and fixtures. */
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
