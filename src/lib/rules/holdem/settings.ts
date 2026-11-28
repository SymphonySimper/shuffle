import {
	add,
	DEFAULT_STARTING_CHIPS,
	DENOMS,
	fromAmount,
	isValidAmount,
	valueOf,
	type Chips
} from '../chips';
import type { Settings } from './types';

export const DEALER_NAME = 'Telly';
export const MAX_SEATS = 8;
export const MIN_PLAYERS = 2;
/**
 * The next hand waits for everyone's NEXT HAND, for as long as it takes. Once
 * half the table is ready, the rest get this long before it is dealt anyway.
 */
export const DEAL_CLOCK_MS = 60_000;
export const IDLE_END_MS = 2 * 60 * 60 * 1000;
export const INTEREST_PERCENT = 2;
/** How long the next deal waits for a broke player to answer Telly's loan offer. */
export const LOAN_OFFER_MS = 60_000;

export const DEFAULT_SETTINGS: Settings = {
	startingChips: DEFAULT_STARTING_CHIPS,
	ante: 5,
	blinds: null,
	showAll: true,
	skipPreflop: true
};

export const startingStack = (s: Settings): number => valueOf(s.startingChips);

/** The host picks only how much everyone starts with. */
export const START_MIN = 50;
export const START_MAX = 2000;

/** An even mix of every chip for a starting amount, topped up with the fewest chips. */
export function startingChipsFor(amount: number): Chips {
	const set = DENOMS.reduce((a, d) => a + d, 0);
	const each = Math.floor(amount / set);
	return add(DENOMS.map(() => each) as Chips, fromAmount(amount - each * set));
}
export const minBet = (s: Settings): number => (s.blinds ? s.blinds.big : 5);
export const loanCap = (s: Settings): number => startingStack(s);

export function validateSettings(s: Settings): string | null {
	const counts: Chips = s.startingChips;
	if (counts.length !== 4 || counts.some((n) => !Number.isInteger(n) || n < 0 || n > 40))
		return 'BAD_STARTING_CHIPS';
	if (startingStack(s) < 50) return 'BAD_STARTING_CHIPS';
	if (!isValidAmount(s.ante) || s.ante > 50) return 'BAD_ANTE';
	if (s.blinds) {
		const { small, big } = s.blinds;
		if (!isValidAmount(small) || !isValidAmount(big) || small <= 0 || big < small || big > 100)
			return 'BAD_BLINDS';
	}
	if (s.ante === 0 && !s.blinds) return 'NO_FORCED_BET';
	if (s.showAll !== undefined && typeof s.showAll !== 'boolean') return 'BAD_SHOW_ALL';
	if (s.skipPreflop !== undefined && typeof s.skipPreflop !== 'boolean') return 'BAD_SKIP_PREFLOP';
	return null;
}
