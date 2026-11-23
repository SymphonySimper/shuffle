<script lang="ts">
	import { useQuery } from 'convex-svelte';
	import { fly } from 'svelte/transition';
	import { api } from '#convex/_generated/api.js';
	import type { Id } from '#convex/_generated/dataModel.js';
	import { call } from '#lib/client/call.svelte.ts';

	let { roomId, names }: { roomId: Id<'rooms'>; names: Map<string, string> } = $props();
	const EMOJI: Record<string, string> = {
		laugh: '😂',
		cry: '😭',
		angry: '😤',
		cool: '😎',
		thumbs: '👍',
		money: '🤑',
		skull: '💀',
		clap: '👏'
	};
	const recent = useQuery(api.social.recentEmotes, () => ({ roomId }));
	let open = $state(false);
	let now = $state(Date.now());
	$effect(() => {
		const t = setInterval(() => (now = Date.now()), 1000);
		return () => clearInterval(t);
	});
	// Show only the last few seconds; the server keeps a short list.
	const live = $derived((recent.data ?? []).filter((e) => now - e.at < 4_000));
	async function send(emote: string) {
		open = false;
		await call(api.social.emote, { roomId, emote });
	}
</script>

<div class="pointer-events-none fixed right-3 bottom-28 z-30 flex flex-col items-end gap-1">
	{#each live as e (e.id)}
		<div
			class="rounded-full bg-black/70 px-3 py-1 text-sm"
			in:fly={{ x: 30, duration: 200 }}
			out:fly={{ y: -20, duration: 300 }}
		>
			<span class="text-2xl">{EMOJI[e.emote]}</span>
			{names.get(e.userId) ?? ''}
		</div>
	{/each}
</div>
<div class="fixed right-3 bottom-3 z-30 flex flex-col items-end gap-2">
	{#if open}
		<div class="panel grid grid-cols-4 gap-2 p-2">
			{#each Object.entries(EMOJI) as [k, v] (k)}<button
					class="text-2xl active:scale-90"
					onclick={() => send(k)}
				>
					{v}
				</button>{/each}
		</div>
	{/if}
	<button
		class="grid size-11 place-items-center rounded-full bg-black/60 text-xl shadow-lg"
		onclick={() => (open = !open)}
		aria-label="Emotes"
	>
		😀
	</button>
</div>
