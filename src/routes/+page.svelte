<script lang="ts">
	import { goto } from '$app/navigation';
	import { useAuth, useQuery } from 'convex-svelte';
	import { getContext } from 'svelte';
	import { api } from '#convex/_generated/api.js';
	import type { Auth } from '#lib/client/auth.svelte.ts';
	import { felt, knownRooms, ready } from '#lib/client/transition.svelte.ts';
	import { CODE_LENGTH, isValidCode, normalizeCode } from '#lib/rules/client.ts';
	import DevLogin from '#lib/ui/DevLogin.svelte';
	import MenuSheet from '#lib/ui/kit/MenuSheet.svelte';
	import TrayChip from '#lib/ui/kit/TrayChip.svelte';
	import { ago } from '#lib/client/time.ts';
	import type { Id } from '#convex/_generated/dataModel.js';
	import GameRow from '#lib/ui/GameRow.svelte';
	import GameSheet from '#lib/ui/GameSheet.svelte';
	import Avatar from '#lib/ui/table/Avatar.svelte';
	import PCard from '#lib/ui/table/PCard.svelte';

	const auth = getContext<Auth>('auth');
	const convexAuth = useAuth();
	const me = useQuery(api.users.me, () => (convexAuth.isAuthenticated ? {} : 'skip'));
	// Let the page transition show us once the stats and tables are in.
	$effect(() => {
		if (me.data || me.error || !convexAuth.isAuthenticated) ready();
	});
	let code = $state('');
	const clean = $derived(normalizeCode(code));
	let menu = $state(false);
	let openGame = $state<Id<'games'> | null>(null);
	let focused = $state(false);

	function join(e: Event) {
		e.preventDefault();
		if (isValidCode(clean)) goto(`/t/${clean}`);
	}
	// A♠ and K♥ (suit * 13 + rank - 2)
	const ACE_SPADES = 3 * 13 + 12;
	const KING_HEARTS = 2 * 13 + 11;
	const hour = new Date().getHours();
	const greeting = hour < 12 ? 'Morning' : hour < 17 ? 'Afternoon' : 'Evening';
	// The chip pile on the stat tile grows with how far up you are.
	const pile = $derived.by(() => {
		const n = me.data?.chipsNet ?? 0;
		if (n >= 1000) return [5, 10, 25, 50];
		if (n >= 250) return [10, 25, 50];
		if (n > 0) return [25, 50];
		return [n < 0 ? 5 : 50];
	});
	// Ticks once a minute so "12m ago" stays true while the page sits open.
	let now = $state(Date.now());
	$effect(() => {
		const id = setInterval(() => (now = Date.now()), 60_000);
		return () => clearInterval(id);
	});
	const signed = (n: number) => (n > 0 ? '+' : '') + n.toLocaleString('en-IN');
</script>

<main class="lounge h-dvh overflow-hidden">
	<div class="col">
		<header class="top">
			{#if auth.isAuthenticated && me.data}
				<Avatar name={me.data.name} userId={me.data.userId} photo={me.data.avatar} size={40} />
				<div class="hello"><small>{greeting},</small><b>{me.data.name}</b></div>
			{/if}
			<button class="ib" aria-label="Menu" onclick={() => (menu = true)}>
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
			{#if menu}
				<MenuSheet label="Menu" onclose={() => (menu = false)}>
					<div class="grid">
						<a class="tile" href="/privacy">
							<svg
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								stroke-width="2.2"
								stroke-linecap="round"
								stroke-linejoin="round"
							>
								<path d="M12 3l7 3v6c0 4.5-3 7.7-7 9-4-1.3-7-4.5-7-9V6z" /><path
									d="M9 12l2 2 4-4"
								/>
							</svg>Privacy
						</a>
						{#if auth.isAuthenticated}
							<button class="tile red" onclick={() => ((menu = false), auth.signOut())}>
								<svg
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									stroke-width="2.2"
									stroke-linecap="round"
									stroke-linejoin="round"
								>
									<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H3" />
								</svg>Sign out
							</button>
						{/if}
					</div>
				</MenuSheet>
			{/if}
		</header>

		{#if auth.isLoading || (auth.isAuthenticated && !me.data)}
			<div class="center"><p class="note">Shuffling…</p></div>
		{:else if !auth.isAuthenticated}
			<!-- sign in: the logo in the middle, the buttons at the bottom -->
			<div class="center">
				<div class="hero" aria-hidden="true">
					<div class="fan">
						<div class="c c1"><PCard card={null} w={74} /></div>
						<div class="c c2"><PCard card={KING_HEARTS} w={74} /></div>
						<div class="c c3"><PCard card={ACE_SPADES} w={74} /></div>
					</div>
					<div class="chips">
						<span class="k1"><TrayChip d={50} size={40} /></span>
						<span class="k2"><TrayChip d={25} size={40} /></span>
						<span class="k3"><TrayChip d={5} size={40} /></span>
					</div>
				</div>
				<h1>shuffle</h1>
				<p class="tag">Cards with friends. No money, plenty of trash talk.</p>
				<p class="note small">
					Whoever runs this site can see the database, cards included. Play nice.
				</p>
			</div>
			<div class="bottom">
				<DevLogin {auth} />
				{#if auth.error}<p class="err">{auth.error}</p>{/if}
				<button class="google" disabled={auth.starting} onclick={() => auth.signInWithGoogle()}>
					<svg viewBox="0 0 48 48" aria-hidden="true">
						<path
							fill="#FFC107"
							d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"
						/><path
							fill="#FF3D00"
							d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
						/><path
							fill="#4CAF50"
							d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"
						/><path
							fill="#1976D2"
							d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"
						/>
					</svg>
					{auth.starting ? 'Off to Google…' : 'Sign in with Google'}
				</button>
			</div>
		{:else if me.data}
			<!-- home: your numbers and your tables; join and new table at the bottom -->
			<div class="content">
				<div class="stats">
					<div class="stat">
						<span
							class="slide"
							class:down={me.data.chipsNet < 0}
							class:rich={me.data.chipsNet >= 1000}
							style:--n={pile.length}
							aria-hidden="true"
						>
							{#each pile as d, i (i)}
								<span class="sc" style:--i={i}><TrayChip {d} size={30} /></span>
							{/each}
							{#if me.data.chipsNet >= 1000}<span class="glint"></span>{/if}
						</span>
						<div>
							<b class:up={me.data.chipsNet > 0} class:down={me.data.chipsNet < 0}>
								{signed(me.data.chipsNet)}
							</b><small>
								{me.data.gamesPlayed === 0
									? 'chips won so far'
									: me.data.chipsNet < 0
										? 'chips down overall'
										: 'chips up overall'}
							</small>
						</div>
					</div>
					<div class="stat">
						<div class="mini-cards" aria-hidden="true">
							<PCard card={null} w={22} /><PCard card={null} w={22} />
						</div>
						<div><b>{me.data.gamesPlayed}</b><small>games played</small></div>
					</div>
				</div>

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
						<div class="felt" style:view-transition-name={felt.code === r.code ? 'felt' : null}>
							<span>{r.code}</span>
						</div>
						<div class="meta">
							<span class="st" class:live={r.status === 'playing'}>
								{r.status === 'playing' ? 'IN PLAY' : 'LOBBY'}
							</span>
							<div class="faces">
								{#each r.players as p (p.userId)}
									<Avatar name={p.name} userId={p.userId} photo={p.avatar} size={26} />
								{/each}
								{#if r.seated > r.players.length}<em>+{r.seated - r.players.length}</em>{/if}
							</div>
							<small>{r.seated} seated</small>
						</div>
					</a>
				{/if}

				{#if me.data.recent.length}
					<div class="games-head">
						<h2>Recent games</h2>
						<a href="/history" class="all">
							View all<svg
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								stroke-width="3"
								stroke-linecap="round"
								stroke-linejoin="round"
							>
								<path d="M9 6l6 6-6 6" />
							</svg>
						</a>
					</div>
					<!-- as many rows as fit (up to three): the rest wrap into a hidden column -->
					<div class="games">
						{#each me.data.recent as g (g.gameId)}
							<GameRow game={g} when={ago(g.endedAt, now)} onclick={() => (openGame = g.gameId)} />
						{/each}
					</div>
				{:else if !me.data.table}
					<div class="empty">
						<div class="felt big"><span>?????</span></div>
						<p>No games yet. Start a table, or type a friend's code below.</p>
					</div>
				{/if}
			</div>

			<div class="bottom">
				<form class="join" onsubmit={join}>
					<div class="boxes" class:typing={focused || !!clean}>
						<input
							id="code"
							bind:value={code}
							maxlength={CODE_LENGTH + 2}
							autocapitalize="characters"
							autocomplete="off"
							spellcheck="false"
							aria-label="Table code"
							onfocus={() => (focused = true)}
							onblur={() => (focused = false)}
						/>
						{#if focused || clean}
							{#each { length: CODE_LENGTH } as _, i (i)}
								<span class="slot" class:filled={!!clean[i]} class:cursor={i === clean.length}>
									{clean[i] ?? ''}
								</span>
							{/each}
						{:else}
							<label for="code" class="prompt">
								<svg
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									stroke-width="2"
									stroke-linecap="round"
									stroke-linejoin="round"
								>
									<rect x="2" y="6" width="20" height="13" rx="3" /><path
										d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M8 15h8"
									/>
								</svg>
								<span>Got a code? <em>Tap to type</em></span>
							</label>
						{/if}
					</div>
					<button
						class="go"
						class:ready={isValidCode(clean)}
						disabled={!isValidCode(clean)}
						aria-label="Join"
					>
						{#if isValidCode(clean)}JOIN{:else}
							<svg
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								stroke-width="2.6"
								stroke-linecap="round"
								stroke-linejoin="round"
							>
								<path d="M5 12h14M13 6l6 6-6 6" />
							</svg>{/if}
					</button>
				</form>
				<a class="new" href="/create">NEW TABLE</a>
			</div>
		{/if}
	</div>
	{#if openGame}<GameSheet gameId={openGame} onclose={() => (openGame = null)} />{/if}
</main>

<style>
	.col {
		position: relative;
		z-index: 1;
		max-width: 420px;
		margin: 0 auto;
		height: 100dvh;
		padding: 14px 18px 0;
		display: flex;
		flex-direction: column;
	}
	.top {
		position: relative;
		display: flex;
		align-items: center;
		gap: 10px;
		min-height: 44px;
	}
	.hello {
		display: flex;
		flex-direction: column;
		line-height: 1.1;
	}
	.hello small {
		font: 800 12px var(--font-body);
		color: rgba(255, 255, 255, 0.6);
	}
	.hello b {
		font: 20px var(--font-chunky);
		color: #ffcf4a;
	}
	.ib {
		margin-left: auto;
		width: 40px;
		height: 40px;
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
	.center {
		flex: 1;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 10px;
		padding-bottom: 10px;
	}
	.hero {
		position: relative;
		width: 220px;
		height: 170px;
	}
	.fan {
		position: absolute;
		left: 50%;
		top: 0;
	}
	.c {
		position: absolute;
		transform-origin: 50% 120%;
		left: -37px;
	}
	.c1 {
		transform: rotate(-16deg);
	}
	.c2 {
		transform: rotate(-2deg) translateY(-6px);
	}
	.c3 {
		transform: rotate(13deg);
		animation: wiggle 3.2s ease-in-out infinite;
	}
	.chips {
		position: absolute;
		left: 50%;
		bottom: 0;
	}
	.chips span {
		position: absolute;
	}
	.k1 {
		left: -76px;
		bottom: 4px;
		transform: rotate(-12deg);
	}
	.k2 {
		left: 36px;
		bottom: 10px;
		transform: rotate(10deg);
	}
	.k3 {
		left: 56px;
		bottom: -6px;
		transform: rotate(-20deg);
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
	.err {
		margin: 0;
		color: #ff8a96;
		font: 700 14px var(--font-body);
	}
	/* the home screen never scrolls: this takes what is left and clips */
	.content {
		flex: 1;
		min-height: 0;
		display: flex;
		flex-direction: column;
		padding-top: 16px;
	}
	.stats {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 10px;
	}
	/* a stack slid across the felt: it arrives as one pile and fans out */
	.slide {
		position: relative;
		flex: none;
		width: calc(30px + (var(--n) - 1) * 7px);
		height: calc(30px + (var(--n) - 1) * 3px);
	}
	.sc {
		position: absolute;
		left: calc(var(--i) * 7px);
		bottom: calc(var(--i) * 3px);
		display: grid;
		filter: drop-shadow(-2px 1px 1px rgba(0, 0, 0, 0.35));
		animation: fan-out 0.45s cubic-bezier(0.2, 1, 0.3, 1) 0.15s backwards;
	}
	.slide.down .sc {
		opacity: 0.55;
		filter: grayscale(0.5);
	}
	.glint {
		position: absolute;
		right: -6px;
		top: -8px;
		width: 15px;
		height: 15px;
		background: #ffe680;
		filter: drop-shadow(0 0 4px rgba(255, 220, 100, 0.9));
		clip-path: polygon(50% 0, 62% 38%, 100% 50%, 62% 62%, 50% 100%, 38% 62%, 0 50%, 38% 38%);
		animation: twinkle 2.4s ease-in-out 0.8s infinite;
	}
	/* the stack arrives as one pile, then fans out sideways into place */
	@keyframes fan-out {
		from {
			transform: translate(calc(var(--i) * -7px), calc(var(--i) * 3px)) rotate(-20deg);
		}
	}
	.slide {
		animation: arrive 0.3s ease-out backwards;
	}
	@keyframes arrive {
		from {
			opacity: 0;
			transform: translateX(-10px);
		}
	}
	@keyframes twinkle {
		0%,
		55%,
		100% {
			opacity: 0.35;
			transform: scale(0.55) rotate(0deg);
		}
		72% {
			opacity: 1;
			transform: scale(1.15) rotate(45deg);
		}
	}
	.stat {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 12px;
		border-radius: 18px;
		background: rgba(24, 8, 30, 0.85);
	}
	.stat b {
		display: block;
		font: 26px/1 var(--font-chunky);
		color: #fff;
	}
	.stat b.up {
		color: #7fe6b0;
	}
	.stat b.down {
		color: #ff8a96;
	}
	.stat small {
		white-space: nowrap;
		font: 800 11px var(--font-body);
		color: rgba(255, 255, 255, 0.6);
	}
	.mini-cards {
		display: flex;
	}
	.mini-cards :global(.card + .card) {
		margin-left: -10px;
		transform: rotate(10deg);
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
	.all svg {
		width: 14px;
		height: 14px;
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
	.games > :global(*) {
		width: 100%;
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
	.felt {
		flex: none;
		width: 104px;
		height: 62px;
		border-radius: 999px;
		display: grid;
		place-items: center;
		background: url(/art/felt.webp) center / 100% 100%;
		box-shadow:
			0 0 0 4px #5a3418,
			0 0 0 5.5px #12040a,
			inset 0 0 14px rgba(0, 0, 0, 0.55);
	}
	.felt span {
		font: 19px var(--font-chunky);
		letter-spacing: 3px;
		margin-right: -3px;
		color: rgba(255, 215, 106, 0.92);
		text-shadow:
			0 1px 0 rgba(0, 0, 0, 0.45),
			0 0 8px rgba(255, 200, 80, 0.35);
	}
	.felt.big {
		width: 150px;
		height: 90px;
	}
	.felt.big span {
		color: rgba(255, 215, 106, 0.35);
		font-size: 22px;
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
	.faces {
		display: flex;
		align-items: center;
	}
	.faces :global(.avatar) {
		border-width: 2px;
		box-shadow: none;
	}
	.faces :global(.avatar + .avatar) {
		margin-left: -8px;
	}
	.faces em {
		margin-left: 6px;
		font: 13px var(--font-chunky);
		font-style: normal;
		color: rgba(255, 255, 255, 0.7);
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
	.bottom {
		position: sticky;
		bottom: 0;
		display: flex;
		flex-direction: column;
		align-items: stretch;
		gap: 12px;
		padding: 14px 0 calc(16px + env(safe-area-inset-bottom));
		isolation: isolate;
	}
	/* the fade spans the whole screen width, not just the centred column */
	.bottom::before {
		content: '';
		position: absolute;
		top: 0;
		bottom: 0;
		left: 50%;
		width: 100vw;
		transform: translateX(-50%);
		background: linear-gradient(180deg, rgba(30, 8, 48, 0), rgba(30, 8, 48, 0.92) 26px);
		z-index: -1;
		pointer-events: none;
	}
	.google {
		height: 60px;
		border-radius: 18px;
		border: 0;
		background: #fff;
		color: #1a0f14;
		font: 20px var(--font-chunky);
		letter-spacing: 0.3px;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 12px;
		box-shadow: 0 5px 0 #b8aaa0;
	}
	.google svg {
		width: 26px;
		height: 26px;
	}
	.join {
		display: flex;
		gap: 10px;
	}
	.boxes {
		position: relative;
		flex: 1;
		display: flex;
		gap: 6px;
	}
	.boxes input {
		position: absolute;
		inset: 0;
		opacity: 0;
		width: 100%;
		font-size: 16px;
		z-index: 2;
	}
	.boxes {
		min-height: 54px;
	}
	.boxes .slot {
		flex: 1;
		height: 54px;
		border-radius: 12px;
		background: rgba(255, 255, 255, 0.1);
		display: grid;
		place-items: center;
		font: 26px var(--font-chunky);
		color: #ffcf4a;
		pointer-events: none;
	}
	.boxes .slot.filled {
		background: rgba(255, 207, 74, 0.14);
	}
	.boxes:focus-within .slot.cursor {
		box-shadow: inset 0 0 0 2px #fff;
	}
	.prompt {
		position: absolute;
		inset: 0;
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 0 16px;
		border-radius: 14px;
		background: rgba(255, 255, 255, 0.1);
		color: #fff;
		pointer-events: none;
	}
	.prompt svg {
		width: 26px;
		height: 26px;
		flex: none;
		color: #ffcf4a;
	}
	.prompt span {
		font: 17px var(--font-chunky);
		letter-spacing: 0.3px;
	}
	.prompt em {
		font: 800 13px var(--font-body);
		font-style: normal;
		letter-spacing: 0;
		color: rgba(255, 255, 255, 0.65);
		margin-left: 4px;
	}
	.go {
		width: 78px;
		border-radius: 14px;
		border: 0;
		display: grid;
		place-items: center;
		font: 18px var(--font-chunky);
		color: rgba(255, 255, 255, 0.75);
		background: rgba(255, 255, 255, 0.1);
		transition:
			background 0.2s,
			color 0.2s;
	}
	.go svg {
		width: 24px;
		height: 24px;
	}
	.go.ready {
		color: #fff;
		background: linear-gradient(#3fd68a, #159a5a);
		box-shadow: 0 4px 0 #0c5a33;
		animation: go-pop 0.3s cubic-bezier(0.2, 1.4, 0.4, 1);
	}
	@keyframes go-pop {
		from {
			transform: scale(0.85);
		}
	}
	.new {
		height: 64px;
		border-radius: 20px;
		display: grid;
		place-items: center;
		font: 26px var(--font-chunky);
		letter-spacing: 1px;
		color: #3a1d00;
		background: linear-gradient(#ffe066, #ffb21e);
		box-shadow:
			0 6px 0 #a8650a,
			inset 0 3px 0 rgba(255, 255, 255, 0.5);
		text-decoration: none;
	}
	@keyframes wiggle {
		50% {
			transform: rotate(16deg) translateY(-3px);
		}
	}
</style>
