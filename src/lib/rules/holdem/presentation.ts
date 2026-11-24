/** Display helpers that are safe for the browser: rules text, effect tiers, tray labels. */
import { CATEGORY_NAMES, type Category } from '../evaluator';
import {
	DEALER_NAME,
	IDLE_END_MS,
	INTEREST_PERCENT,
	loanCap,
	minBet,
	startingStack
} from './settings';
import type { GameEvent, Settings } from './types';
import type { LegalActions } from './engine';

export type EffectTier = 'none' | 'flourish' | 'moment' | 'takeover';

const MOMENT_CATEGORIES: Category[] = [
	'twoPair',
	'threeOfAKind',
	'straight',
	'flush',
	'fullHouse',
	'fourOfAKind'
];
const TAKEOVER_CATEGORIES: Category[] = ['straightFlush', 'royalFlush'];

/** How big a moment an event is. The effects layer maps tiers to animations. */
export function effectTier(e: GameEvent): EffectTier {
	switch (e.t) {
		case 'act':
			if (e.allIn) return 'moment';
			return e.kind === 'fold' || e.kind === 'check' || e.kind === 'call' ? 'flourish' : 'none';
		case 'win':
			if (!e.category) return 'flourish';
			if (TAKEOVER_CATEGORIES.includes(e.category)) return 'takeover';
			if (MOMENT_CATEGORIES.includes(e.category)) return 'moment';
			return 'flourish';
		case 'loan':
		case 'bust':
			return 'moment';
		case 'pocket':
		case 'repay':
		case 'interest':
			return 'flourish';
		default:
			return 'none';
	}
}

export interface RulesSection {
	title: string;
	lines: string[];
}

export function rulesSummary(s: Settings): RulesSection[] {
	const forced = [
		s.ante > 0 ? `Everyone dealt in puts in an ante of ${s.ante}.` : 'No ante.',
		s.blinds
			? `Blinds ${s.blinds.small} and ${s.blinds.big}: the two players after the button post them before cards.`
			: 'No blinds.'
	];
	return [
		{
			title: 'Hands, best first',
			lines: [
				'royalFlush',
				'straightFlush',
				'fourOfAKind',
				'fullHouse',
				'flush',
				'straight',
				'threeOfAKind',
				'twoPair',
				'pair',
				'highCard'
			].map((c) => CATEGORY_NAMES[c as Category])
		},
		{
			title: 'How a hand goes',
			lines: [
				'You get two cards only you can see.',
				'Bet, then three shared cards (the flop), bet, one more (the turn), bet, one more (the river), bet.',
				'Best five cards from your two plus the five shared ones wins.',
				'Fold to give up the hand. Check to pass without betting. Call to match. Raise to bet more.'
			]
		},
		{
			title: 'This table',
			lines: [
				`Everyone starts with ${startingStack(s)} chips.`,
				...forced,
				`Smallest bet: ${minBet(s)}. A raise must be at least as big as the last bet or raise.`
			]
		},
		{
			title: 'Loans',
			lines: [
				`Out of chips? Borrow from ${DEALER_NAME}, the dealer, between hands, up to ${loanCap(s)} owed at once.`,
				`Interest: ${INTEREST_PERCENT}% of what you owe each hand you play, charged in 5s.`,
				`Half of the profit from every pot you win goes back to ${DEALER_NAME} until you are clear.`,
				'Debt left at the end of the game counts against your result.'
			]
		},
		{
			title: 'Votes',
			lines: [
				'Anyone seated can call a vote to skip a player who has waited 60 seconds, kick someone, end the game, or lock the door.',
				'It passes once more than half the other seated players say yes, or after 60 seconds if yes beats no with at least two yes votes.',
				`The game ends by itself after ${IDLE_END_MS / 3_600_000} hours with no play.`
			]
		}
	];
}

export type TrayLabel =
	| { kind: 'empty' }
	| { kind: 'needMore'; amount: number }
	| { kind: 'check' }
	| { kind: 'bet'; amount: number; allowed: boolean; reason?: string }
	| { kind: 'call'; amount: number }
	| {
			kind: 'callOrRaise';
			call: number;
			change: number;
			raiseTo: number;
			raiseAllowed: boolean;
			reason?: string;
	  }
	| { kind: 'allIn'; amount: number };

/** Label the staging tray. Display only: the server re-checks every move. */
export function describeTray(tossed: number, legal: LegalActions, streetBet: number): TrayLabel {
	if (tossed === 0) return legal.canCheck ? { kind: 'check' } : { kind: 'empty' };
	if (tossed === legal.stack) return { kind: 'allIn', amount: tossed };
	if (legal.canCheck) {
		const allowed = streetBet + tossed >= legal.minTo;
		return allowed
			? { kind: 'bet', amount: streetBet + tossed, allowed }
			: {
					kind: 'bet',
					amount: streetBet + tossed,
					allowed,
					reason: `Minimum bet is ${legal.minTo}`
				};
	}
	if (tossed < legal.toCall) return { kind: 'needMore', amount: legal.toCall - tossed };
	if (tossed === legal.toCall) return { kind: 'call', amount: legal.toCall };
	const raiseTo = streetBet + tossed;
	const raiseAllowed = legal.canRaise && raiseTo >= legal.minTo;
	return {
		kind: 'callOrRaise',
		call: legal.toCall,
		change: tossed - legal.toCall,
		raiseTo,
		raiseAllowed,
		reason: raiseAllowed ? undefined : `Minimum raise is to ${legal.minTo}`
	};
}
