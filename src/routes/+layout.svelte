<script lang="ts">
	import './layout.css';
	import { setupAuth, setupConvex, useConvexClient } from 'convex-svelte';
	import { PUBLIC_CONVEX_URL } from '$app/env/public';
	import { setContext } from 'svelte';
	import { createAuth } from '#lib/client/auth.svelte.ts';
	import { chromeIntentUrl, detectInAppBrowser, isAndroid } from '#lib/client/inAppBrowser.ts';
	import { outdated } from '#lib/client/call.svelte.ts';
	import { toasts } from '#lib/client/toast.svelte.ts';
	import favicon from '#lib/assets/favicon.svg';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	setupConvex(PUBLIC_CONVEX_URL);
	const auth = createAuth(useConvexClient(), PUBLIC_CONVEX_URL);
	setupAuth(() => ({
		isLoading: auth.isLoading,
		isAuthenticated: auth.isAuthenticated,
		fetchAccessToken: auth.fetchAccessToken
	}));
	setContext('auth', auth);

	const ua = navigator.userAgent;
	const inApp = detectInAppBrowser(ua);
	let copied = $state(false);
	async function copyLink() {
		await navigator.clipboard?.writeText(location.href);
		copied = true;
	}
</script>

<svelte:head>
	<title>shuffle</title>
	<link rel="icon" href={favicon} />
	<meta name="theme-color" content="#120c09" />
</svelte:head>

{#if inApp}
	<main
		class="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-5 p-6 text-center"
	>
		<h1 class="font-display text-3xl text-lamp">Open this in your browser</h1>
		<p class="text-ink/80">
			This app's built-in browser can't sign in with Google. Open the link in
			{isAndroid(ua) ? 'Chrome' : 'Safari'} and you'll land right back at the table.
		</p>
		{#if isAndroid(ua)}
			<a class="btn-brass" href={chromeIntentUrl(location.href)}>Open in Chrome</a>
		{/if}
		<button class="btn-ghost" onclick={copyLink}>{copied ? 'Link copied' : 'Copy link'}</button>
	</main>
{:else if outdated.value}
	<main class="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
		<p class="font-display text-2xl text-lamp">The house got new cards.</p>
		<button class="btn-brass" onclick={() => location.reload()}>Tap to reload</button>
	</main>
{:else}
	{@render children()}
{/if}

<div class="pointer-events-none fixed inset-x-0 top-3 z-50 flex flex-col items-center gap-2 px-4">
	{#each toasts as t (t.id)}
		<div class="rounded-full bg-black/80 px-4 py-2 text-sm text-ink shadow-lg">{t.text}</div>
	{/each}
</div>
