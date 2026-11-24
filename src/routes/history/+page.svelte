<!-- Every game you have finished, newest first, grouped by day. -->
<script lang="ts">
	import TopBar from '#lib/ui/kit/TopBar.svelte';
	import { useAuth, useQuery } from 'convex-svelte';
	import { api } from '#convex/_generated/api.js';
	import { clock, dayHeading } from '#lib/client/time.ts';
	import type { Id } from '#convex/_generated/dataModel.js';
	import GameRow from '#lib/ui/GameRow.svelte';
	import GameSheet from '#lib/ui/GameSheet.svelte';
	import Loading from '#lib/ui/Loading.svelte';

	const convexAuth = useAuth();
	const games = useQuery(api.users.history, () => (convexAuth.isAuthenticated ? {} : 'skip'));
	const now = Date.now();
	let openGame = $state<Id<'games'> | null>(null);
	const days = $derived.by(() => {
		const out: { heading: string; games: NonNullable<typeof games.data> }[] = [];
		for (const g of games.data ?? []) {
			const heading = dayHeading(g.endedAt, now);
			if (out.at(-1)?.heading !== heading) out.push({ heading, games: [] });
			out.at(-1)!.games.push(g);
		}
		return out;
	});
</script>

<main class="lounge h-dvh">
	<div class="col">
		<TopBar title="PAST GAMES" />

		{#if !convexAuth.isLoading && !convexAuth.isAuthenticated}
			<p class="note">Sign in on the home screen first.</p>
		{:else if games.data === undefined}
			<div class="wait"><Loading /></div>
		{:else if days.length === 0}
			<p class="note">No finished games yet.</p>
		{:else}
			{#each days as d (d.heading)}
				<h2>{d.heading}</h2>
				<div class="list">
					{#each d.games as g (g.gameId)}
						<GameRow game={g} when={clock(g.endedAt)} onclick={() => (openGame = g.gameId)} />
					{/each}
				</div>
			{/each}
		{/if}
	</div>
	{#if openGame}<GameSheet gameId={openGame} onclose={() => (openGame = null)} />{/if}
</main>

<style>
	.col {
		position: relative;
		z-index: 1;
		max-width: 420px;
		height: 100%;
		margin: 0 auto;
		padding: 14px 18px calc(24px + env(safe-area-inset-bottom));
		overflow-y: auto;
	}
	.wait {
		display: flex;
		min-height: 70dvh;
	}
	h2 {
		margin: 18px 0 8px;
		font: 16px var(--font-chunky);
		color: rgba(255, 255, 255, 0.85);
		letter-spacing: 0.3px;
	}
	.list {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	.note {
		margin: 40px 0 0;
		text-align: center;
		font: 700 14px var(--font-body);
		color: rgba(255, 255, 255, 0.6);
	}
</style>
