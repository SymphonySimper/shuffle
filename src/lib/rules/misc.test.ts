import { describe, expect, it } from 'vitest';
import { deriveDeck } from './deck';
import { CODE_ALPHABET, isValidCode, normalizeCode, randomCode } from './joinCode';
import { canCall, castVote, openVote, outcome, VOTE_MS, type VoteContext } from './votes';

const SEED = 'a'.repeat(64);

describe('deriveDeck', () => {
	it('is a permutation of 52 cards', () => {
		const d = deriveDeck(SEED, 1, 1);
		expect(new Set(d).size).toBe(52);
		expect(Math.min(...d)).toBe(0);
		expect(Math.max(...d)).toBe(51);
	});
	it('is deterministic for the same inputs and differs between hands', () => {
		expect(deriveDeck(SEED, 1, 1)).toEqual(deriveDeck(SEED, 1, 1));
		expect(deriveDeck(SEED, 1, 2)).not.toEqual(deriveDeck(SEED, 1, 1));
		expect(deriveDeck('b'.repeat(64), 1, 1)).not.toEqual(deriveDeck(SEED, 1, 1));
	});
	it('rejects a malformed seed', () => {
		expect(() => deriveDeck('xyz', 1, 1)).toThrow();
	});
	it('spreads the top card roughly evenly', () => {
		const counts = new Array(52).fill(0);
		for (let h = 0; h < 5200; h++) counts[deriveDeck(SEED, 1, h)[0]!]++;
		// Expect 100 per card; allow wide bounds.
		expect(Math.min(...counts)).toBeGreaterThan(55);
		expect(Math.max(...counts)).toBeLessThan(150);
	});
});

describe('join codes', () => {
	it('uses 30 characters without look-alikes', () => {
		expect(CODE_ALPHABET.length).toBe(30);
		for (const ch of '01OILU') expect(CODE_ALPHABET).not.toContain(ch);
	});
	it('normalizes and validates', () => {
		expect(normalizeCode(' ab-c d7 ')).toBe('ABCD7');
		expect(isValidCode('ABCD7')).toBe(true);
		expect(isValidCode('ABCD0')).toBe(false);
		expect(isValidCode('ABC')).toBe(false);
	});
	it('generates valid codes', () => {
		let i = 0;
		expect(isValidCode(randomCode((n) => i++ % n))).toBe(true);
	});
});

describe('votes', () => {
	const ctx = (over: Partial<VoteContext> = {}): VoteContext => ({
		roomStatus: 'playing',
		locked: false,
		creatorPresent: true,
		seated: ['a', 'b', 'c', 'd'],
		toAct: 'd',
		turnNo: 7,
		turnStartedAt: 0,
		activeVote: null,
		recent: [],
		now: 100_000,
		...over
	});

	it('voters are everyone seated except the target; caller votes yes', () => {
		const v = openVote(ctx(), 'a', 'kick', 'd');
		expect(v.voters).toEqual(['a', 'b', 'c']);
		expect(v.yes).toEqual(['a']);
	});

	it('passes early on a majority of voters', () => {
		let v = openVote(ctx(), 'a', 'kick', 'd');
		expect(outcome(v, 1)).toBe('open');
		v = castVote(v, 'b', true) as typeof v;
		expect(outcome(v, 1)).toBe('passed');
	});

	it('one absent-minded caller cannot pass a vote alone at expiry', () => {
		const v = openVote(ctx(), 'a', 'end', null);
		expect(outcome(v, v.expiresAt)).toBe('failed');
	});

	it('at expiry two yes beat one no; a tie fails', () => {
		const big = ctx({ seated: ['a', 'b', 'c', 'd', 'e', 'f', 'g'] });
		let v = openVote(big, 'a', 'kick', 'g');
		v = castVote(v, 'b', true) as typeof v;
		v = castVote(v, 'c', false) as typeof v;
		expect(outcome(v, v.createdAt + 1)).toBe('open');
		expect(outcome(v, v.expiresAt)).toBe('passed');
		v = castVote(v, 'd', false) as typeof v;
		expect(outcome(v, v.expiresAt)).toBe('failed');
	});

	it('fails early when it can no longer pass', () => {
		let v = openVote(ctx(), 'a', 'kick', 'd');
		v = castVote(v, 'b', false) as typeof v;
		v = castVote(v, 'c', false) as typeof v;
		expect(outcome(v, 1)).toBe('failed');
	});

	it('heads-up: the only voter decides', () => {
		const v = openVote(ctx({ seated: ['a', 'b'], toAct: 'b' }), 'a', 'kick', 'b');
		expect(outcome(v, 1)).toBe('passed');
	});

	it('skip needs the target to be on a turn that has waited 60 seconds', () => {
		expect(canCall(ctx({ now: 30_000 }), 'a', 'skip', 'd')).toBe('TOO_SOON');
		expect(canCall(ctx(), 'a', 'skip', 'c')).toBe('NOT_THEIR_TURN');
		expect(canCall(ctx(), 'a', 'skip', 'd')).toBeNull();
	});

	it('enforces cooldowns and one vote at a time', () => {
		const prev = {
			...openVote(ctx(), 'a', 'kick', 'd'),
			status: 'failed' as const,
			closedAt: 90_000
		};
		expect(canCall(ctx({ recent: [prev] }), 'a', 'end', null)).toBe('VOTE_COOLDOWN');
		expect(canCall(ctx({ recent: [prev] }), 'b', 'kick', 'd')).toBe('VOTE_COOLDOWN');
		expect(canCall(ctx({ recent: [prev], now: 90_000 + 4 * 60_000 }), 'b', 'kick', 'd')).toBeNull();
		expect(canCall(ctx({ activeVote: openVote(ctx(), 'b', 'end', null) }), 'a', 'end', null)).toBe(
			'VOTE_ACTIVE'
		);
	});

	it('lobby lock is the creator’s call while they are present', () => {
		expect(canCall(ctx({ roomStatus: 'lobby' }), 'a', 'lock', null)).toBe('CREATOR_DECIDES');
		expect(
			canCall(ctx({ roomStatus: 'lobby', creatorPresent: false }), 'a', 'lock', null)
		).toBeNull();
	});

	it('only voters can vote', () => {
		const v = openVote(ctx(), 'a', 'kick', 'd');
		expect(castVote(v, 'd', true)).toBe('VOTE_NOT_ELIGIBLE');
		expect(VOTE_MS).toBe(60_000);
	});
});
