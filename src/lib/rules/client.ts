/**
 * The only rules entry point the browser may import: types and display
 * helpers. The reducer itself (engine.ts) stays on the server.
 */
export type { Card } from './cards';
export { cardName, rankOf, suitOf, rankLabel } from './cards';
export { DENOMS, valueOf, countOf, type Chips } from './chips';
export { CATEGORY_NAMES, type Category } from './evaluator';
export { CODE_ALPHABET, CODE_LENGTH, isValidCode, normalizeCode } from './joinCode';
export type {
	GameEvent,
	Intent,
	Settings,
	SeatStatus,
	Phase,
	HandResult,
	PlayerResult,
	GameResults
} from './holdem/types';
export type { LegalActions } from './holdem/engine';
export type { PublicView, PublicPlayer, SeatView } from './holdem/views';
export type { Vote, VoteType } from './votes';
export { VOTE_MS, SKIP_WAIT_MS } from './votes';
export {
	DEALER_NAME,
	DEFAULT_SETTINGS,
	IDLE_END_MS,
	INTEREST_PERCENT,
	MAX_SEATS,
	NEXT_HAND_DELAY_MS,
	SHOWDOWN_DELAY_MS,
	nextHandDelay,
	loanCap,
	minBet,
	startingStack,
	validateSettings
} from './holdem/settings';
export {
	effectTier,
	rulesSummary,
	describeTray,
	type EffectTier,
	type TrayLabel
} from './holdem/presentation';
