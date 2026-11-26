<script lang="ts">
	import { useAuth, useQuery } from 'convex-svelte';
	import { getContext } from 'svelte';
	import { api } from '#convex/_generated/api.js';
	import type { Auth } from '#lib/client/auth.svelte.ts';
	import { felt, knownRooms, ready } from '#lib/client/transition.svelte.ts';
	import SignInBar from '#lib/ui/SignInBar.svelte';
	import CodeSign from '#lib/ui/kit/CodeSign.svelte';
	import Loading from '#lib/ui/Loading.svelte';
	import MenuSheet from '#lib/ui/kit/MenuSheet.svelte';
	import Tile from '#lib/ui/kit/Tile.svelte';
	import IconButton from '#lib/ui/kit/IconButton.svelte';
	import BottomBar from '#lib/ui/kit/BottomBar.svelte';
	import Faces from '#lib/ui/kit/Faces.svelte';
	import { ticking } from '#lib/client/clock.svelte.ts';
	import { ago } from '#lib/client/time.ts';
	import type { Id } from '#convex/_generated/dataModel.js';
	import GameRow from '#lib/ui/GameRow.svelte';
	import GameSheet from '#lib/ui/GameSheet.svelte';
	import Avatar from '#lib/ui/table/Avatar.svelte';
	import NameSheet from '#lib/ui/NameSheet.svelte';
	import Icon from '#lib/ui/kit/Icon.svelte';
	import Hero from '#lib/ui/home/Hero.svelte';
	import JoinCode from '#lib/ui/home/JoinCode.svelte';
	import Stats from '#lib/ui/home/Stats.svelte';

	const auth = getContext<Auth>('auth');
	const convexAuth = useAuth();
	const me = useQuery(api.users.me, () => (convexAuth.isAuthenticated ? {} : 'skip'));
	$effect(() => {
		if (me.data || me.error || !convexAuth.isAuthenticated) ready();
	});
	let menu = $state(false);
	let renaming = $state(false);
	let openGame = $state<Id<'games'> | null>(null);
	const hour = new Date().getHours();
	const greeting = hour < 12 ? 'Morning' : hour < 17 ? 'Afternoon' : 'Evening';
	const clock = ticking(60_000);
</script>

<main class="lounge home">
	<div class="col column" class:fit={auth.isAuthenticated && !!me.data}>
		<header class="top">
			{#if auth.isAuthenticated && me.data}
				<Avatar name={me.data.name} userId={me.data.userId} photo={me.data.avatar} size={48} />
				<div class="hello"><small>{greeting},</small><b>{me.data.name}</b></div>
			{/if}
			<span class="menu">
				<IconButton label="Menu" icon="menu" onclick={() => (menu = true)} />
			</span>
			{#if menu}
				<MenuSheet label="Menu" onclose={() => (menu = false)}>
					{#snippet tiles()}
						<Tile icon="shield" href="/privacy">Privacy</Tile>
						{#if auth.isAuthenticated && me.data}
							<Tile icon="pencil" onclick={() => ((menu = false), (renaming = true))}>
								Your name
							</Tile>
						{/if}
						{#if auth.isAuthenticated}
							<Tile icon="leave" red onclick={() => ((menu = false), auth.signOut())}>
								Sign out
							</Tile>
						{/if}
					{/snippet}
				</MenuSheet>
			{/if}
		</header>

		{#if auth.isLoading || (auth.isAuthenticated && !me.data)}
			<Loading />
		{:else if !auth.isAuthenticated}
			<div class="center">
				<Hero />
				<h1>shuffle</h1>
				<p class="tag">Cards with friends. No money, plenty of trash talk.</p>
				<p class="note small">
					Whoever runs this site can see the database, cards included. Play nice.
				</p>
			</div>
			<SignInBar {auth} />
		{:else if me.data}
			<div class="content">
				<Stats net={me.data.chipsNet} played={me.data.gamesPlayed} />

				{#if me.data.table}
					{@const r = me.data.table}
					<h2>Your table</h2>
					<a
						href={`/t/${r.code}`}
						class="tcard"
						onclick={() => {
							felt.code = r.code;
							knownRooms.set(r.code, r.roomId);
						}}
					>
						<CodeSign code={r.code} size={12} vt={felt.code === r.code ? 'felt' : null} />
						<div class="meta">
							<span class="st" class:live={r.status === 'playing'}>
								{r.status === 'playing' ? 'IN PLAY' : 'LOBBY'}
							</span>
							<Faces
								people={r.players.map((p) => ({ ...p, photo: p.avatar }))}
								more={r.seated - r.players.length}
							/>
							<small>{r.seated} seated</small>
						</div>
					</a>
				{/if}

				{#if me.data.recent.length}
					<div class="games-head">
						<h2>Recent games</h2>
						<a href="/history" class="all">
							View all<Icon name="chevron" size={14} stroke={3} />
						</a>
					</div>
					<div class="games">
						{#each me.data.recent as g (g.gameId)}
							<GameRow
								game={g}
								when={ago(g.endedAt, clock.now)}
								onclick={() => (openGame = g.gameId)}
							/>
						{/each}
					</div>
				{:else if !me.data.table}
					<div class="empty">
						<CodeSign code="?????" size={15} dim />
						<p>No games yet. Start a table, or type a friend's code below.</p>
					</div>
				{/if}
			</div>

			<BottomBar>
				<JoinCode />
				<a class="btn-brass" href="/create">NEW TABLE</a>
			</BottomBar>
		{/if}
	</div>
	{#if renaming && me.data}
		<NameSheet
			name={me.data.name}
			userId={me.data.userId}
			photo={me.data.avatar}
			onclose={() => (renaming = false)}
		/>
	{/if}
	{#if openGame}<GameSheet gameId={openGame} onclose={() => (openGame = null)} />{/if}
</main>

<style>
	.home {
		height: 100dvh;
		overflow: hidden auto;
	}
	.col {
		min-height: 100dvh;
		padding-top: 14px;
		display: flex;
		flex-direction: column;
	}
	.col.fit {
		height: max(100dvh, 560px);
	}
	.top {
		position: relative;
		display: flex;
		align-items: center;
		gap: 10px;
		min-height: 48px;
	}
	.hello {
		min-width: 0;
		display: flex;
		flex-direction: column;
		line-height: 1.1;
	}
	.hello small {
		font: 800 12px var(--font-body);
		color: rgba(255, 255, 255, 0.6);
	}
	.hello b {
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
		font: 20px var(--font-chunky);
		color: #ffcf4a;
	}
	.menu {
		margin-left: auto;
	}
	.center {
		flex: 1 0 auto;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 10px;
		padding-bottom: 10px;
	}
	h1 {
		margin: 6px 0 0;
		font: 64px/1 var(--font-chunky);
		color: #ffcf4a;
		letter-spacing: 1px;
		text-shadow:
			0 4px 0 #a8650a,
			0 0 30px rgba(255, 200, 80, 0.35);
	}
	.tag {
		margin: 0;
		font: 700 15px var(--font-body);
		color: rgba(255, 246, 230, 0.8);
		text-align: center;
	}
	.note {
		margin: 0;
		font: 700 14px var(--font-body);
		color: rgba(255, 255, 255, 0.6);
		text-align: center;
	}
	.note.small {
		font-size: 12px;
		max-width: 280px;
	}
	.content {
		flex: 1;
		min-height: 240px;
		display: flex;
		flex-direction: column;
		padding-top: 16px;
	}
	h2 {
		margin: 18px 0 10px;
		font: 18px var(--font-chunky);
		color: #fff;
		letter-spacing: 0.3px;
	}
	.games-head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
	}
	.all {
		display: flex;
		align-items: center;
		gap: 2px;
		padding: 4px 0 4px 10px;
		font: 800 13px var(--font-body);
		color: #ffcf4a;
		text-decoration: none;
	}
	.games {
		flex: 1;
		min-height: 0;
		display: flex;
		flex-flow: column wrap;
		align-content: flex-start;
		gap: 8px 40px;
		overflow: hidden;
		padding-bottom: 8px;
	}
	.tcard {
		display: flex;
		align-items: center;
		gap: 14px;
		padding: 10px 14px 10px 10px;
		border-radius: 18px;
		background: rgba(24, 8, 30, 0.85);
		color: #fff;
		text-decoration: none;
	}
	.meta {
		flex: 1;
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 6px;
	}
	.st {
		padding: 3px 10px;
		border-radius: 999px;
		font: 12px var(--font-chunky);
		letter-spacing: 0.6px;
		background: rgba(255, 255, 255, 0.1);
		color: rgba(255, 255, 255, 0.75);
	}
	.st.live {
		background: #159a5a;
		color: #fff;
	}
	.meta small {
		font: 800 11px var(--font-body);
		color: rgba(255, 255, 255, 0.55);
	}
	.empty {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 14px;
		padding: 22px 14px;
		border-radius: 18px;
	}
	.empty p {
		margin: 0;
		text-align: center;
		font: 700 14px var(--font-body);
		color: rgba(255, 255, 255, 0.65);
	}
</style>
