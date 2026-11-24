<!-- Local dev only: sign in with just a name, no Google. Styled like home's join row. -->
<script lang="ts">
	import type { Auth } from '#lib/client/auth.svelte.ts';
	let { auth }: { auth: Auth } = $props();
	let name = $state('');
</script>

{#if auth.devLoginEnabled}
	<form
		class="dev"
		onsubmit={(e) => {
			e.preventDefault();
			auth.devSignIn(name);
		}}
	>
		<label for="devname">DEV SIGN-IN <small>no Google, local only</small></label>
		<div class="row">
			<input id="devname" bind:value={name} placeholder="Your name" autocomplete="off" />
			<button disabled={!name.trim()}>ENTER</button>
		</div>
	</form>
{/if}

<style>
	.dev {
		display: flex;
		flex-direction: column;
		gap: 8px;
		padding: 12px 14px 14px;
		border-radius: 20px;
		background: rgba(24, 8, 30, 0.88);
	}
	label {
		font: 14px var(--font-chunky);
		letter-spacing: 1px;
		color: rgba(255, 255, 255, 0.7);
	}
	label small {
		margin-left: 4px;
		font: 700 12px var(--font-body);
		letter-spacing: 0;
		color: rgba(255, 255, 255, 0.45);
	}
	.row {
		display: flex;
		gap: 10px;
	}
	input {
		flex: 1;
		min-width: 0;
		height: 50px;
		padding: 0 14px;
		border: 0;
		border-radius: 14px;
		background: rgba(0, 0, 0, 0.35);
		box-shadow: inset 0 2px 0 rgba(0, 0, 0, 0.35);
		font: 18px var(--font-chunky);
		letter-spacing: 0.5px;
		color: #fff;
		outline: none;
	}
	input::placeholder {
		color: rgba(255, 255, 255, 0.3);
	}
	input:focus {
		box-shadow:
			inset 0 2px 0 rgba(0, 0, 0, 0.35),
			0 0 0 2px rgba(255, 207, 74, 0.6);
	}
	button {
		width: 92px;
		border: 0;
		border-radius: 14px;
		font: 18px var(--font-chunky);
		letter-spacing: 1px;
		color: #3a1d00;
		background: linear-gradient(#ffe066, #ffb21e);
		box-shadow: 0 4px 0 #a8650a;
	}
	button:active:not(:disabled) {
		transform: translateY(2px);
		box-shadow: 0 2px 0 #a8650a;
	}
	button:disabled {
		color: rgba(255, 255, 255, 0.5);
		background: rgba(255, 255, 255, 0.1);
		box-shadow: none;
	}
</style>
