<script lang="ts">
	import { DEALER_NAME } from '#lib/rules/client.ts';
	import './layout.css';
	import { setupAuth, setupConvex, useConvexClient } from 'convex-svelte';
	import { PUBLIC_CONVEX_URL } from '$app/env/public';
	import { setContext } from 'svelte';
	import { createAuth } from '#lib/client/auth.svelte.ts';
	import { chromeIntentUrl, detectInAppBrowser, isAndroid } from '#lib/client/inAppBrowser.ts';
	import { outdated } from '#lib/client/call.svelte.ts';
	import { toasts } from '#lib/client/toast.svelte.ts';
	import { setupTransitions } from '#lib/client/transition.svelte.ts';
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
	setupTransitions();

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
		<p class="font-display text-2xl text-lamp">{DEALER_NAME} got new cards.</p>
		<button class="btn-brass" onclick={() => location.reload()}>Tap to reload</button>
	</main>
{:else}
	{@render children()}
{/if}

<div class="toasts" aria-live="polite">
	{#each toasts as t (t.id)}
		<div class="toast" class:error={t.kind === 'error'}>
			<span class="ic" aria-hidden="true">{t.kind === 'error' ? '!' : '✓'}</span>{t.text}
		</div>
	{/each}
</div>

<style>
	.toasts {
		position: fixed;
		left: 0;
		right: 0;
		top: 64px;
		z-index: 70;
		display: flex;
		justify-content: center;
		padding: 0 16px;
		pointer-events: none;
	}
	.toast {
		display: flex;
		align-items: center;
		gap: 10px;
		max-width: 380px;
		padding: 8px 16px 8px 8px;
		border-radius: 16px;
		/* a lighter plum than any card, ringed and lifted, so it never melts into what is under it */
		background: #3b1a4a;
		box-shadow:
			0 0 0 1.5px rgba(255, 255, 255, 0.16),
			0 3px 0 rgba(0, 0, 0, 0.45),
			0 14px 34px rgba(0, 0, 0, 0.65);
		color: #fff;
		font: 15px var(--font-chunky);
		letter-spacing: 0.3px;
		animation: toast-in 0.28s cubic-bezier(0.2, 1.3, 0.4, 1);
	}
	.ic {
		width: 26px;
		height: 26px;
		flex: none;
		display: grid;
		place-items: center;
		border-radius: 50%;
		font: 15px var(--font-chunky);
		color: #fff;
		background: #159a5a;
	}
	.error .ic {
		background: #d0213a;
	}
	.toast.error {
		background: #4a1830;
		box-shadow:
			0 0 0 1.5px rgba(255, 110, 130, 0.5),
			0 3px 0 rgba(0, 0, 0, 0.45),
			0 14px 34px rgba(0, 0, 0, 0.65);
	}
	@keyframes toast-in {
		from {
			opacity: 0;
			transform: translateY(-10px) scale(0.9);
		}
	}
</style>
