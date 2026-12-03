/// <reference types="vite/client" />
import { convexTest } from 'convex-test';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { internal } from './_generated/api';
import type { Id } from './_generated/dataModel';
import schema from './schema';
import { PEEK_DEFAULTS } from '../lib/rules/peek/settings';
import type { PeekSeatView, PeekView } from '../lib/rules/peek/views';

const modules = import.meta.glob(['./**/*.*s', '!./**/*.test.*s']);
const build = { clientBuild: 1 };
const SEED = 'cd'.repeat(32);

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

async function startPeek(n = 3) {
	const t = convexTest(schema, modules);
	const users: Id<'users'>[] = [];
	for (let i = 0; i < n; i++)
		users.push(await t.mutation(internal.users.createForTest, { name: `P${i}` }));
	const { roomId, code } = await t.mutation(internal.rooms.createAsUser, {
		asUser: users[0]!,
		settings: { ...PEEK_DEFAULTS },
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
		(await t.query(internal.games.tableViewAsUser, { asUser: u, roomId }))!.view as PeekView;
	const seat = async (u: Id<'users'>) =>
		(await t.query(internal.games.mySeatAsUser, { asUser: u, roomId }))!.view as PeekSeatView;
	const act = async (u: Id<'users'>, intent: Record<string, unknown>) =>
		t.mutation(internal.games.actAsUser, {
			asUser: u,
			roomId,
			turnNo: (await view()).turnNo,
			intent: intent as never,
			...build
		});
	return { t, users, roomId, view, seat, act };
}

describe('Peek at the table', () => {
	it('deals a round: the table sees counts, each player only their own two', async () => {
		const { t, users, roomId, view, seat } = await startPeek(3);
		const v = await view();
		expect(v.game).toBe('peek');
		expect(v.handNo).toBe(1);
		expect(v.players.map((p) => p.count)).toEqual([4, 4, 4]);
		const tv = await t.query(internal.games.tableViewAsUser, { asUser: users[1]!, roomId });
		expect(JSON.stringify(tv)).not.toContain('glimpses');
		const mine = await seat(users[1]!);
		expect(mine.known).toEqual([true, false, false, true]);
		expect(mine.glimpses.every((g) => g.owner === users[1])).toBe(true);
		expect(mine.legal).toBe(null);
		expect((await seat(users[0]!)).legal?.draw).toBe(true);
	});

	it('a knock goes round once, then the lowest wins the round and everyone’s cards show', async () => {
		const { users, view, seat, act } = await startPeek(2);
		const first = (await view()).toAct as Id<'users'>;
		const other = users.find((u) => u !== first)!;
		await act(first, { kind: 'knock' });
		expect((await view()).toAct).toBe(other);
		await act(other, { kind: 'draw' });
		expect((await seat(other)).legal?.held).not.toBe(null);
		await act(other, { kind: 'place', slot: 1 });
		const v = await view();
		expect(v.phase).toBe('between');
		expect(v.lastRound?.hands).toHaveLength(2);
		const low = Math.min(...v.lastRound!.hands.map((h) => h.total));
		const winners = v.lastRound!.hands.filter((h) => h.total === low).map((h) => h.userId);
		expect(v.lastRound!.winners).toEqual(winners);
		expect(v.players.filter((p) => p.wins === 1).map((p) => p.userId)).toEqual(winners);
	});

	it('an end vote ends the game without recording chip results', async () => {
		const { t, users, roomId, act, view } = await startPeek(2);
		const first = (await view()).toAct as Id<'users'>;
		await act(first, { kind: 'knock' });
		await t.mutation(internal.votes.callAsUser, {
			asUser: users[0]!,
			roomId,
			type: 'end',
			target: null,
			...build
		});
		await t.mutation(internal.votes.castAsUser, { asUser: users[1]!, roomId, yes: true, ...build });
		const rows = await t.run((ctx) => ctx.db.query('results').collect());
		expect(rows).toHaveLength(0);
		expect((await view()).phase).toBe('ended');
	});
});
