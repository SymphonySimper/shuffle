/** Table votes, modelled on CS2's vote kick. Pure: the caller supplies time. */
export type VoteType = 'kick' | 'skip' | 'end' | 'lock' | 'unlock';
export type VoteStatus = 'open' | 'passed' | 'failed' | 'cancelled';

export const VOTE_MS = 60_000;
export const SKIP_WAIT_MS = 60_000;
export const CALLER_COOLDOWN_MS = 30_000;
export const REPEAT_COOLDOWN_MS = 3 * 60_000;

export interface Vote {
	type: VoteType;
	target: string | null;
	caller: string;
	/** Every seated player except the target, fixed when the vote opens. */
	voters: string[];
	yes: string[];
	no: string[];
	createdAt: number;
	expiresAt: number;
	/** For skip votes: the turn being skipped. */
	turnNo: number | null;
	status: VoteStatus;
	closedAt: number | null;
}

export interface VoteContext {
	roomStatus: 'lobby' | 'playing';
	locked: boolean;
	creatorPresent: boolean;
	seated: string[];
	toAct: string | null;
	turnNo: number;
	turnStartedAt: number;
	activeVote: Vote | null;
	recent: Vote[];
	now: number;
}

export function canCall(
	ctx: VoteContext,
	caller: string,
	type: VoteType,
	target: string | null
): string | null {
	if (!ctx.seated.includes(caller)) return 'NOT_SEATED';
	if (ctx.activeVote && ctx.activeVote.status === 'open') return 'VOTE_ACTIVE';
	const needsTarget = type === 'kick' || type === 'skip';
	if (needsTarget && (!target || !ctx.seated.includes(target) || target === caller))
		return 'BAD_TARGET';
	if (!needsTarget && target) return 'BAD_TARGET';
	if (type === 'skip') {
		if (ctx.roomStatus !== 'playing' || ctx.toAct !== target) return 'NOT_THEIR_TURN';
		if (ctx.now - ctx.turnStartedAt < SKIP_WAIT_MS) return 'TOO_SOON';
	}
	if (type === 'end' && ctx.roomStatus !== 'playing') return 'GAME_NOT_RUNNING';
	if (type === 'lock' && ctx.locked) return 'ALREADY_LOCKED';
	if (type === 'unlock' && !ctx.locked) return 'NOT_LOCKED';
	if ((type === 'lock' || type === 'unlock') && ctx.roomStatus === 'lobby' && ctx.creatorPresent)
		return 'CREATOR_DECIDES';
	for (const v of ctx.recent) {
		if (v.caller === caller && v.closedAt !== null && ctx.now - v.closedAt < CALLER_COOLDOWN_MS)
			return 'VOTE_COOLDOWN';
		if (
			v.status === 'failed' &&
			v.type === type &&
			v.target === target &&
			v.closedAt !== null &&
			ctx.now - v.closedAt < REPEAT_COOLDOWN_MS
		)
			return 'VOTE_COOLDOWN';
	}
	return null;
}

export function openVote(
	ctx: VoteContext,
	caller: string,
	type: VoteType,
	target: string | null
): Vote {
	const voters = ctx.seated.filter((id) => id !== target);
	return {
		type,
		target,
		caller,
		voters,
		yes: [caller],
		no: [],
		createdAt: ctx.now,
		expiresAt: ctx.now + VOTE_MS,
		turnNo: type === 'skip' ? ctx.turnNo : null,
		status: 'open',
		closedAt: null
	};
}

export function castVote(vote: Vote, voter: string, yes: boolean): Vote | string {
	if (vote.status !== 'open') return 'VOTE_CLOSED';
	if (!vote.voters.includes(voter)) return 'VOTE_NOT_ELIGIBLE';
	return {
		...vote,
		yes: yes ? [...new Set([...vote.yes, voter])] : vote.yes.filter((v) => v !== voter),
		no: yes ? vote.no.filter((v) => v !== voter) : [...new Set([...vote.no, voter])]
	};
}

/** Decide a vote. Early pass: yes is more than half the voters. At expiry: yes beats no with at least two yes votes (one when the caller is the only voter). */
export function outcome(vote: Vote, now: number): 'open' | 'passed' | 'failed' {
	if (vote.status !== 'open') return vote.status === 'passed' ? 'passed' : 'failed';
	const n = vote.voters.length;
	const yes = vote.yes.length;
	const no = vote.no.length;
	if (yes * 2 > n) return 'passed';
	// Fail early once even every undecided voter saying yes could not pass it at expiry.
	const maxYes = n - no;
	if (maxYes <= no || maxYes < Math.min(2, n)) return 'failed';
	if (now >= vote.expiresAt) return yes > no && yes >= Math.min(2, n) ? 'passed' : 'failed';
	return 'open';
}

export function close(vote: Vote, status: VoteStatus, now: number): Vote {
	return { ...vote, status, closedAt: now };
}
