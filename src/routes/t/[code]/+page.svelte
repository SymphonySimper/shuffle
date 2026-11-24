<script lang="ts">
	import { page } from '$app/state';
	import { useAuth, useQuery } from 'convex-svelte';
	import { getContext, untrack } from 'svelte';
	import { api } from '#convex/_generated/api.js';
	import type { Id } from '#convex/_generated/dataModel.js';
	import type { Auth } from '#lib/client/auth.svelte.ts';
	import DevLogin from '#lib/ui/DevLogin.svelte';
	import { call } from '#lib/client/call.svelte.ts';
	import { normalizeCode, type PublicView, type SeatView, type Vote } from '#lib/rules/client.ts';
	import Bouncers from '#lib/ui/Bouncers.svelte';
	import Lobby from '#lib/ui/Lobby.svelte';
	import Results from '#lib/ui/Results.svelte';
	import Sheet from '#lib/ui/kit/Sheet.svelte';
	import RulesSheet from '#lib/ui/RulesSheet.svelte';
	import Table from '#lib/ui/Table.svelte';
	import TableMenu from '#lib/ui/table/TableMenu.svelte';
	import VoteBar from '#lib/ui/table/VoteBar.svelte';

	const auth = getContext<Auth>('auth');
	// Convex's view of auth: true only once the backend has accepted the token.
	const convexAuth = useAuth();
	const code = $derived(normalizeCode(page.params.code ?? ''));
	let roomId = $state<Id<'rooms'> | null>(null);
	let joinError = $state<string | null>(null);

	$effect(() => {
		if (!convexAuth.isAuthenticated || roomId) return;
		untrack(async () => {
			const r = await call(api.rooms.join, { code });
			if (r) roomId = r.roomId;
			else joinError = 'Could not get in.';
		});
	});

	const room = useQuery(api.rooms.get, () => (roomId ? { roomId } : 'skip'));
	const table = useQuery(api.games.tableView, () => (roomId ? { roomId } : 'skip'));
	const mine = useQuery(api.games.mySeat, () => (roomId ? { roomId } : 'skip'));

	const r = $derived(room.data && !room.data.error ? room.data : null);
	const view = $derived((table.data?.view ?? null) as PublicView | null);
	const seatView = $derived(
		(mine.data?.gameId === table.data?.gameId ? mine.data?.view : null) as SeatView | null
	);
	const avatars = $derived(new Map((r?.members ?? []).map((m) => [m.userId as string, m.avatar])));
	const names = $derived(new Map((r?.members ?? []).map((m) => [m.userId as string, m.name])));
	let showRules = $state(false);
	// Results pop up once when a game ends (remembered per game on this device).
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
		} catch {
			/* private mode */
		}
	}
	let rulesTab = $state<'hands' | 'rules'>('hands');
	const openRules = (tab: 'hands' | 'rules' = 'rules') => {
		rulesTab = tab;
		showRules = true;
	};
	let showMenu = $state(false);
	let menuTarget = $state<string | null>(null);
	let showCode = $state(false);
	const openMenu = (target: string | null = null) => {
		menuTarget = target;
		showMenu = true;
	};

	// Bouncers play when the lock flips while we are watching.
	let lockSeen = $state<number | null>(null);
	let bouncerKey = $state(0);
	$effect(() => {
		const t = r?.room.lockChangedAt;
		if (t === undefined) return;
		untrack(() => {
			if (lockSeen !== null && t !== lockSeen) bouncerKey = t;
			lockSeen = t;
		});
	});
</script>

{#if auth.isLoading || (auth.isAuthenticated && convexAuth.isLoading)}
	<p class="p-8 text-center text-ink/60">Shuffling…</p>
{:else if !auth.isAuthenticated}
	<main
		class="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-5 p-6 text-center"
	>
		<p class="text-ink/70">You've been invited to table</p>
		<p class="font-mono text-4xl tracking-[0.3em] text-lamp">{code}</p>
		<button
			class="btn-brass w-full py-3 text-lg"
			disabled={auth.starting}
			onclick={() => auth.signInWithGoogle()}
		>
			Sign in with Google to sit down
		</button>
		{#if auth.error}<p class="text-cherry">{auth.error}</p>{/if}
		<DevLogin {auth} />
	</main>
{:else if joinError || room.data?.error}
	<main class="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
		<p class="font-display text-2xl text-lamp">
			{room.data?.error === 'NOT_A_MEMBER' ? 'You left this table.' : 'No luck getting in.'}
		</p>
		<a class="btn-ghost" href="/">Back to the bar</a>
	</main>
{:else if !r}
	<p class="p-8 text-center text-ink/60">Finding the table…</p>
{:else}
	<div class="lounge flex h-dvh flex-col">
		<div class="col">
			<header class="top">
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
				<div class="mid">
					{#if r.room.vote?.status === 'open'}
						<VoteBar
							roomId={r.room._id}
							vote={r.room.vote as Vote}
							me={r.me.userId}
							{names}
							{avatars}
						/>
					{/if}
				</div>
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
				{#if r.room.vote?.status !== 'open'}
					<button
						class="ib"
						aria-label="Share the room code"
						onclick={() => (showCode = !showCode)}
					>
						<svg
							viewBox="0 0 24 24"
							fill="none"
							stroke="#ffcf4a"
							stroke-width="2.4"
							stroke-linecap="round"
							stroke-linejoin="round"
						>
							<path d="M4 12v7h16v-7M12 3v12M7 8l5-5 5 5" />
						</svg>
					</button>
				{/if}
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
				{#if showCode}
					<button
						class="code"
						onclick={() => (
							navigator.clipboard?.writeText(`${location.origin}/t/${r.room.code}`),
							(showCode = false)
						)}
					>
						<b>{r.room.code}</b><span>tap to copy the link</span>
					</button>
				{/if}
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
				/>
			{:else}
				<!-- full screen width so the bottom bar's fade has no edges; content stays centred -->
				<main class="bleed flex flex-1 flex-col overflow-x-hidden overflow-y-auto px-4 pt-4">
					<div class="mx-auto flex w-full max-w-md flex-1 flex-col gap-4">
						<Lobby
							roomId={r.room._id}
							code={r.room.code}
							settings={r.room.settings}
							locked={r.room.locked}
							seedReady={r.room.seedReady}
							members={r.members}
							me={r.me}
							onrules={(t) => openRules(t)}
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
			onclose={() => (showMenu = false)}
			onrules={() => openRules('rules')}
		/>
	{/if}
	{#if showResults && view}
		<Sheet title="Game over" onclose={closeResults}><Results {view} /></Sheet>
	{/if}
	{#if showRules}<RulesSheet
			settings={r.room.settings}
			tab={rulesTab}
			onclose={() => (showRules = false)}
		/>{/if}
	{#if bouncerKey}<Bouncers locked={r.room.locked} key={bouncerKey} />{/if}
{/if}

<style>
	.col {
		flex: 1;
		min-height: 0;
		width: 100%;
		max-width: 480px;
		margin: 0 auto;
		display: flex;
		flex-direction: column;
	}
	.bleed {
		width: 100vw;
		margin-left: calc(50% - 50vw);
	}
	.top {
		position: relative;
		z-index: 20;
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 10px 10px 0;
		max-width: 480px;
		width: 100%;
		margin: 0 auto;
	}
	.mid {
		flex: 1;
		min-width: 0;
	}
	.ib {
		width: 40px;
		height: 40px;
		flex: none;
		border-radius: 13px;
		background: rgba(22, 8, 24, 0.8);
		border: 1.5px solid rgba(255, 255, 255, 0.16);
		display: grid;
		place-items: center;
		box-shadow: 0 3px 0 rgba(0, 0, 0, 0.4);
	}
	.ib svg {
		width: 20px;
		height: 20px;
	}
	.code {
		position: absolute;
		right: 10px;
		top: 56px;
		display: flex;
		flex-direction: column;
		align-items: center;
		padding: 8px 16px;
		border-radius: 14px;
		background: rgba(24, 8, 30, 0.96);
		border: 1.5px solid #ffcf4a;
		color: #ffcf4a;
	}
	.code b {
		font: 28px/1 var(--font-chunky);
		letter-spacing: 6px;
	}
	.code span {
		font: 800 11px var(--font-body);
		color: rgba(255, 255, 255, 0.7);
	}
</style>
