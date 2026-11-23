<script lang="ts">
	import { goto } from '$app/navigation';
	import { useAuth, useQuery } from 'convex-svelte';
	import { getContext } from 'svelte';
	import { api } from '#convex/_generated/api.js';
	import type { Auth } from '#lib/client/auth.svelte.ts';
	import { CODE_LENGTH, isValidCode, normalizeCode } from '#lib/rules/client.ts';
	import DevLogin from '#lib/ui/DevLogin.svelte';
	import TrayChip from '#lib/ui/kit/TrayChip.svelte';
	import Avatar from '#lib/ui/table/Avatar.svelte';
	import PCard from '#lib/ui/table/PCard.svelte';

	const auth = getContext<Auth>('auth');
	const convexAuth = useAuth();
	const me = useQuery(api.users.me, () => (convexAuth.isAuthenticated ? {} : 'skip'));
	let code = $state('');
	const clean = $derived(normalizeCode(code));
	let input = $state<HTMLInputElement>();

	function join(e: Event) {
		e.preventDefault();
		if (isValidCode(clean)) goto(`/t/${clean}`);
	}
	// A♠ and K♥ (suit * 13 + rank - 2)
	const ACE_SPADES = 3 * 13 + 12;
	const KING_HEARTS = 2 * 13 + 11;
</script>

<main class="lounge min-h-dvh">
	<div class="col">
		{#if auth.isAuthenticated && me.data}
			<div class="who">
				<Avatar name={me.data.name} userId={me.data.userId} photo={me.data.avatar} size={36} />
				<span>Evening, <b>{me.data.name}</b></span>
				<button class="out" onclick={() => auth.signOut()}>Sign out</button>
			</div>
		{/if}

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

		{#if auth.isLoading}
			<p class="note">Shuffling…</p>
		{:else if !auth.isAuthenticated}
			<p class="note small">
				Whoever runs this site can see the database, cards included. Play nice.
			</p>
		{:else}
			<form class="join" onsubmit={join}>
				<label for="code">Got a code?</label>
				<div class="row">
					<div class="boxes">
						<input
							id="code"
							bind:this={input}
							bind:value={code}
							maxlength={CODE_LENGTH + 2}
							autocapitalize="characters"
							autocomplete="off"
							spellcheck="false"
							aria-label="Table code"
						/>
						{#each { length: CODE_LENGTH } as _, i (i)}
							<span class:filled={!!clean[i]} class:cursor={i === clean.length}>
								{clean[i] ?? ''}
							</span>
						{/each}
					</div>
					<button class="go" disabled={!isValidCode(clean)} aria-label="Join">JOIN</button>
				</div>
			</form>

			{#if me.data?.rooms.length}
				<section class="tables">
					<h2>Your tables</h2>
					{#each me.data.rooms.toReversed() as r (r.roomId)}
						<a href={`/t/${r.code}`}>
							<b>{r.code}</b>
							<span class="st" class:live={r.status === 'playing'}>
								{r.status === 'playing' ? 'IN PLAY' : 'LOBBY'}
							</span>
						</a>
					{/each}
				</section>
			{/if}
		{/if}

		<div class="spacer"></div>
		<div class="bottom">
			{#if !auth.isLoading && !auth.isAuthenticated}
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
				{#if auth.error}<p class="err">{auth.error}</p>{/if}
				<DevLogin {auth} />
			{:else if auth.isAuthenticated}
				<a class="new" href="/create">NEW TABLE</a>
			{/if}
			<a class="privacy" href="/privacy">Privacy</a>
		</div>
	</div>
</main>

<style>
	.col {
		position: relative;
		z-index: 1;
		max-width: 420px;
		margin: 0 auto;
		min-height: 100dvh;
		padding: 18px 18px 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 14px;
	}
	.who {
		align-self: stretch;
		display: flex;
		align-items: center;
		gap: 10px;
		font: 700 14px var(--font-body);
		color: rgba(255, 255, 255, 0.85);
	}
	.who b {
		color: #ffcf4a;
	}
	.out {
		margin-left: auto;
		font: 800 12px var(--font-body);
		color: rgba(255, 255, 255, 0.6);
		background: none;
		border: 0;
		text-decoration: underline;
	}
	.hero {
		position: relative;
		width: 220px;
		height: 170px;
		margin-top: 18px;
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
		font: 700 14px var(--font-body);
		color: rgba(255, 255, 255, 0.6);
		text-align: center;
	}
	.note.small {
		font-size: 12px;
	}
	.err {
		color: #ff8a96;
		font: 700 14px var(--font-body);
	}
	.google {
		align-self: stretch;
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
	.new {
		align-self: stretch;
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
	.join {
		align-self: stretch;
		padding: 14px;
		border-radius: 20px;
		background: rgba(24, 8, 30, 0.85);
		border: 1.5px solid rgba(255, 255, 255, 0.12);
	}
	.join label {
		display: block;
		margin-bottom: 10px;
		font: 800 13px var(--font-body);
		color: rgba(255, 255, 255, 0.7);
	}
	.row {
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
	}
	.boxes span {
		flex: 1;
		height: 54px;
		border-radius: 12px;
		background: rgba(0, 0, 0, 0.35);
		border: 2px solid rgba(255, 255, 255, 0.14);
		display: grid;
		place-items: center;
		font: 26px var(--font-chunky);
		color: #ffcf4a;
		pointer-events: none;
	}
	.boxes span.filled {
		border-color: rgba(255, 207, 74, 0.6);
	}
	.boxes:focus-within span.cursor {
		border-color: #fff;
	}
	.go {
		width: 78px;
		border-radius: 14px;
		border: 0;
		font: 18px var(--font-chunky);
		color: #fff;
		background: linear-gradient(#3fd68a, #159a5a);
		box-shadow: 0 4px 0 #0c5a33;
	}
	.go:disabled {
		opacity: 0.35;
	}
	.tables {
		align-self: stretch;
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	.tables h2 {
		margin: 6px 0 2px;
		font: 800 13px var(--font-body);
		color: rgba(255, 255, 255, 0.65);
	}
	.tables a {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 12px 16px;
		border-radius: 16px;
		background: rgba(24, 8, 30, 0.85);
		border: 1.5px solid rgba(255, 255, 255, 0.12);
		color: #fff;
		text-decoration: none;
	}
	.tables b {
		font: 22px var(--font-chunky);
		letter-spacing: 4px;
		color: #ffcf4a;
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
	.spacer {
		flex: 1;
	}
	.bottom {
		position: sticky;
		bottom: 0;
		align-self: stretch;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 10px;
		padding: 14px 0 calc(6px + env(safe-area-inset-bottom));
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
	.privacy {
		font: 700 12px var(--font-body);
		color: rgba(255, 255, 255, 0.45);
	}
	@keyframes wiggle {
		50% {
			transform: rotate(16deg) translateY(-3px);
		}
	}
</style>
