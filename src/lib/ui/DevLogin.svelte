<script lang="ts">
	import type { Auth } from '#lib/client/auth.svelte.ts';
	let { auth }: { auth: Auth } = $props();
	let name = $state('');
</script>

{#if auth.devLoginEnabled}
	<form
		class="panel flex w-full flex-col gap-2 border-dashed"
		onsubmit={(e) => {
			e.preventDefault();
			auth.devSignIn(name);
		}}
	>
		<label for="devname" class="text-xs text-ink/60">Local dev sign-in (no Google)</label>
		<div class="flex gap-2">
			<input
				id="devname"
				bind:value={name}
				placeholder="Name"
				class="min-w-0 flex-1 rounded-xl border-[1.5px] border-white/20 bg-black/40 px-3 py-2 text-white"
			/>
			<button class="btn-ghost" disabled={!name.trim()}>Enter</button>
		</div>
	</form>
{/if}
