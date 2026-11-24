<!--
	Signing in, pinned to the bottom of a signed-out screen (home, an invite):
	the dev sign-in when it is on, any error, and the white Google button.
-->
<script lang="ts">
	import type { Auth } from '#lib/client/auth.svelte.ts';
	import DevLogin from './DevLogin.svelte';

	let { auth, label = 'Sign in with Google' }: { auth: Auth; label?: string } = $props();
</script>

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
		{auth.starting ? 'Off to Google…' : label}
	</button>
</div>

<style>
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
	.err {
		margin: 0;
		text-align: center;
		color: #ff8a96;
		font: 700 14px var(--font-body);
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
	.google:active {
		transform: translateY(2px);
		box-shadow: 0 3px 0 #b8aaa0;
	}
	.google:disabled {
		opacity: 0.7;
	}
	.google svg {
		width: 26px;
		height: 26px;
	}
</style>
