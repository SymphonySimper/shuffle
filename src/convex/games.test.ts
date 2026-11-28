/// <reference types="vite/client" />
import { convexTest } from 'convex-test';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { internal } from './_generated/api';
import type { Id } from './_generated/dataModel';
import schema from './schema';
import { DEFAULT_SETTINGS, DEAL_CLOCK_MS, LOAN_OFFER_MS } from '../lib/rules/holdem/settings';
import { LOBBY_TTL_MS } from './maintenance';

const modules = import.meta.glob(['./**/*.*s', '!./**/*.test.*s']);
const build = { clientBuild: 1 };
const SEED = 'ab'.repeat(32);

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

async function setup(n = 3) {
	const t = convexTest(schema, modules);
	const users: Id<'users'>[] = [];
	for (let i = 0; i < n; i++)
		users.push(await t.mutation(internal.users.createForTest, { name: `P${i}` }));
	const { roomId, code } = await t.mutation(internal.rooms.createAsUser, {
		asUser: users[0]!,
		settings: { ...DEFAULT_SETTINGS, startingChips: [...DEFAULT_SETTINGS.startingChips] },
		locked: false,
		...build
	});
	await t.mutation(internal.rooms.storeSeed, { roomId, seed: SEED });
	for (let i = 1; i < n; i++)
		await t.mutation(internal.rooms.joinAsUser, { asUser: users[i]!, code, ...build });
	return { t, users, roomId, code };
}

async function readyUp(s: Awaited<ReturnType<typeof setup>>) {
	for (const u of s.users.slice(1))
		await s.t.mutation(internal.rooms.setReadyAsUser, {
			asUser: u,
			roomId: s.roomId,
			ready: true,
			...build
		});
}

async function startGame(n = 3) {
	const s = await setup(n);
	await readyUp(s);
	await s.t.mutation(internal.rooms.startAsUser, {
		asUser: s.users[0]!,
		roomId: s.roomId,
		...build
	});
	return s;
}

const statusOf = async (s: Awaited<ReturnType<typeof setup>>) =>
	(await s.t.query(internal.rooms.getAsUser, { asUser: s.users[0]!, roomId: s.roomId }))!.room!
		.status;

describe('rooms', () => {
	it('the host deals once everyone seated is ready', async () => {
		const { t, users, roomId } = await startGame(3);
		const room = await t.query(internal.rooms.getAsUser, { asUser: users[0]!, roomId });
		expect(room?.room?.status).toBe('playing');
		const tv = await t.query(internal.games.tableViewAsUser, { asUser: users[1]!, roomId });
		expect(tv?.view.handNo).toBe(1);
		expect(tv?.view.potValue).toBe(15);
	});

	it('everyone being ready does not start the game; only the host does', async () => {
		const s = await setup(3);
		await readyUp(s);
		await s.t.mutation(internal.rooms.setReadyAsUser, {
			asUser: s.users[0]!,
			roomId: s.roomId,
			ready: true,
			...build
		});
		expect(await statusOf(s)).toBe('lobby');
		await expect(
			s.t.mutation(internal.rooms.startAsUser, { asUser: s.users[1]!, roomId: s.roomId, ...build })
		).rejects.toThrow(/NOT_CREATOR/);
		expect(await statusOf(s)).toBe('lobby');
	});

	it('the host waits for everyone seated to be ready, and for a second player', async () => {
		const s = await setup(3);
		await s.t.mutation(internal.rooms.setReadyAsUser, {
			asUser: s.users[1]!,
			roomId: s.roomId,
			ready: true,
			...build
		});
		const start = () =>
			s.t.mutation(internal.rooms.startAsUser, { asUser: s.users[0]!, roomId: s.roomId, ...build });
		await expect(start()).rejects.toThrow(/NOT_ALL_READY/);
		const alone = await setup(1);
		await expect(
			alone.t.mutation(internal.rooms.startAsUser, {
				asUser: alone.users[0]!,
				roomId: alone.roomId,
				...build
			})
		).rejects.toThrow(/NEED_PLAYERS/);
	});

	it('joining before the game sits you down, not ready; SIT OUT stands you up to watch', async () => {
		const s = await setup(3);
		const room = await s.t.query(internal.rooms.getAsUser, {
			asUser: s.users[2]!,
			roomId: s.roomId
		});
		expect(room!.members!.map((m) => m.seat)).toEqual([0, 1, 2]);
		expect(room!.me).toMatchObject({ seat: 2, ready: false });
		await s.t.mutation(internal.rooms.standUpAsUser, {
			asUser: s.users[2]!,
			roomId: s.roomId,
			...build
		});
		const late = await s.t.mutation(internal.users.createForTest, { name: 'Late' });
		await s.t.mutation(internal.rooms.joinAsUser, { asUser: late, code: s.code, ...build });
		const after = await s.t.query(internal.rooms.getAsUser, { asUser: late, roomId: s.roomId });
		expect(after!.me!.seat, 'the free seat').toBe(2);
		expect(after!.members!.find((m) => m.userId === s.users[2])!.seat).toBeNull();
	});

	it('joining a game already running only watches', async () => {
		const s = await startGame(2);
		const late = await s.t.mutation(internal.users.createForTest, { name: 'Late' });
		await s.t.mutation(internal.rooms.joinAsUser, { asUser: late, code: s.code, ...build });
		const room = await s.t.query(internal.rooms.getAsUser, { asUser: late, roomId: s.roomId });
		expect(room!.me!.seat).toBeNull();
	});

	it('only the host shows every hand, and a running game takes it from the next showdown', async () => {
		const s = await startGame(2);
		const flip = (asUser: Id<'users'>, showAll: boolean) =>
			s.t.mutation(internal.rooms.setShowAllAsUser, {
				asUser,
				roomId: s.roomId,
				showAll,
				...build
			});
		await expect(flip(s.users[1]!, true)).rejects.toThrow(/NOT_CREATOR/);
		await flip(s.users[0]!, true);
		const room = await s.t.query(internal.rooms.getAsUser, {
			asUser: s.users[1]!,
			roomId: s.roomId
		});
		expect(room!.room!.settings).toMatchObject({ showAll: true });
		const view = async () =>
			(await s.t.query(internal.games.tableViewAsUser, { asUser: s.users[0]!, roomId: s.roomId }))!
				.view;
		expect((await view()).settings.showAll).toBe(true);
		const v = await view();
		await s.t.mutation(internal.games.actAsUser, {
			asUser: v.toAct as Id<'users'>,
			roomId: s.roomId,
			turnNo: v.turnNo,
			intent: { kind: 'fold' },
			...build
		});
		const end = await view();
		expect(end.phase).toBe('between');
		expect(end.lastHand.uncontested).toBe(true);
		expect(end.lastHand.revealed.map((r: { userId: string }) => r.userId).sort()).toEqual(
			[...s.users].sort()
		);
	});

	it('when the host leaves, the next one to have joined becomes host', async () => {
		const s = await setup(3);
		await s.t.mutation(internal.rooms.leaveRoomAsUser, {
			asUser: s.users[0]!,
			roomId: s.roomId,
			...build
		});
		const room = await s.t.query(internal.rooms.getAsUser, {
			asUser: s.users[1]!,
			roomId: s.roomId
		});
		expect(room!.room!.creatorId).toBe(s.users[1]);
		expect(room!.me!.isCreator).toBe(true);
	});

	it('asks for the shuffle seed again when it never arrived', async () => {
		const t = convexTest(schema, modules);
		const u = await t.mutation(internal.users.createForTest, { name: 'A' });
		const { roomId, code } = await t.mutation(internal.rooms.createAsUser, {
			asUser: u,
			settings: { ...DEFAULT_SETTINGS, startingChips: [...DEFAULT_SETTINGS.startingChips] },
			locked: false,
			...build
		});
		await t.run(async (ctx) => {
			for (const j of await ctx.db.system.query('_scheduled_functions').collect())
				await ctx.scheduler.cancel(j._id);
		});
		await t.mutation(internal.rooms.joinAsUser, { asUser: u, code, ...build });
		const pending = await t.run(async (ctx) =>
			(await ctx.db.system.query('_scheduled_functions').collect()).filter(
				(j) => j.name.includes('seed') && j.state.kind === 'pending'
			)
		);
		expect(pending).toHaveLength(1);
		expect(roomId).toBeTruthy();
	});
	it('a locked room turns away newcomers but lets members back in', async () => {
		const { t, users, roomId, code } = await setup(2);
		await t.run(async (ctx) => ctx.db.patch(roomId, { locked: true }));
		const stranger = await t.mutation(internal.users.createForTest, { name: 'X' });
		await expect(
			t.mutation(internal.rooms.joinAsUser, { asUser: stranger, code, ...build })
		).rejects.toThrow(/ROOM_LOCKED/);
		await expect(
			t.mutation(internal.rooms.joinAsUser, {
				asUser: users[1]!,
				code: code.toLowerCase(),
				...build
			})
		).resolves.toMatchObject({ roomId });
	});

	it('rejects outdated clients', async () => {
		const { t, users, roomId } = await setup(2);
		vi.stubEnv('MIN_CLIENT_BUILD', '5');
		await expect(
			t.mutation(internal.rooms.setReadyAsUser, {
				asUser: users[0]!,
				roomId,
				ready: true,
				clientBuild: 1
			})
		).rejects.toThrow(/CLIENT_OUTDATED/);
		vi.unstubAllEnvs();
	});
});

describe('hidden information', () => {
	it('public view has no hole cards; each seat view has only its own', async () => {
		const { t, users, roomId } = await startGame(3);
		const secret = await t.run(async (ctx) => {
			const room = await ctx.db.get(roomId);
			return (await ctx.db.get(room!.currentGameId!))!.state;
		});
		const tv = await t.query(internal.games.tableViewAsUser, { asUser: users[0]!, roomId });
		const json = JSON.stringify(tv);
		expect(json).not.toContain('"hole"');
		expect(json).not.toContain('"deck"');
		expect(json).not.toContain(SEED);
		for (const u of users) {
			const mine = await t.query(internal.games.mySeatAsUser, { asUser: u, roomId });
			const p = secret.players.find((x: { userId: string }) => x.userId === u);
			expect(mine?.view.hole).toEqual(p.hole);
			for (const other of secret.players.filter((x: { userId: string }) => x.userId !== u))
				for (const c of other.hole) expect(mine!.view.hole).not.toContain(c);
		}
	});

	it('chip movements reach everyone; hole cards reach only their owner', async () => {
		const { t, users, roomId } = await startGame(3);
		const tv = await t.query(internal.games.tableViewAsUser, { asUser: users[1]!, roomId });
		const events = tv!.commits.flatMap((c: { events: { t: string; to?: string }[] }) => c.events);
		const chips = events.filter((e) => e.t === 'chips' && e.to === 'pot');
		expect(chips.length).toBe(3);
		expect(events.some((e) => e.t === 'hole')).toBe(false);
		const mine = await t.query(internal.games.mySeatAsUser, { asUser: users[1]!, roomId });
		const own = mine!.commits.flatMap((c: { events: { t: string }[] }) => c.events);
		expect(own.filter((e) => e.t === 'hole')).toHaveLength(1);
		expect(own.some((e) => e.t === 'chips')).toBe(false);
	});
	it('non-members cannot read the table', async () => {
		const { t, roomId } = await startGame(2);
		const stranger = await t.mutation(internal.users.createForTest, { name: 'X' });
		expect(await t.query(internal.games.tableViewAsUser, { asUser: stranger, roomId })).toBeNull();
		expect(await t.query(internal.games.mySeatAsUser, { asUser: stranger, roomId })).toBeNull();
		const room = await t.query(internal.rooms.getAsUser, { asUser: stranger, roomId });
		expect(room).toMatchObject({ error: 'NOT_A_MEMBER' });
	});
});

describe('acting', () => {
	it('checks the turn number and turn order', async () => {
		const { t, users, roomId } = await startGame(3);
		const tv = (await t.query(internal.games.tableViewAsUser, { asUser: users[0]!, roomId }))!;
		const toAct = tv.view.toAct as Id<'users'>;
		const other = users.find((u) => u !== toAct)!;
		await expect(
			t.mutation(internal.games.actAsUser, {
				asUser: toAct,
				roomId,
				turnNo: tv.view.turnNo - 1,
				intent: { kind: 'check' },
				...build
			})
		).rejects.toThrow(/STALE_STATE/);
		await expect(
			t.mutation(internal.games.actAsUser, {
				asUser: other,
				roomId,
				turnNo: tv.view.turnNo,
				intent: { kind: 'check' },
				...build
			})
		).rejects.toThrow(/NOT_YOUR_TURN/);
		await t.mutation(internal.games.actAsUser, {
			asUser: toAct,
			roomId,
			turnNo: tv.view.turnNo,
			intent: { kind: 'bet', amount: 20 },
			...build
		});
		const after = (await t.query(internal.games.tableViewAsUser, { asUser: users[0]!, roomId }))!;
		expect(after.view.potValue).toBe(35);
		expect(after.commits.at(-1)!.events).toContainEqual(
			expect.objectContaining({ t: 'act', kind: 'bet', amount: 20 })
		);
	});

	it('a fold needs your turn, and the turn it was made on', async () => {
		const { t, users, roomId } = await startGame(3);
		const view = async () =>
			(await t.query(internal.games.tableViewAsUser, { asUser: users[0]!, roomId }))!.view;
		const before = await view();
		const waiting = users.find((u) => u !== before.toAct)!;
		const fold = (asUser: (typeof users)[number], turnNo: number) =>
			t.mutation(internal.games.actAsUser, {
				asUser,
				roomId,
				turnNo,
				intent: { kind: 'fold' },
				...build
			});
		await expect(fold(waiting, before.turnNo)).rejects.toThrow(/NOT_YOUR_TURN/);
		await expect(fold(before.toAct!, before.turnNo - 1)).rejects.toThrow();
		await fold(before.toAct!, before.turnNo);
		const after = await view();
		expect(after.players.find((p: { userId: string }) => p.userId === before.toAct)!.folded).toBe(
			true
		);
	});
});

describe('votes and game end', () => {
	it('a kick vote removes the player for the rest of the game', async () => {
		const { t, users, roomId } = await startGame(3);
		const [a, b, c] = users as [Id<'users'>, Id<'users'>, Id<'users'>];
		await t.mutation(internal.votes.callAsUser, {
			asUser: a,
			roomId,
			type: 'kick',
			target: c,
			...build
		});
		await t.mutation(internal.votes.castAsUser, { asUser: b, roomId, yes: true, ...build });
		const room = (await t.query(internal.rooms.getAsUser, { asUser: a, roomId }))!;
		expect(room.room!.vote!.status).toBe('passed');
		expect(room.members!.find((m) => m.userId === c)!.seat).toBeNull();
		await expect(
			t.mutation(internal.rooms.takeSeatAsUser, { asUser: c, roomId, seat: 6, ...build })
		).rejects.toThrow(/KICKED/);
	});

	it('an end vote stores results that sum to zero and returns to the lobby', async () => {
		const { t, users, roomId } = await startGame(3);
		const [a, b, c] = users as [Id<'users'>, Id<'users'>, Id<'users'>];
		await t.mutation(internal.votes.callAsUser, {
			asUser: a,
			roomId,
			type: 'end',
			target: null,
			...build
		});
		await t.mutation(internal.votes.castAsUser, { asUser: b, roomId, yes: true, ...build });
		const room = (await t.query(internal.rooms.getAsUser, { asUser: c, roomId }))!;
		expect(room.room!.status).toBe('lobby');
		const rows = await t.run(async (ctx) => ctx.db.query('results').collect());
		expect(rows).toHaveLength(4);
		expect(rows.reduce((sum, r) => sum + r.net, 0)).toBe(0);
	});

	it('the next hand waits while an end vote is open, and deals once it fails', async () => {
		const { t, users, roomId } = await startGame(3);
		const view = async () =>
			(await t.query(internal.games.tableViewAsUser, { asUser: users[0]!, roomId }))!.view;
		await t.mutation(internal.votes.callAsUser, {
			asUser: users[0]!,
			roomId,
			type: 'end',
			target: null,
			...build
		});
		for (let v = await view(); v.phase !== 'between'; v = await view())
			await t.mutation(internal.games.actAsUser, {
				asUser: v.toAct as Id<'users'>,
				roomId,
				turnNo: v.turnNo,
				intent: { kind: 'fold' },
				...build
			});
		for (const u of users)
			await t.mutation(internal.games.actAsUser, {
				asUser: u,
				roomId,
				intent: { kind: 'skip' },
				...build
			});
		vi.advanceTimersByTime(20_000);
		await t.finishInProgressScheduledFunctions();
		expect((await view()).handNo, 'everyone is ready, but the vote is open').toBe(1);
		vi.advanceTimersByTime(45_000);
		await t.finishInProgressScheduledFunctions();
		expect((await view()).handNo).toBe(2);
	});

	it('the next hand waits for NEXT HAND; half the table ready starts the clock', async () => {
		const { t, users, roomId } = await startGame(4);
		const view = async () =>
			(await t.query(internal.games.tableViewAsUser, { asUser: users[0]!, roomId }))!.view;
		const skip = (u: Id<'users'>) =>
			t.mutation(internal.games.actAsUser, {
				asUser: u,
				roomId,
				intent: { kind: 'skip' },
				...build
			});
		for (let v = await view(); v.phase !== 'between'; v = await view())
			await t.mutation(internal.games.actAsUser, {
				asUser: v.toAct as Id<'users'>,
				roomId,
				turnNo: v.turnNo,
				intent: { kind: 'fold' },
				...build
			});
		const wait = async (ms: number) => {
			vi.advanceTimersByTime(ms);
			await t.finishInProgressScheduledFunctions();
		};
		await wait(10 * 60_000);
		expect((await view()).handNo, 'nobody ready: it waits').toBe(1);
		await skip(users[0]!);
		await wait(10 * 60_000);
		expect((await view()).lastHand.dealAt, 'one of four: no clock yet').toBeUndefined();
		await skip(users[1]!);
		expect((await view()).lastHand.dealAt).toBe(Date.now() + DEAL_CLOCK_MS);
		await wait(DEAL_CLOCK_MS - 1_000);
		expect((await view()).handNo, 'the clock is still running').toBe(1);
		await wait(1_500);
		expect((await view()).handNo, 'the clock ran out: deal').toBe(2);
	});

	it('borrowing during the showdown does not cut it short, and counts as a skip', async () => {
		const { t, users, roomId } = await startGame(2);
		const view = async () =>
			(await t.query(internal.games.tableViewAsUser, { asUser: users[0]!, roomId }))!.view;
		for (let v = await view(); v.phase !== 'between'; v = await view())
			await t.mutation(internal.games.actAsUser, {
				asUser: v.toAct as Id<'users'>,
				roomId,
				turnNo: v.turnNo,
				intent: { kind: 'allIn' },
				...build
			});
		const v = await view();
		type Seat = { userId: string; stackValue: number };
		const broke = v.players.find((p: Seat) => p.stackValue === 0);
		if (!broke) return;
		const other = v.players.find((p: Seat) => p.userId !== broke.userId)!;
		await t.mutation(internal.games.actAsUser, {
			asUser: broke.userId as Id<'users'>,
			roomId,
			turnNo: v.turnNo,
			intent: { kind: 'borrow', amount: 100 },
			...build
		});
		vi.advanceTimersByTime(3_000);
		await t.finishInProgressScheduledFunctions();
		expect((await view()).handNo, 'the showdown is still up').toBe(1);
		await t.mutation(internal.games.actAsUser, {
			asUser: other.userId as Id<'users'>,
			roomId,
			turnNo: v.turnNo,
			intent: { kind: 'skip' },
			...build
		});
		vi.advanceTimersByTime(1_000);
		await t.finishInProgressScheduledFunctions();
		expect((await view()).handNo, 'everyone skipped or borrowed: deal').toBe(2);
	});

	it("the next deal waits for a broke player's answer to Telly's offer", async () => {
		const { t, users, roomId } = await startGame(2);
		const view = async () =>
			(await t.query(internal.games.tableViewAsUser, { asUser: users[0]!, roomId }))!.view;
		const actAs = (userId: string, intent: object, turnNo?: number) =>
			t.mutation(internal.games.actAsUser, {
				asUser: userId as Id<'users'>,
				roomId,
				turnNo,
				intent: intent as never,
				...build
			});
		for (let v = await view(); v.phase !== 'between'; v = await view())
			await actAs(v.toAct, { kind: 'allIn' }, v.turnNo);
		type Seat = { userId: string; stackValue: number; status: string };
		const broke = (await view()).players.find((p: Seat) => p.stackValue === 0);
		expect(broke, 'the fixed seed busts someone').toBeTruthy();
		if (!broke) return;
		const other = (await view()).players.find((p: Seat) => p.userId !== broke.userId)!;
		expect((await view()).offer, 'no offer during the showdown').toBeNull();
		await actAs(broke.userId, { kind: 'skip' });
		await actAs(other.userId, { kind: 'skip' });
		vi.advanceTimersByTime(1_000);
		await t.finishInProgressScheduledFunctions();
		const offered = await view();
		expect(offered.handNo).toBe(1);
		expect(offered.offer?.userIds).toEqual([broke.userId]);
		const mine = await t.query(internal.games.mySeatAsUser, {
			asUser: broke.userId as Id<'users'>,
			roomId
		});
		expect(mine!.view!.loan.offered).toBe(true);
		vi.advanceTimersByTime(5_000);
		await t.finishInProgressScheduledFunctions();
		expect((await view()).handNo, 'still waiting for the answer').toBe(1);
		await actAs(broke.userId, { kind: 'borrow', amount: 100 });
		vi.advanceTimersByTime(1_000);
		await t.finishInProgressScheduledFunctions();
		expect((await view()).handNo, 'answered: deal').toBe(2);
		expect((await view()).offer).toBeNull();
	});

	it('a broke player who never answers the offer sits out', async () => {
		const { t, users, roomId } = await startGame(2);
		const view = async () =>
			(await t.query(internal.games.tableViewAsUser, { asUser: users[0]!, roomId }))!.view;
		for (let v = await view(); v.phase !== 'between'; v = await view())
			await t.mutation(internal.games.actAsUser, {
				asUser: v.toAct as Id<'users'>,
				roomId,
				turnNo: v.turnNo,
				intent: { kind: 'allIn' },
				...build
			});
		type Seat = { userId: string; stackValue: number; status: string };
		const broke = (await view()).players.find((p: Seat) => p.stackValue === 0);
		expect(broke, 'the fixed seed busts someone').toBeTruthy();
		if (!broke) return;
		const other = (await view()).players.find((p: Seat) => p.userId !== broke.userId)!;
		await t.mutation(internal.games.actAsUser, {
			asUser: other.userId as Id<'users'>,
			roomId,
			intent: { kind: 'skip' },
			...build
		});
		vi.advanceTimersByTime(DEAL_CLOCK_MS + 500);
		await t.finishInProgressScheduledFunctions();
		expect((await view()).offer?.userIds).toEqual([broke.userId]);
		vi.advanceTimersByTime(LOAN_OFFER_MS + 500);
		await t.finishInProgressScheduledFunctions();
		const after = await view();
		expect(after.offer).toBeNull();
		expect(after.players.find((p: Seat) => p.userId === broke.userId)!.status).toBe('sitting_out');
		expect(after.handNo, 'nobody left to play against').toBe(1);
	});

	it('a lone yes vote fails at 60 seconds', async () => {
		const { t, users, roomId } = await startGame(3);
		await t.mutation(internal.votes.callAsUser, {
			asUser: users[0]!,
			roomId,
			type: 'end',
			target: null,
			...build
		});
		vi.advanceTimersByTime(61_000);
		await t.finishInProgressScheduledFunctions();
		const room = (await t.query(internal.rooms.getAsUser, { asUser: users[0]!, roomId }))!;
		expect(room.room!.vote!.status).toBe('failed');
		expect(room.room!.status).toBe('playing');
	});
});

describe('names', () => {
	it('renaming tidies the name and updates your seat at once', async () => {
		const { t, users, roomId } = await setup(2);
		const name = await t.mutation(internal.users.setNameAsUser, {
			asUser: users[0]!,
			name: '  Big\n  \u202eBlind  Bandit and then some more  ',
			...build
		});
		expect(name).toBe('Big Blind Bandit and the');
		const room = (await t.query(internal.rooms.getAsUser, { asUser: users[1]!, roomId }))!;
		expect(room.members!.find((m) => m.userId === users[0])!.name).toBe(name);
		const me = await t.query(internal.users.meAsUser, { asUser: users[0]! });
		expect(me!.name).toBe(name);
	});

	it('a new Google account is asked its name once', async () => {
		const t = convexTest(schema, modules);
		const u = await t.run((ctx) =>
			ctx.db.insert('users', { name: 'Ada L', needsName: true, lifetimeNet: 0, joinAttempts: [] })
		);
		expect(await t.query(internal.users.welcomeAsUser, { asUser: u })).toMatchObject({
			name: 'Ada L'
		});
		await t.mutation(internal.users.setNameAsUser, { asUser: u, name: 'Ada L', ...build });
		expect(await t.query(internal.users.welcomeAsUser, { asUser: u })).toBeNull();
	});

	it('refuses an empty name', async () => {
		const { t, users } = await setup(1);
		await expect(
			t.mutation(internal.users.setNameAsUser, { asUser: users[0]!, name: ' \t ', ...build })
		).rejects.toThrow(/NAME_EMPTY/);
	});
});

describe('one table at a time', () => {
	const settings = { ...DEFAULT_SETTINGS, startingChips: [...DEFAULT_SETTINGS.startingChips] };

	it('asks before moving you, then leaves the old table, which closes once empty', async () => {
		const { t, users, roomId, code } = await setup(2);
		const [a, b] = users as [Id<'users'>, Id<'users'>];
		const asking = t.mutation(internal.rooms.createAsUser, {
			asUser: a,
			settings,
			locked: false,
			...build
		});
		await expect(asking).rejects.toThrow(/IN_ANOTHER_TABLE/);
		await expect(asking).rejects.toMatchObject({ data: { table: code, playing: false } });
		const other = await t.mutation(internal.rooms.createAsUser, {
			asUser: a,
			settings,
			locked: false,
			leaveOthers: true,
			...build
		});
		expect(await t.query(internal.rooms.getAsUser, { asUser: a, roomId })).toMatchObject({
			error: 'NOT_A_MEMBER'
		});
		const me = await t.query(internal.users.meAsUser, { asUser: a });
		expect(me?.table?.code).toBe(other.code);
		await t.mutation(internal.rooms.joinAsUser, {
			asUser: b,
			code: other.code,
			leaveOthers: true,
			...build
		});
		expect(await t.run((ctx) => ctx.db.get(roomId))).toBeNull();
	});

	it('moving out of a running game says so, then stands you up there', async () => {
		const { t, users, roomId } = await startGame(3);
		const other = await t.mutation(internal.users.createForTest, { name: 'Host' });
		const { code } = await t.mutation(internal.rooms.createAsUser, {
			asUser: other,
			settings,
			locked: false,
			...build
		});
		await expect(
			t.mutation(internal.rooms.joinAsUser, { asUser: users[1]!, code, ...build })
		).rejects.toMatchObject({ data: { code: 'IN_ANOTHER_TABLE', playing: true } });
		await t.mutation(internal.rooms.joinAsUser, {
			asUser: users[1]!,
			code,
			leaveOthers: true,
			...build
		});
		const tv = await t.query(internal.games.tableViewAsUser, { asUser: users[0]!, roomId });
		const left = tv?.view.players.find((p: { userId: string }) => p.userId === users[1]);
		expect(left?.seat).toBeNull();
	});

	it('the last one out of a running game ends it, keeps results and closes the room', async () => {
		const { t, users, roomId } = await startGame(2);
		for (const u of users)
			await t.mutation(internal.rooms.leaveRoomAsUser, { asUser: u, roomId, ...build });
		expect(await t.run((ctx) => ctx.db.get(roomId))).toBeNull();
		const rows = await t.run((ctx) => ctx.db.query('results').collect());
		expect(rows).toHaveLength(3);
		const me = await t.query(internal.users.meAsUser, { asUser: users[0]! });
		expect(me?.table).toBeNull();
		expect(me?.recent).toHaveLength(1);
		expect(me?.recent[0]).toMatchObject({ others: 1, field: 3, code: rows[0]!.code });
		const game = await t.query(internal.users.gameAsUser, {
			asUser: users[1]!,
			gameId: me!.recent[0]!.gameId
		});
		expect(game?.players).toHaveLength(2);
		const stranger = await t.mutation(internal.users.createForTest, { name: 'X' });
		expect(
			await t.query(internal.users.gameAsUser, { asUser: stranger, gameId: rows[0]!.gameId })
		).toBeNull();
	});

	it('a lobby left quiet for two hours closes; a running game does not', async () => {
		const lobby = await setup(2);
		const live = await startGame(2);
		vi.advanceTimersByTime(LOBBY_TTL_MS + 60_000);
		for (const s of [lobby, live]) await s.t.mutation(internal.maintenance.closeIdleLobbies, {});
		expect(await lobby.t.run((ctx) => ctx.db.get(lobby.roomId))).toBeNull();
		expect(await live.t.run((ctx) => ctx.db.get(live.roomId))).not.toBeNull();
	});
});
