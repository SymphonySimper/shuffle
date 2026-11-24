<!-- A finished game's standings, opened from a row in Recent games or Past games. -->
<script lang="ts">
	import { useQuery } from 'convex-svelte';
	import { api } from '#convex/_generated/api.js';
	import type { Id } from '#convex/_generated/dataModel.js';
	import { clock, dayHeading } from '#lib/client/time.ts';
	import Sheet from './kit/Sheet.svelte';
	import Results from './Results.svelte';

	let { gameId, onclose }: { gameId: Id<'games'>; onclose: () => void } = $props();
	const game = useQuery(api.users.game, () => ({ gameId }));
</script>

<Sheet title={game.data?.code ? `Table ${game.data.code}` : 'Game'} {onclose}>
	{#if game.data}
		<p class="when">{dayHeading(game.data.endedAt)} · {clock(game.data.endedAt)}</p>
		<Results players={game.data.players} />
	{:else if game.data === null}
		<p class="when">This game is gone.</p>
	{:else}
		<p class="when">Shuffling…</p>
	{/if}
</Sheet>

<style>
	.when {
		margin: -4px 0 12px;
		font: 800 13px var(--font-body);
		color: rgba(255, 255, 255, 0.6);
	}
</style>
