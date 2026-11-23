<script lang="ts">
	import { api } from '#convex/_generated/api.js';
	import type { Id } from '#convex/_generated/dataModel.js';
	import { call } from '#lib/client/call.svelte.ts';
	import type { Vote } from '#lib/rules/client.ts';

	let {
		roomId,
		vote,
		me,
		names
	}: { roomId: Id<'rooms'>; vote: Vote; me: string; names: Map<string, string> } = $props();

	let now = $state(Date.now());
	$effect(() => {
		const t = setInterval(() => (now = Date.now()), 1000);
		return () => clearInterval(t);
	});
	const left = $derived(Math.max(0, Math.ceil((vote.expiresAt - now) / 1000)));
	const target = $derived(vote.target ? (names.get(vote.target) ?? 'someone') : '');
	const title = $derived(
		{
			kick: `Kick ${target}?`,
			skip: `Skip ${target}'s turn?`,
			end: 'End the game?',
			lock: 'Lock the door?',
			unlock: 'Unlock the door?'
		}[vote.type]
	);
	const need = $derived(Math.floor(vote.voters.length / 2) + 1);
	const voted = $derived(vote.yes.includes(me) || vote.no.includes(me));
	const canVote = $derived(vote.voters.includes(me) && !voted);
</script>

<div class="panel flex items-center gap-3 border-lamp/50 py-2">
	<div class="flex-1">
		<p class="font-semibold">{title}</p>
		<p class="text-xs text-ink/60">
			{names.get(vote.caller) ?? 'Someone'} asked · {vote.yes.length} yes, {vote.no.length} no · {need}
			passes it now · {left}s
		</p>
	</div>
	{#if canVote}
		<button
			class="btn-brass px-4 py-1.5"
			onclick={() => call(api.votes.cast, { roomId, yes: true })}
		>
			Yes
		</button>
		<button
			class="btn-ghost px-4 py-1.5"
			onclick={() => call(api.votes.cast, { roomId, yes: false })}
		>
			No
		</button>
	{/if}
</div>
