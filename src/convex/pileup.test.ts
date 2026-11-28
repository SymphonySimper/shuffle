/// <reference types="vite/client" />
import { convexTest } from 'convex-test';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { internal } from './_generated/api';
import type { Id } from './_generated/dataModel';
import schema from './schema';
import { PILE_DEFAULTS } from '../lib/rules/pileup/settings';
import type { PileSeatView, PileView } from '../lib/rules/pileup/views';
import { DEAL_CLOCK_MS } from '../lib/rules/nextDeal';

const modules = import.meta.glob(['./**/*.*s', '!./**/*.test.*s']);
const build = { clientBuild: 1 };
const SEED = 'cd'.repeat(32);

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

async function startPile(n = 3) {
	const t = convexTest(schema, modules);
	const users: Id<'users'>[] = [];
	for (let i = 0; i < n; i++)
		users.push(await t.mutation(internal.users.createForTest, { name: `P${i}` }));
	const { roomId, code } = await t.mutation(internal.rooms.createAsUser, {
		asUser: users[0]!,
		settings: { ...PILE_DEFAULTS },
		locked: false,
		...build
	});
	await t.mutation(internal.rooms.storeSeed, { roomId, seed: SEED });
	for (let i = 1; i < n; i++) {
		await t.mutation(internal.rooms.joinAsUser, { asUser: users[i]!, code, ...build });
		await t.mutation(internal.rooms.takeSeatAsUser, {
			asUser: users[i]!,
			roomId,
			seat: i,
			...build
		});
		await t.mutation(internal.rooms.setReadyAsUser, {
			asUser: users[i]!,
			roomId,
			ready: true,
			...build
		});
	}
	await t.mutation(internal.rooms.startAsUser, { asUser: users[0]!, roomId, ...build });
	const view = async (u = users[0]!) =>
		(await t.query(internal.games.tableViewAsUser, { asUser: u, roomId }))!.view as PileView;
	const seat = async (u: Id<'users'>) =>
		(await t.query(internal.games.mySeatAsUser, { asUser: u, roomId }))!.view as PileSeatView;
	return { t, users, roomId, view, seat };
}

describe('Pile-Up at the table', () => {
	it('deals a round from the room seed; the table sees counts, each player their own hand', async () => {
		const { t, users, roomId, view, seat } = await startPile(3);
		const v = await view();
		expect(v.game).toBe('pileup');
		expect(v.roundNo).toBe(1);
		expect(v.players.map((p) => p.count)).toEqual([7, 7, 7]);
		const tv = await t.query(internal.games.tableViewAsUser, { asUser: users[1]!, roomId });
		expect(JSON.stringify(tv)).not.toContain('"hand"');
		const mine = await seat(users[1]!);
		expect(mine.hand).toHaveLength(7);
		expect(mine.legal).toBe(null);
		expect((await seat(users[0]!)).legal).not.toBe(null);
	});

	it('a move needs your turn and the turn it was made for', async () => {
		const { t, users, roomId, view, seat } = await startPile(2);
		const v = await view();
		const first = v.players.find((p) => p.userId === v.toAct)!.userId as Id<'users'>;
		const other = users.find((u) => u !== first)!;
		await expect(
			t.mutation(internal.games.actAsUser, {
				asUser: other,
				roomId,
				turnNo: v.turnNo,
				intent: { kind: 'draw' },
				...build
			})
		).rejects.toThrow();
		await expect(
			t.mutation(internal.games.actAsUser, {
				asUser: first,
				roomId,
				turnNo: v.turnNo - 1,
				intent: { kind: 'draw' },
				...build
			})
		).rejects.toThrow();
		const legal = (await seat(first)).legal!;
		const intent = legal.playable.length
			? {
					kind: 'play' as const,
					card: legal.playable[0]!,
					color: legal.needsColor.includes(legal.playable[0]!) ? ('red' as const) : undefined,
					target: legal.needsTarget.includes(legal.playable[0]!) ? (other as string) : undefined
				}
			: { kind: 'draw' as const };
		await t.mutation(internal.games.actAsUser, {
			asUser: first,
			roomId,
			turnNo: v.turnNo,
			intent,
			...build
		});
		expect((await view()).turnNo).toBeGreaterThan(v.turnNo);
	});

	it('leaving hands your cards back and play goes on', async () => {
		const { t, users, roomId, view } = await startPile(3);
		await t.mutation(internal.rooms.standUpAsUser, { asUser: users[2]!, roomId, ...build });
		const v = await view();
		expect(v.players.find((p) => p.userId === users[2])?.seat).toBe(null);
		expect(v.phase).toBe('playing');
		expect(v.players.filter((p) => p.seat !== null).map((p) => p.count)).toEqual([7, 7]);
	});

	it('the last player left wins the round; the next waits for NEXT ROUND, then the clock', async () => {
		const { t, users, roomId, view } = await startPile(2);
		await t.mutation(internal.rooms.standUpAsUser, { asUser: users[1]!, roomId, ...build });
		const v = await view();
		expect(v.phase).toBe('between');
		expect(v.lastRound?.winner).toBe(users[0]);
		await t.mutation(internal.rooms.takeSeatAsUser, {
			asUser: users[1]!,
			roomId,
			seat: 4,
			...build
		});
		vi.advanceTimersByTime(10 * 60_000);
		await t.finishInProgressScheduledFunctions();
		expect((await view()).roundNo, 'nobody ready: it waits').toBe(1);
		await t.mutation(internal.games.actAsUser, {
			asUser: users[0]!,
			roomId,
			intent: { kind: 'skip' },
			...build
		});
		vi.advanceTimersByTime(DEAL_CLOCK_MS + 500);
		await t.finishInProgressScheduledFunctions();
		expect((await view()).roundNo, 'half ready, and the clock ran out').toBe(2);
	});

	it('ending the game goes back to the lobby without touching anyone’s chips', async () => {
		const { t, users, roomId } = await startPile(2);
		await t.mutation(internal.votes.callAsUser, {
			asUser: users[0]!,
			roomId,
			type: 'end',
			target: null,
			...build
		});
		await t.mutation(internal.votes.castAsUser, { asUser: users[1]!, roomId, yes: true, ...build });
		const room = await t.query(internal.rooms.getAsUser, { asUser: users[0]!, roomId });
		expect(room?.room?.status).toBe('lobby');
		const results = await t.run((ctx) => ctx.db.query('results').collect());
		expect(results).toEqual([]);
	});
});
