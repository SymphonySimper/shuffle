<!--
	Change your display name: the name friends see at the table, in results
	and in game history. `welcome` is the first time, right after signing up:
	it offers the Google name as is, and closing keeps it.
-->
<script lang="ts">
	import { api } from '#convex/_generated/api.js';
	import { call } from '#lib/client/call.svelte.ts';
	import Sheet from './kit/Sheet.svelte';
	import Avatar from './table/Avatar.svelte';

	const MAX = 24;

	let {
		name,
		userId,
		photo = null,
		welcome = false,
		onclose
	}: {
		name: string;
		userId: string;
		photo?: string | null;
		welcome?: boolean;
		onclose: () => void;
	} = $props();

	// svelte-ignore state_referenced_locally
	let value = $state(name);
	let busy = $state(false);
	const clean = $derived(value.replace(/\s+/g, ' ').trim());
	const ok = $derived(clean.length > 0 && (welcome || clean !== name));

	async function keep(next: string) {
		busy = true;
		const saved = await call(api.users.setName, { name: next });
		busy = false;
		if (saved !== null) onclose();
	}
	function save(e: Event) {
		e.preventDefault();
		if (ok && !busy) keep(clean);
	}
	/** closing the welcome keeps the name you came with */
	const close = () => (welcome ? !busy && keep(name) : onclose());
</script>

<Sheet title={welcome ? 'Welcome!' : 'Your name'} onclose={close}>
	<form class="rename" onsubmit={save}>
		<Avatar name={clean || name} {userId} {photo} size={64} />
		<label for="display-name">
			{welcome ? 'What should friends call you?' : 'What friends see at the table'}
		</label>
		<div class="field">
			<input
				id="display-name"
				bind:value
				maxlength={MAX}
				autocomplete="nickname"
				autocapitalize="words"
				spellcheck="false"
				enterkeyhint="done"
			/>
			<span class="count" class:full={value.length >= MAX}>{value.length}/{MAX}</span>
		</div>
		<p>
			{welcome
				? 'You can change it later from the menu.'
				: 'A game already running keeps your old name until it ends.'}
		</p>
		<button class="btn-brass" disabled={!ok || busy}>{welcome ? "LET'S PLAY" : 'SAVE'}</button>
	</form>
</Sheet>

<style>
	.rename {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 12px;
		padding: 6px 0 4px;
	}
	label {
		font: 800 14px var(--font-body);
		color: rgba(255, 246, 230, 0.8);
	}
	.field {
		position: relative;
		align-self: stretch;
	}
	input {
		width: 100%;
		height: 56px;
		padding: 0 64px 0 16px;
		border: 0;
		border-radius: 16px;
		background: rgba(0, 0, 0, 0.35);
		box-shadow: inset 0 2px 0 rgba(0, 0, 0, 0.35);
		font: clamp(16px, 5vw, 22px) var(--font-chunky);
		letter-spacing: 0.5px;
		color: #fff;
		outline: none;
	}
	input:focus {
		box-shadow:
			inset 0 2px 0 rgba(0, 0, 0, 0.35),
			0 0 0 2px rgba(255, 207, 74, 0.6);
	}
	.count {
		position: absolute;
		right: 14px;
		top: 50%;
		transform: translateY(-50%);
		font: 13px var(--font-chunky);
		color: rgba(255, 255, 255, 0.4);
		pointer-events: none;
	}
	.count.full {
		color: #ffcf4a;
	}
	p {
		margin: 0;
		max-width: 300px;
		text-align: center;
		font: 700 13px/1.4 var(--font-body);
		color: rgba(255, 255, 255, 0.55);
	}
	.btn-brass {
		align-self: stretch;
		margin-top: 4px;
	}
</style>
