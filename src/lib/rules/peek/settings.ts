import { rankOf, suitOf, type Card } from '../cards';
import type { PeekSettings, Power } from './types';

export const PEEK_CARDS = 4;
/** the two of your four you see at the deal: the outside ones */
export const OPENING_SLOTS = [0, 3];

export const PEEK_DEFAULTS: PeekSettings = { game: 'peek' };

const isRed = (c: Card) => suitOf(c) === 'h' || suitOf(c) === 'd';

/** Ace 1, numbers as shown, J Q and black K 10, red K 0. */
export function pointsOf(c: Card): number {
	const r = rankOf(c);
	if (r === 14) return 1;
	if (r === 13) return isRed(c) ? 0 : 10;
	return Math.min(r, 10);
}

/** 7-8 look at one of yours, 9-10 one of theirs, J-Q swap blind, black K look then swap. */
export function powerOf(c: Card): Power | null {
	const r = rankOf(c);
	if (r === 7 || r === 8) return 'lookMine';
	if (r === 9 || r === 10) return 'lookTheirs';
	if (r === 11 || r === 12) return 'swap';
	if (r === 13 && !isRed(c)) return 'lookSwap';
	return null;
}

export const totalOf = (cards: Card[]) => cards.reduce((a, c) => a + pointsOf(c), 0);

export const validatePeekSettings = (s: PeekSettings): string | null =>
	s.game === 'peek' ? null : 'BAD_GAME';
