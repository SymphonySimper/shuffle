import { DEFAULT_STARTING_CHIPS, isValidAmount, valueOf, type Chips } from '../chips';
import type { Settings } from './types';

/** The dealer's name: the walnut TV that runs every table. */
export const DEALER_NAME = 'Telly';
export const MAX_SEATS = 8;
export const MIN_PLAYERS = 2;
/** Pause before the next hand after everyone else folded. */
export const NEXT_HAND_DELAY_MS = 6_000;
/** Longer after a showdown, so everyone can read the hands. */
export const SHOWDOWN_DELAY_MS = 12_000;
/** How long the table waits before dealing again after this hand. */
export const nextHandDelay = (lastHand: { uncontested: boolean } | null): number =>
	lastHand && !lastHand.uncontested ? SHOWDOWN_DELAY_MS : NEXT_HAND_DELAY_MS;
export const IDLE_END_MS = 2 * 60 * 60 * 1000;
/** Interest per dealt hand, in percent of the debt. */
export const INTEREST_PERCENT = 2;

export const DEFAULT_SETTINGS: Settings = {
	startingChips: DEFAULT_STARTING_CHIPS,
	ante: 5,
	blinds: null
};

export const startingStack = (s: Settings): number => valueOf(s.startingChips);
export const minBet = (s: Settings): number => (s.blinds ? s.blinds.big : 5);
/** Outstanding debt a player may hold: one starting stack. */
export const loanCap = (s: Settings): number => startingStack(s);

/** Returns an error code, or null if the settings are valid. */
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
	return null;
}
