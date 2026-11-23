<script lang="ts">
	import { page } from '$app/state';
	import { useAuth, useQuery } from 'convex-svelte';
	import { getContext, untrack } from 'svelte';
	import { api } from '#convex/_generated/api.js';
	import type { Id } from '#convex/_generated/dataModel.js';
	import type { Auth } from '#lib/client/auth.svelte.ts';
	import DevLogin from '#lib/ui/DevLogin.svelte';
	import { call } from '#lib/client/call.svelte.ts';
	import { quality, setLowEffects } from '#lib/client/quality.svelte.ts';
	import { normalizeCode, type PublicView, type SeatView, type Vote } from '#lib/rules/client.ts';
	import Bouncers from '#lib/ui/Bouncers.svelte';
	import Emotes from '#lib/ui/Emotes.svelte';
	import Lobby from '#lib/ui/Lobby.svelte';
	import Results from '#lib/ui/Results.svelte';
	import RulesSheet from '#lib/ui/RulesSheet.svelte';
	import Table from '#lib/ui/Table.svelte';
	import VoteBanner from '#lib/ui/VoteBanner.svelte';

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
	let showMenu = $state(false);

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

	async function voteSimple(type: 'end' | 'lock' | 'unlock') {
		showMenu = false;
		if (roomId) await call(api.votes.call, { roomId, type, target: null });
	}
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
	<div
		class="flex min-h-dvh flex-col bg-[url(/art/room.svg)] bg-cover bg-top"
		class:low-effects={quality.low}
	>
		<header class="mx-auto flex w-full max-w-md items-center justify-between px-3 pt-2">
			<a href="/" class="text-sm text-ink/60">←</a>
			<span class="font-mono tracking-[0.25em] text-ink/70">
				{r.room.code}{r.room.locked ? ' 🔒' : ''}
			</span>
			<div class="flex gap-2">
				<button class="btn-ghost px-3 py-1 text-sm" onclick={() => (showRules = true)}>
					Rules
				</button>
				<button
					class="btn-ghost px-3 py-1 text-sm"
					onclick={() => (showMenu = !showMenu)}
					aria-label="Menu"
				>
					⋯
				</button>
			</div>
		</header>

		{#if showMenu}
			<div class="panel mx-auto mt-2 flex w-[92%] max-w-md flex-col gap-2">
				{#if r.room.status === 'playing'}
					<button class="btn-ghost" onclick={() => voteSimple('end')}>Vote to end the game</button>
					<button class="btn-ghost" onclick={() => voteSimple(r.room.locked ? 'unlock' : 'lock')}>
						Vote to {r.room.locked ? 'unlock' : 'lock'} the door
					</button>
					{#if r.me.seat !== null}<button
							class="btn-ghost"
							onclick={() => {
								showMenu = false;
								call(api.rooms.standUp, { roomId: r.room._id });
							}}
						>
							Leave my seat
						</button>{/if}
				{/if}
				<button class="btn-ghost" onclick={() => setLowEffects(!quality.low)}>
					{quality.low ? 'Turn effects back up' : 'Low effects (saves battery)'}
				</button>
			</div>
		{/if}

		{#if r.room.vote?.status === 'open'}
			<div class="mx-auto mt-2 w-[94%] max-w-md">
				<VoteBanner roomId={r.room._id} vote={r.room.vote as Vote} me={r.me.userId} {names} />
			</div>
		{/if}

		{#if r.room.status === 'playing' && view && table.data}
			<Table
				roomId={r.room._id}
				gameId={table.data.gameId}
				{view}
				commits={table.data.commits}
				seat={seatView}
				seatCommits={mine.data?.commits ?? []}
				meId={r.me.userId}
				{avatars}
			/>
			{#if r.me.seat === null}
				<p class="pb-4 text-center text-sm text-ink/60">
					You're watching. Tap the menu to leave, or wait for a free seat in the lobby.
				</p>
			{/if}
		{:else}
			<main class="mx-auto flex w-full max-w-md flex-col gap-4 px-4 pt-20 pb-4">
				<Lobby
					roomId={r.room._id}
					code={r.room.code}
					settings={r.room.settings}
					locked={r.room.locked}
					seedReady={r.room.seedReady}
					members={r.members}
					me={r.me}
					onrules={() => (showRules = true)}
				/>
				{#if view?.phase === 'ended'}<Results {view} />{/if}
			</main>
		{/if}

		<Emotes roomId={r.room._id} {names} />
	</div>
	{#if showRules}<RulesSheet settings={r.room.settings} onclose={() => (showRules = false)} />{/if}
	{#if bouncerKey}<Bouncers locked={r.room.locked} key={bouncerKey} />{/if}
{/if}
