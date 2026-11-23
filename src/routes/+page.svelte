<script lang="ts">
	import { goto } from '$app/navigation';
	import { useAuth, useQuery } from 'convex-svelte';
	import { getContext } from 'svelte';
	import { api } from '#convex/_generated/api.js';
	import type { Auth } from '#lib/client/auth.svelte.ts';
	import DevLogin from '#lib/ui/DevLogin.svelte';
	import { CODE_LENGTH, isValidCode, normalizeCode } from '#lib/rules/client.ts';
	import Dealer from '#lib/ui/Dealer.svelte';

	const auth = getContext<Auth>('auth');
	const convexAuth = useAuth();
	const me = useQuery(api.users.me, () => (convexAuth.isAuthenticated ? {} : 'skip'));
	let code = $state('');
	const clean = $derived(normalizeCode(code));

	function join(e: Event) {
		e.preventDefault();
		if (isValidCode(clean)) goto(`/t/${clean}`);
	}
</script>

<main class="mx-auto flex min-h-dvh max-w-md flex-col items-center gap-6 px-5 pt-10 pb-12">
	<div class="relative flex h-44 w-full items-end justify-center">
		<div class="lamp-glow absolute inset-x-0 top-0 h-44 rounded-full"></div>
		<Dealer pose="idle" size={150} />
	</div>
	<header class="text-center">
		<h1 class="font-display text-5xl tracking-wide text-lamp drop-shadow">shuffle</h1>
		<p class="mt-2 text-ink/70">Cards with friends. No money, plenty of trash talk.</p>
	</header>

	{#if auth.isLoading}
		<p class="text-ink/60">Shuffling…</p>
	{:else if !auth.isAuthenticated}
		<button
			class="btn-brass w-full py-3 text-lg"
			disabled={auth.starting}
			onclick={() => auth.signInWithGoogle()}
		>
			{auth.starting ? 'Off to Google…' : 'Sign in with Google'}
		</button>
		{#if auth.error}<p class="text-cherry">{auth.error}</p>{/if}
		<DevLogin {auth} />
		<p class="text-center text-xs text-ink/50">
			Heads up: whoever runs this site can see the database, cards included. Play nice.
		</p>
	{:else}
		<p class="text-ink/80">Evening, <span class="text-lamp">{me.data?.name ?? '…'}</span>.</p>
		<a class="btn-brass w-full py-3 text-center text-lg" href="/create">New poker table</a>

		<form class="panel flex w-full flex-col gap-3" onsubmit={join}>
			<label for="code" class="text-sm text-ink/70">Got a code?</label>
			<div class="flex gap-2">
				<input
					id="code"
					bind:value={code}
					maxlength={CODE_LENGTH + 2}
					autocapitalize="characters"
					autocomplete="off"
					spellcheck="false"
					placeholder="ABC23"
					class="min-w-0 flex-1 rounded-xl border border-brass/40 bg-black/40 px-4 py-3 text-center font-mono text-2xl tracking-[0.4em] uppercase outline-none focus:border-lamp"
				/>
				<button class="btn-ghost" disabled={!isValidCode(clean)}>Join</button>
			</div>
		</form>

		{#if me.data?.rooms.length}
			<section class="w-full">
				<h2 class="mb-2 text-sm text-ink/60">Your tables</h2>
				<ul class="flex flex-col gap-2">
					{#each me.data.rooms.toReversed() as r (r.roomId)}
						<li>
							<a class="panel flex items-center justify-between py-3" href={`/t/${r.code}`}>
								<span class="font-mono text-lg tracking-widest">{r.code}</span>
								<span class="text-sm text-ink/60">
									{r.status === 'playing' ? 'In play' : 'Lobby'}
								</span>
							</a>
						</li>
					{/each}
				</ul>
			</section>
		{/if}
		<button class="text-sm text-ink/50 underline" onclick={() => auth.signOut()}>Sign out</button>
	{/if}

	<a class="mt-auto text-xs text-ink/40 underline" href="/privacy">Privacy</a>
</main>

<style>
	.lamp-glow {
		background: radial-gradient(closest-side, rgba(255, 212, 138, 0.35), transparent);
	}
</style>
