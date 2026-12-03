import { INTEREST_PERCENT, loanLimit, startingValue } from '../bank';
import { parseCard, type Card } from '../cards';
import { DEALER_NAME } from '../holdem/settings';
import { knockPenalty, PEEK_CARDS } from './settings';
import type { PeekSettings, Power } from './types';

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

export function peekSummary(s: PeekSettings): string[] {
	return [
		`Everyone starts with ${startingValue(s)} chips and antes ${s.ante} a round.`,
		`${PEEK_CARDS} cards face down each; you see two. Lowest total takes the pot.`,
		`Knock and lose: pay ${knockPenalty(s)} more.`
	];
}

export function peekRules(s: PeekSettings): { title: string; lines: string[] }[] {
	return [
		{
			title: 'HOW A ROUND GOES',
			lines: [
				`Everyone antes ${s.ante} and gets ${PEEK_CARDS} cards face down. You see your outside two once, at the deal: remember them.`,
				'Your turn: draw from the deck, or take the top of the pile. Swap it for one of yours (yours goes on the pile face up), or throw a card from the deck away.',
				'Or knock instead: everyone else has one more turn, then every card turns up.',
				`Lowest total takes the pot; a tie splits it. Knock without the lowest total and you pay ${knockPenalty(s)} more into it first. A knocker’s cards can’t be swapped.`
			]
		},
		{
			title: 'LOANS',
			lines: [
				`Out of chips? ${DEALER_NAME} lends up to ${loanLimit(s)} before a round, as often as you go broke.`,
				`Interest: ${INTEREST_PERCENT}% of what you owe each round you play. Half of each pot’s profit pays him back.`
			]
		}
	];
}
