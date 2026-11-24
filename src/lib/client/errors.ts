import { ConvexError } from 'convex/values';
import { DEALER_NAME } from '#lib/rules/client.ts';

const MESSAGES: Record<string, string> = {
	NOT_SIGNED_IN: 'Sign in first.',
	NOT_A_MEMBER: 'You are not at this table.',
	ROOM_NOT_FOUND: 'No table with that code.',
	ROOM_LOCKED: 'The bouncers say this table is locked.',
	INVALID_CODE: 'Codes are 5 letters and numbers.',
	RATE_LIMITED: 'Easy there. Try again in a moment.',
	SEAT_TAKEN: 'Someone just took that seat.',
	KICKED: 'You were voted out of this game.',
	NOT_YOUR_TURN: 'Not your turn yet.',
	STALE_STATE: 'The table moved on. Try again.',
	ILLEGAL_ACTION: "You can't do that right now.",
	BELOW_MIN_BET: 'That bet is too small.',
	BELOW_MIN_RAISE: 'That raise is too small.',
	INSUFFICIENT_CHIPS: "You don't have that many chips.",
	CHIPS_MISMATCH: "Those chips don't cover it.",
	LOAN_NOT_ALLOWED: 'Loans only between hands, when you are broke.',
	LOAN_OVER_CAP: `${DEALER_NAME} will not lend you that much.`,
	VOTE_ACTIVE: 'A vote is already running.',
	VOTE_COOLDOWN: 'Wait a bit before calling another vote.',
	TOO_SOON: 'Give them 60 seconds before voting to skip.',
	NOT_THEIR_TURN: 'They are not the one holding things up.',
	CREATOR_DECIDES: 'The table owner locks the lobby.',
	VOTE_NOT_ELIGIBLE: "You can't vote on this one.",
	VOTE_CLOSED: 'That vote is over.',
	GAME_NOT_RUNNING: 'No game is running.',
	GAME_RUNNING: 'A game is already running.',
	SEED_NOT_READY: `${DEALER_NAME} is still unwrapping the cards. One moment.`,
	CLIENT_OUTDATED: 'A new version is out.'
};

export function errorCode(e: unknown): string | null {
	if (e instanceof ConvexError && typeof e.data === 'object' && e.data && 'code' in e.data)
		return String((e.data as { code: unknown }).code);
	return null;
}

/** The extra fields a failure carries beside its code (for example IN_ANOTHER_TABLE's table). */
export function errorData(e: unknown): Record<string, unknown> {
	return e instanceof ConvexError && typeof e.data === 'object' && e.data
		? (e.data as Record<string, unknown>)
		: {};
}

/** Any unknown failure is shown as the dealer being on break (it covers the free-plan cap too). */
export function errorMessage(e: unknown): string {
	const code = errorCode(e);
	return (code && MESSAGES[code]) ?? `${DEALER_NAME} is on break. Try again in a bit.`;
}
