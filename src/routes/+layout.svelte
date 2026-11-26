<script lang="ts">
	import { DEALER_NAME } from '#lib/rules/client.ts';
	import './layout.css';
	import { setupAuth, setupConvex, useConvexClient, useQuery } from 'convex-svelte';
	import { api } from '#convex/_generated/api.js';
	import { PUBLIC_CONVEX_URL } from '$app/env/public';
	import { setContext } from 'svelte';
	import { createAuth } from '#lib/client/auth.svelte.ts';
	import { chromeIntentUrl, detectInAppBrowser, isAndroid } from '#lib/client/inAppBrowser.ts';
	import { outdated } from '#lib/client/call.svelte.ts';
	import { toasts } from '#lib/client/toast.svelte.ts';
	import { setupTransitions } from '#lib/client/transition.svelte.ts';
	import favicon from '#lib/assets/favicon.svg';
	import Notice from '#lib/ui/kit/Notice.svelte';
	import NameSheet from '#lib/ui/NameSheet.svelte';
	import { MIN_SCREEN } from '#lib/ui/table/screen.ts';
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
	/** a new account is asked its name once, on whatever page it signed in */
	const welcome = useQuery(api.users.welcome, () => (auth.isAuthenticated ? {} : 'skip'));
	let welcomed = $state(false);

	const ua = navigator.userAgent;
	const inApp = detectInAppBrowser(ua);
	const android = isAndroid(ua);
	let screenW = $state(Infinity);
	let screenH = $state(Infinity);
	let typing = $state(false);
	const isField = (t: EventTarget | null) =>
		t instanceof HTMLElement && t.matches('input, textarea, [contenteditable]');
	const tooSmall = $derived(screenW < MIN_SCREEN.width || (screenH < MIN_SCREEN.height && !typing));
	let copied = $state(false);
	async function copyLink() {
		await navigator.clipboard?.writeText(location.href);
		copied = true;
	}
</script>

<svelte:window
	bind:innerWidth={screenW}
	bind:innerHeight={screenH}
	onfocusin={(e) => (typing = isField(e.target))}
	onfocusout={() => (typing = false)}
	oncontextmenu={(e) => isField(e.target) || e.preventDefault()}
	ondragstart={(e) => e.preventDefault()}
/>

<svelte:head>
	<title>shuffle</title>
	<link rel="icon" href={favicon} />
	<link rel="apple-touch-icon" href="/apple-touch-icon.png" />
	<meta name="theme-color" content="#120c09" />
</svelte:head>

{#if inApp}
	<Notice
		face="focus"
		title="Open this in your browser"
		text="This app's built-in browser can't sign in with Google. Open the link in {android
			? 'Chrome'
			: 'Safari'} and you'll land right back at the table."
	>
		{#if android}
			<a class="btn-brass" href={chromeIntentUrl(location.href)}>OPEN IN CHROME</a>
		{/if}
		<button class={android ? 'btn-ghost' : 'btn-brass'} onclick={copyLink}>
			{copied ? 'LINK COPIED' : 'COPY LINK'}
		</button>
	</Notice>
{:else if tooSmall}
	<Notice
		face="meh"
		title="Not enough room"
		text="The table doesn't fit on a screen this small. Turn your phone upright, or make the window bigger."
	/>
{:else if outdated.value}
	<Notice face="happy" title="{DEALER_NAME} got new cards" text="A new version is out.">
		<button class="btn-brass" onclick={() => location.reload()}>TAP TO RELOAD</button>
	</Notice>
{:else}
	{@render children()}
	{#if welcome.data && !welcomed}
		<NameSheet
			welcome
			name={welcome.data.name}
			userId={welcome.data.userId}
			photo={welcome.data.avatar}
			onclose={() => (welcomed = true)}
		/>
	{/if}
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
