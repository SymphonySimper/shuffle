<!-- The end of a Pile-Up or Peek game: everyone by rounds won, the leaders crowned. -->
<script lang="ts">
	import Crown from '../kit/Crown.svelte';
	import Avatar from '../table/Avatar.svelte';

	let {
		players
	}: { players: { userId: string; name: string; avatar: string | null; wins: number }[] } =
		$props();
	const ranked = $derived(players.toSorted((a, b) => b.wins - a.wins));
	const top = $derived(ranked[0]?.wins ?? 0);
</script>

<ol class="standings">
	{#each ranked as p (p.userId)}
		<li class:lead={top > 0 && p.wins === top}>
			<Avatar name={p.name} userId={p.userId} photo={p.avatar} size={40} flat />
			<span class="nm">{p.name}</span>
			{#if top > 0 && p.wins === top}<span class="crown"><Crown size={22} /></span>{/if}
			<span class="wins">{p.wins}<small>{p.wins === 1 ? 'round' : 'rounds'}</small></span>
		</li>
	{/each}
</ol>

<style>
	.standings {
		margin: 0;
		padding: 0;
		list-style: none;
		display: grid;
		gap: 6px;
	}
	li {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 8px 12px;
		border-radius: 16px;
		background: rgba(255, 255, 255, 0.06);
	}
	li.lead {
		background: linear-gradient(rgba(255, 207, 74, 0.25), rgba(255, 178, 30, 0.12));
		box-shadow: inset 0 0 0 2px rgba(255, 207, 74, 0.6);
	}
	.nm {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font: 800 15px var(--font-body);
		color: #fff;
	}
	.crown {
		display: flex;
	}
	.wins {
		display: flex;
		align-items: baseline;
		gap: 4px;
		font: 22px var(--font-chunky);
		color: #ffcf4a;
	}
	.wins small {
		font: 700 12px var(--font-body);
		color: rgba(246, 234, 210, 0.7);
	}
</style>
