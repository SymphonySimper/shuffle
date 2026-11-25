<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { useAuth, useQuery } from 'convex-svelte';
	import { getContext, untrack } from 'svelte';
	import { api } from '#convex/_generated/api.js';
	import type { Id } from '#convex/_generated/dataModel.js';
	import type { Auth } from '#lib/client/auth.svelte.ts';
	import { call } from '#lib/client/call.svelte.ts';
	import { knownRooms, ready } from '#lib/client/transition.svelte.ts';
	import { normalizeCode, type PublicView, type SeatView, type Vote } from '#lib/rules/client.ts';
	import CodeSign from '#lib/ui/kit/CodeSign.svelte';
	import Loading from '#lib/ui/Loading.svelte';
	import Notice from '#lib/ui/kit/Notice.svelte';
	import LockMoment from '#lib/ui/LockMoment.svelte';
	import Lobby from '#lib/ui/Lobby.svelte';
	import Results from '#lib/ui/Results.svelte';
	import Sheet from '#lib/ui/kit/Sheet.svelte';
	import SwitchTable from '#lib/ui/SwitchTable.svelte';
	import RulesSheet from '#lib/ui/RulesSheet.svelte';
	import SignInBar from '#lib/ui/SignInBar.svelte';
	import Table from '#lib/ui/Table.svelte';
	import TableMenu from '#lib/ui/table/TableMenu.svelte';
	import VoteBar from '#lib/ui/table/VoteBar.svelte';

	const auth = getContext<Auth>('auth');
	const convexAuth = useAuth();
	const code = $derived(normalizeCode(page.params.code ?? ''));
	let roomId = $state<Id<'rooms'> | null>(
		(untrack(() => knownRooms.get(code)) as Id<'rooms'> | undefined) ?? null
	);
	let joinError = $state<string | null>(null);
	let joined = false;

	let switching = $state<{ from: string; playing: boolean } | null>(null);
	let moving = $state(false);
	async function join(leaveOthers = false) {
		moving = leaveOthers;
		const r = await call(
			api.rooms.join,
			{ code, leaveOthers },
			{
				onError: (c, data) => {
					if (c !== 'IN_ANOTHER_TABLE') return false;
					switching = { from: String(data.table), playing: !!data.playing };
					return true;
				}
			}
		);
		moving = false;
		if (r) {
			switching = null;
			roomId = r.roomId;
		} else if (!switching) joinError = 'Could not get in.';
	}
	$effect(() => {
		if (!convexAuth.isAuthenticated || joined) return;
		joined = true;
		untrack(() => join());
	});

	const room = useQuery(api.rooms.get, () => (roomId ? { roomId } : 'skip'));
	const table = useQuery(api.games.tableView, () => (roomId ? { roomId } : 'skip'));
	const mine = useQuery(api.games.mySeat, () => (roomId ? { roomId } : 'skip'));

	const r = $derived(room.data && !room.data.error ? room.data : null);
	$effect(() => {
		if (
			switching ||
			joinError ||
			room.data?.error ||
			(r && table.data !== undefined && mine.data !== undefined)
		)
			ready();
	});
	const view = $derived((table.data?.view ?? null) as PublicView | null);
	const seatView = $derived(
		(mine.data?.gameId === table.data?.gameId ? mine.data?.view : null) as SeatView | null
	);
	const avatars = $derived(new Map((r?.members ?? []).map((m) => [m.userId as string, m.avatar])));
	const names = $derived(new Map((r?.members ?? []).map((m) => [m.userId as string, m.name])));
	let tableWidth = $state(0);
	let showRules = $state(false);
	const endedGame = $derived(view?.phase === 'ended' ? (table.data?.gameId ?? null) : null);
	let resultsSeen = $state<string | null>(null);
	const seenKey = (id: string) => `shuffle:results:${id}`;
	const showResults = $derived.by(() => {
		if (!endedGame || resultsSeen === endedGame) return false;
		try {
			return localStorage.getItem(seenKey(endedGame)) === null;
		} catch {
			return true;
		}
	});
	function closeResults() {
		if (!endedGame) return;
		resultsSeen = endedGame;
		try {
			localStorage.setItem(seenKey(endedGame), '1');
		} catch {}
	}
	let rulesTab = $state<'hands' | 'rules'>('hands');
	const openRules = (tab: 'hands' | 'rules' = 'rules') => {
		rulesTab = tab;
		showRules = true;
	};
	let showMenu = $state(false);
	let menuTarget = $state<string | null>(null);
	const openMenu = (target: string | null = null) => {
		menuTarget = target;
		showMenu = true;
	};

	let lockSeen = $state<number | null>(null);
	let lockKey = $state(0);
	$effect(() => {
		const t = r?.room.lockChangedAt;
		if (t === undefined) return;
		untrack(() => {
			if (lockSeen !== null && t !== lockSeen) lockKey = t;
			lockSeen = t;
		});
	});
</script>

{#if auth.isLoading || (auth.isAuthenticated && convexAuth.isLoading)}
	<main class="lounge wait"><Loading /></main>
{:else if !auth.isAuthenticated}
	<main class="lounge">
		<div class="invite column">
			<div class="center">
				<p class="kicker">YOU'RE INVITED TO</p>
				<CodeSign {code} size={22} />
				<p class="tag">Sign in to pull up a chair.</p>
			</div>
			<SignInBar {auth} />
		</div>
	</main>
{:else if joinError || room.data?.error}
	<Notice
		face={room.data?.error === 'NOT_A_MEMBER' || room.data?.error === 'ROOM_NOT_FOUND'
			? 'meh'
			: 'cry'}
		title={room.data?.error === 'NOT_A_MEMBER'
			? 'You left this table'
			: room.data?.error === 'ROOM_NOT_FOUND'
				? 'This table has packed up'
				: 'No luck getting in'}
		text={room.data?.error === 'NOT_A_MEMBER'
			? 'Your seat went with you. Ask for a new invite to sit back down.'
			: room.data?.error === 'ROOM_NOT_FOUND'
				? 'Everyone has gone home. Start a new table from home.'
				: "The table didn't let you in. Check the code and try again."}
	>
		<a class="btn-brass" href="/">GO HOME</a>
	</Notice>
{:else if !r}
	{#if switching}
		<main class="lounge">
			<div class="invite column">
				<div class="center">
					<p class="kicker">NEXT UP</p>
					<CodeSign {code} size={22} />
				</div>
			</div>
		</main>
		<SwitchTable
			from={switching.from}
			playing={switching.playing}
			action="JOIN THIS ONE"
			busy={moving}
			onconfirm={() => join(true)}
			onclose={() => goto('/')}
		/>
	{:else}
		<main class="lounge wait"><Loading label="Finding the table…" /></main>
	{/if}
{:else}
	<div class="lounge room">
		<div class="col">
			<header
				class="top"
				style:max-width={r.room.status === 'playing' && view && table.data
					? `max(var(--sheet), ${tableWidth}px)`
					: 'var(--column)'}
			>
				<a href="/" class="ib" aria-label="Back">
					<svg
						viewBox="0 0 24 24"
						fill="none"
						stroke="#fff"
						stroke-width="2.6"
						stroke-linecap="round"
						stroke-linejoin="round"
					>
						<path d="M15 5l-7 7 7 7" />
					</svg>
				</a>
				<div class="mid"></div>
				{#if r.room.vote?.status === 'open'}
					<div class="ballot">
						<VoteBar
							roomId={r.room._id}
							vote={r.room.vote as Vote}
							me={r.me.userId}
							{names}
							{avatars}
						/>
					</div>
				{/if}
				<button class="ib" aria-label="Hand rankings" onclick={() => openRules('hands')}>
					<svg
						viewBox="0 0 24 24"
						fill="none"
						stroke="#fff"
						stroke-width="2.2"
						stroke-linejoin="round"
					>
						<rect x="3" y="6" width="10" height="14" rx="2" transform="rotate(-10 8 13)" /><rect
							x="10"
							y="4"
							width="10"
							height="14"
							rx="2"
							transform="rotate(8 15 11)"
							fill="#2a0e33"
						/><path d="M15 9.5l1.6 2-1.6 2-1.6-2z" fill="#ff8a96" stroke="none" />
					</svg>
				</button>
				<button class="ib" aria-label="How to play" onclick={() => openRules('rules')}>
					<svg
						viewBox="0 0 24 24"
						fill="none"
						stroke="#fff"
						stroke-width="2.2"
						stroke-linecap="round"
						stroke-linejoin="round"
					>
						<path d="M4 5a2 2 0 0 1 2-2h12v16H6a2 2 0 0 0-2 2z" /><path d="M8 7h6M8 11h6" />
					</svg>
				</button>
				<button class="ib" aria-label="Menu" onclick={() => openMenu()}>
					<svg
						viewBox="0 0 24 24"
						fill="none"
						stroke="#fff"
						stroke-width="2.4"
						stroke-linecap="round"
					>
						<path d="M5 7h14M5 12h14M5 17h14" />
					</svg>
				</button>
			</header>

			{#if r.room.status === 'playing' && view && table.data}
				<Table
					roomId={r.room._id}
					gameId={table.data.gameId}
					{view}
					commits={table.data.commits}
					seat={seatView}
					meId={r.me.userId}
					{avatars}
					onseat={(id) => openMenu(id)}
					bind:width={tableWidth}
				/>
			{:else}
				<main class="in-lounge">
					<div class="column lobby">
						<Lobby
							roomId={r.room._id}
							code={r.room.code}
							settings={r.room.settings}
							locked={r.room.locked}
							seedReady={r.room.seedReady}
							members={r.members}
							host={r.room.creatorId}
							me={r.me}
						/>
					</div>
				</main>
			{/if}
		</div>
	</div>
	{#if showMenu}
		<TableMenu
			roomId={r.room._id}
			code={r.room.code}
			locked={r.room.locked}
			view={r.room.status === 'playing' ? view : null}
			meId={r.me.userId}
			{avatars}
			canBorrow={seatView?.loan.canBorrow ?? false}
			target={menuTarget}
			inLobby={r.room.status !== 'playing'}
			isCreator={r.me.isCreator}
			seated={r.me.seat !== null}
			onclose={() => (showMenu = false)}
		/>
	{/if}
	{#if showResults && view}
		<Sheet title="Game over" onclose={closeResults}>
			<Results
				players={view.players.map((p) => ({
					userId: p.userId,
					name: p.name,
					avatar: avatars.get(p.userId) ?? null,
					stack: p.stackValue,
					debt: p.debt,
					net: p.stackValue - view.startingStack - p.debt
				}))}
			/>
		</Sheet>
	{/if}
	{#if showRules}<RulesSheet
			settings={r.room.settings}
			tab={rulesTab}
			onclose={() => (showRules = false)}
		/>{/if}
	{#if lockKey}{#key lockKey}<LockMoment locked={r.room.locked} />{/key}{/if}
{/if}

<style>
	.wait {
		display: flex;
	}
	.room {
		height: 100dvh;
		display: flex;
		flex-direction: column;
	}
	.invite {
		min-height: 100dvh;
		padding-top: 14px;
		display: flex;
		flex-direction: column;
	}
	.invite .center {
		flex: 1;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 14px;
		text-align: center;
	}
	.kicker {
		margin: 0;
		font: 18px var(--font-chunky);
		letter-spacing: 1.5px;
		color: #ffcf4a;
		text-shadow: 0 2px 0 #a8650a;
	}
	.tag {
		margin: 0;
		font: 700 15px var(--font-body);
		color: rgba(255, 246, 230, 0.8);
	}
	.col {
		flex: 1;
		min-height: 0;
		width: 100%;
		display: flex;
		flex-direction: column;
	}
	.in-lounge {
		flex: 1;
		display: flex;
		flex-direction: column;
		overflow: hidden auto;
		width: 100vw;
		margin-left: calc(50% - 50vw);
		padding-top: 16px;
	}
	.lobby {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: 16px;
	}
	.top {
		position: relative;
		z-index: 20;
		display: flex;
		align-items: center;
		gap: 8px;
		width: 100%;
		margin-inline: auto;
		padding: 10px var(--gutter) 0;
	}
	.mid {
		flex: 1;
	}
	.ballot {
		position: absolute;
		top: calc(100% + 8px);
		left: var(--gutter);
		right: var(--gutter);
	}
	.ib {
		width: 40px;
		height: 40px;
		flex: none;
		border-radius: 13px;
		background: rgba(22, 8, 24, 0.8);
		display: grid;
		place-items: center;
		box-shadow: 0 3px 0 rgba(0, 0, 0, 0.4);
	}
	.ib svg {
		width: 20px;
		height: 20px;
	}
</style>
