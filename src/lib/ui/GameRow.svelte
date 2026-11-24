<!-- One finished game: the table's code, how you did, when, and who was there. -->
<script lang="ts">
	import type { FunctionReturnType } from 'convex/server';
	import type { api } from '#convex/_generated/api.js';
	import Avatar from './table/Avatar.svelte';

	type Game = NonNullable<FunctionReturnType<typeof api.users.history>>[number];
	let { game, when, onclick }: { game: Game; when: string; onclick: () => void } = $props();

	const ORDINAL = ['1st', '2nd', '3rd'];
	const place = $derived(ORDINAL[game.place - 1] ?? `${game.place}th`);
	const signed = (n: number) => (n > 0 ? '+' : '') + n.toLocaleString('en-IN');
</script>

<button class="row" {onclick} aria-label="Results of the game at {game.code ?? 'a table'}, {when}">
	<div class="felt"><span>{game.code ?? '·····'}</span></div>
	<div class="mid">
		<b class:up={game.net > 0} class:down={game.net < 0}>
			{game.net === 0 ? 'Even' : signed(game.net)}
			{#if game.place === 1 && game.net > 0}<i class="crown" aria-label="Top of the table"></i>{/if}
		</b>
		<small>
			{when} · {game.net === 0 ? `${game.others + 1} players` : `${place} of ${game.others + 1}`}
		</small>
	</div>
	<div class="faces">
		{#each game.players as p (p.userId)}
			<Avatar name={p.name} userId={p.userId} photo={p.avatar} size={24} />
		{/each}
		{#if game.others > game.players.length}<em>+{game.others - game.players.length}</em>{/if}
	</div>
</button>

<style>
	.row {
		display: flex;
		align-items: center;
		gap: 12px;
		height: 58px;
		padding: 0 12px 0 10px;
		border: 0;
		border-radius: 16px;
		background: rgba(24, 8, 30, 0.85);
		color: #fff;
		text-align: left;
		transition: transform 0.12s;
	}
	.row:active {
		transform: scale(0.98);
	}
	.felt {
		flex: none;
		width: 62px;
		height: 36px;
		border-radius: 999px;
		display: grid;
		place-items: center;
		background: url(/art/felt.webp) center / 100% 100%;
		box-shadow:
			0 0 0 3px #5a3418,
			0 0 0 4px #12040a,
			inset 0 0 8px rgba(0, 0, 0, 0.55);
	}
	.felt span {
		font: 12px var(--font-chunky);
		letter-spacing: 1.5px;
		margin-right: -1.5px;
		color: rgba(255, 215, 106, 0.9);
		text-shadow: 0 1px 0 rgba(0, 0, 0, 0.45);
	}
	.mid {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 2px;
	}
	.mid b {
		display: flex;
		align-items: center;
		gap: 6px;
		font: 19px/1 var(--font-chunky);
		color: rgba(255, 255, 255, 0.85);
	}
	.mid b.up {
		color: #7fe6b0;
	}
	.mid b.down {
		color: #ff8a96;
	}
	.mid small {
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
		font: 800 11px var(--font-body);
		color: rgba(255, 255, 255, 0.55);
	}
	.crown {
		width: 14px;
		height: 11px;
		background: #ffcf4a;
		clip-path: polygon(0 100%, 0 20%, 27% 55%, 50% 0, 73% 55%, 100% 20%, 100% 100%);
		filter: drop-shadow(0 0 3px rgba(255, 207, 74, 0.6));
	}
	.faces {
		flex: none;
		display: flex;
		align-items: center;
	}
	.faces :global(.avatar) {
		border-width: 2px;
		box-shadow: none;
	}
	.faces :global(.avatar + .avatar) {
		margin-left: -7px;
	}
	.faces em {
		margin-left: 5px;
		font: 12px var(--font-chunky);
		font-style: normal;
		color: rgba(255, 255, 255, 0.7);
	}
</style>
