<!-- Dev only: the vote bar for every kind of vote, as it sits in a room's top bar. -->
<script lang="ts">
	import type { Id } from '#convex/_generated/dataModel.js';
	import type { Vote } from '#lib/rules/client.ts';
	import VoteBar from '#lib/ui/table/VoteBar.svelte';

	const now = Date.now();
	const names = new Map([
		['p1', 'Bilal'],
		['p2', 'Chitra']
	]);
	const avatars = new Map<string, string | null>();
	const vote = (type: Vote['type'], target: string | null): Vote => ({
		type,
		target,
		caller: 'p0',
		voters: ['p0', 'p2', 'p3'],
		yes: ['p0'],
		no: [],
		createdAt: now - 20_000,
		expiresAt: now + 40_000,
		turnNo: null,
		status: 'open',
		closedAt: null
	});
	const votes = [
		vote('kick', 'p1'),
		vote('skip', 'p2'),
		vote('end', null),
		vote('lock', null),
		vote('unlock', null)
	];
</script>

<main class="lounge min-h-dvh">
	<div class="relative mx-auto flex max-w-[420px] flex-col gap-4 p-4">
		{#each votes as v (v.type)}
			<VoteBar roomId={'dev' as Id<'rooms'>} vote={v} me="p2" {names} {avatars} />
		{/each}
	</div>
</main>
