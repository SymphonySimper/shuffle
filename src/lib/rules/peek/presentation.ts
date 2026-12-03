import { parseCard, rankOf, suitOf, type Card } from '../cards';
import { PEEK_CARDS } from './settings';
import type { Power } from './types';

/** One row of the card guide: which cards, what they're called, what they do. */
export interface PeekGuideRow {
	cards: Card[];
	name: string;
	line: string;
}

const cards = (names: string) => names.split(' ').map(parseCard);

export function peekGuide(): { title: string; rows: PeekGuideRow[] }[] {
	return [
		{
			title: 'THROWN STRAIGHT FROM THE DECK',
			rows: [
				{ cards: cards('7h 8c'), name: '7, 8', line: 'Look at one of yours.' },
				{ cards: cards('9s Td'), name: '9, 10', line: 'Look at one of someone else’s.' },
				{
					cards: cards('Jc Qh'),
					name: 'Jack, Queen',
					line: 'Swap one of yours with one of theirs, without looking.'
				},
				{
					cards: cards('Ks'),
					name: 'Black King',
					line: 'Look at one of theirs, then swap it for one of yours if you like.'
				}
			]
		},
		{
			title: 'WHAT THEY COUNT',
			rows: [
				{ cards: cards('Kh Kd'), name: 'Red King 0', line: 'The best card in the deck.' },
				{ cards: cards('Ad 5c'), name: 'Ace 1, 2 to 10', line: 'What they say.' },
				{ cards: cards('Js Qd Kc'), name: 'J, Q, black K 10', line: 'Get rid of them.' }
			]
		}
	];
}

export const POWER_HINT: Record<Power, string> = {
	lookMine: 'TAP ONE OF YOURS TO LOOK',
	lookTheirs: 'TAP ONE OF THEIRS TO LOOK',
	swap: 'TAP ONE OF YOURS, THEN ONE OF THEIRS',
	lookSwap: 'TAP ONE OF THEIRS TO LOOK'
};

const RANK_WORDS: Record<number, string> = { 11: 'JACK', 12: 'QUEEN', 13: 'KING', 14: 'ACE' };
const SUIT_WORDS = { c: 'CLUBS', d: 'DIAMONDS', h: 'HEARTS', s: 'SPADES' } as const;
/** A card said out loud: QUEEN OF HEARTS. */
export const spokenCard = (card: Card): string =>
	`${RANK_WORDS[rankOf(card)] ?? rankOf(card)} OF ${SUIT_WORDS[suitOf(card)]}`;

export function peekSummary(): string[] {
	return [
		`${PEEK_CARDS} cards face down each; you see two.`,
		'Lowest total wins the round. Most rounds won wins the game.'
	];
}

export function peekRules(): { title: string; lines: string[] }[] {
	return [
		{
			title: 'HOW A ROUND GOES',
			lines: [
				`Everyone gets ${PEEK_CARDS} cards face down. You see your outside two once, at the deal: remember them.`,
				'Your turn: draw from the deck, or take the top of the pile. Swap it for one of yours (yours goes on the pile face up), or throw a card from the deck away.',
				'Or knock instead: everyone else has one more turn, then every card turns up.',
				'Lowest total wins the round; on a tie, everyone on it wins. A knocker’s cards can’t be swapped.'
			]
		},
		{
			title: 'THE GAME',
			lines: [
				'Each round won counts one. Whoever has won the most rounds when the game ends wins it.'
			]
		}
	];
}
