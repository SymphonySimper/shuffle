<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { useAuth, useQuery } from 'convex-svelte';
	import { getContext, untrack } from 'svelte';
	import { api } from '#convex/_generated/api.js';
	import type { Id } from '#convex/_generated/dataModel.js';
	import type { Auth } from '#lib/client/auth.svelte.ts';
	import { call } from '#lib/client/call.svelte.ts';
	import { readStored, writeStored } from '#lib/client/stored.ts';
	import { knownRooms, ready } from '#lib/client/transition.svelte.ts';
	import {
		gameOf,
		normalizeCode,
		type PeekSeatView,
		type PeekSettings,
		type PeekView,
		type PileSeatView,
		type PileSettings,
		type PileView,
		type PublicView,
		type SeatView,
		type Settings,
		type Vote
	} from '#lib/rules/client.ts';
	import CardsIcon from '#lib/ui/kit/CardsIcon.svelte';
	import CodeSign from '#lib/ui/kit/CodeSign.svelte';
	import IconButton from '#lib/ui/kit/IconButton.svelte';
	import Loading from '#lib/ui/Loading.svelte';
	import Notice from '#lib/ui/kit/Notice.svelte';
	import PeekRules from '#lib/ui/peek/PeekRules.svelte';
	import PeekTable from '#lib/ui/peek/PeekTable.svelte';
	import PileRules from '#lib/ui/pile/PileRules.svelte';
	import PileTable from '#lib/ui/pile/PileTable.svelte';
	import Standings from '#lib/ui/pile/Standings.svelte';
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
	const anyView = $derived((table.data?.view ?? null) as PublicView | PileView | PeekView | null);
	const anySeat = $derived(mine.data?.gameId === table.data?.gameId ? mine.data?.view : null);
	/** the game being played (Pile-Up's and Peek's views say so; poker's predate the choice) */
	const pile = $derived(anyView && 'game' in anyView && anyView.game === 'pileup' ? anyView : null);
	const peek = $derived(anyView && 'game' in anyView && anyView.game === 'peek' ? anyView : null);
	const view = $derived(anyView && !('game' in anyView) ? anyView : null);
	const seatView = $derived(view ? (anySeat as SeatView | null) : null);
	const pileSeat = $derived(pile ? (anySeat as PileSeatView | null) : null);
	const peekSeat = $derived(peek ? (anySeat as PeekSeatView | null) : null);
	const kind = $derived(r ? gameOf(r.room.settings) : 'holdem');
	const avatars = $derived(new Map((r?.members ?? []).map((m) => [m.userId as string, m.avatar])));
	const names = $derived(new Map((r?.members ?? []).map((m) => [m.userId as string, m.name])));
	let tableWidth = $state(0);
	let showRules = $state(false);
	const endedGame = $derived(anyView?.phase === 'ended' ? (table.data?.gameId ?? null) : null);
	let resultsSeen = $state<string | null>(null);
	const seenKey = (id: string) => `shuffle:results:${id}`;
	const showResults = $derived.by(() => {
		if (!endedGame || resultsSeen === endedGame) return false;
		return readStored(seenKey(endedGame)) === null;
	});
	function closeResults() {
		if (!endedGame) return;
		resultsSeen = endedGame;
		writeStored(seenKey(endedGame), '1');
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
				style:max-width={r.room.status === 'playing' && anyView && table.data
					? `max(var(--sheet), ${tableWidth}px)`
					: 'var(--column)'}
			>
				<IconButton href="/" label="Back" icon="back" stroke={2.6} />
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
				{#if kind === 'holdem'}
					<IconButton label="Hand rankings" onclick={() => openRules('hands')}>
						<CardsIcon />
					</IconButton>
				{/if}
				<IconButton
					label="How to play"
					icon="book"
					stroke={2.2}
					onclick={() => openRules('rules')}
				/>
				<IconButton label="Menu" icon="menu" onclick={() => openMenu()} />
			</header>

			{#if r.room.status === 'playing' && peek && table.data}
				<PeekTable
					roomId={r.room._id}
					gameId={table.data.gameId}
					view={peek}
					commits={table.data.commits}
					seat={peekSeat}
					meId={r.me.userId}
					{avatars}
					onseat={(id) => openMenu(id)}
					bind:width={tableWidth}
				/>
			{:else if r.room.status === 'playing' && pile && table.data}
				<PileTable
					roomId={r.room._id}
					gameId={table.data.gameId}
					view={pile}
					commits={table.data.commits}
					seat={pileSeat}
					meId={r.me.userId}
					{avatars}
					onseat={(id) => openMenu(id)}
					bind:width={tableWidth}
				/>
			{:else if r.room.status === 'playing' && view && table.data}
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
			view={r.room.status === 'playing' ? anyView : null}
			meId={r.me.userId}
			{avatars}
			canBorrow={(seatView ?? peekSeat)?.loan.offered ?? false}
			loans={kind !== 'pileup'}
			target={menuTarget}
			inLobby={r.room.status !== 'playing'}
			isCreator={r.me.isCreator}
			seated={r.me.seat !== null}
			showAll={kind === 'holdem' ? !!(r.room.settings as Settings).showAll : null}
			onclose={() => (showMenu = false)}
		/>
	{/if}
	{#if showResults && pile}
		<Sheet title="Game over" onclose={closeResults}>
			<Standings
				players={pile.players.map((p) => ({
					userId: p.userId,
					name: p.name,
					avatar: avatars.get(p.userId) ?? null,
					wins: p.wins
				}))}
			/>
		</Sheet>
	{:else if showResults && (view ?? peek)}
		{@const v = (view ?? peek)!}
		<Sheet title="Game over" onclose={closeResults}>
			<Results
				players={v.players.map((p) => ({
					userId: p.userId,
					name: p.name,
					avatar: avatars.get(p.userId) ?? null,
					stack: p.stackValue,
					debt: p.debt,
					net: p.stackValue - v.startingStack - p.debt
				}))}
			/>
		</Sheet>
	{/if}
	{#if showRules && kind === 'pileup'}
		<PileRules settings={r.room.settings as PileSettings} onclose={() => (showRules = false)} />
	{:else if showRules && kind === 'peek'}
		<PeekRules settings={r.room.settings as PeekSettings} onclose={() => (showRules = false)} />
	{:else if showRules}<RulesSheet
			settings={r.room.settings as Settings}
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
		gap: 10px;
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
</style>
