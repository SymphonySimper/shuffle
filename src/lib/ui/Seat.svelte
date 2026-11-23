<script lang="ts">
	import type { PublicPlayer } from '#lib/rules/client.ts';
	import Card from './Card.svelte';

	let {
		player,
		toAct,
		button,
		waitedMs,
		avatar,
		onclick
	}: {
		player: PublicPlayer;
		toAct: boolean;
		button: boolean;
		waitedMs: number;
		avatar: string | null;
		onclick: () => void;
	} = $props();

	const waited = $derived(
		waitedMs > 20_000
			? `${Math.floor(waitedMs / 60_000)}m ${Math.floor((waitedMs % 60_000) / 1000)}s`
			: null
	);
	const status = $derived(
		player.folded
			? 'Folded'
			: player.allIn
				? 'All in'
				: player.status === 'sitting_out'
					? 'Sitting out'
					: player.stackValue === 0 && !player.inHand
						? 'Broke'
						: null
	);
</script>

<button
	class="seat"
	class:turn={toAct}
	class:out={player.folded || player.status === 'sitting_out'}
	{onclick}
>
	<div class="flex items-center gap-1.5">
		{#if avatar}
			<img src={avatar} alt="" class="size-6 rounded-full" referrerpolicy="no-referrer" />
		{:else}
			<span class="grid size-6 place-items-center rounded-full bg-wood text-xs">
				{player.name[0]}
			</span>
		{/if}
		<span class="max-w-[5.5rem] truncate text-xs font-semibold">{player.name}</span>
		{#if button}<span class="dealer-btn">D</span>{/if}
	</div>
	<div class="flex items-center justify-between gap-2 text-xs">
		<span class="font-mono text-lamp">{player.stackValue}</span>
		{#if player.debt > 0}<span class="rounded bg-cherry/80 px-1 text-[10px]">
				owes {player.debt}
			</span>{/if}
	</div>
	{#if status}<span class="text-[10px] text-ink/60">{status}</span>{/if}
	{#if toAct && waited}<span class="text-[10px] text-lamp">waiting {waited}</span>{/if}
	{#if player.streetBet > 0}<span class="bet">{player.streetBet}</span>{/if}
	{#if player.shown}
		<div class="mt-1 flex gap-0.5">
			{#each player.shown as c (c)}<Card card={c} size="sm" />{/each}
		</div>
	{:else if player.inHand && !player.folded}
		<div class="mt-1 flex gap-0.5"><Card size="sm" /><Card size="sm" /></div>
	{/if}
</button>

<style>
	.seat {
		position: relative;
		display: flex;
		min-width: 5.5rem;
		flex-direction: column;
		align-items: center;
		gap: 1px;
		border-radius: 0.9rem;
		border: 1px solid rgb(212 169 60 / 0.3);
		background: rgb(18 12 9 / 0.85);
		padding: 0.3rem 0.5rem;
		transition: transform 0.2s;
	}
	.turn {
		border-color: #ffd48a;
		box-shadow: 0 0 0 2px rgb(255 212 138 / 0.5);
		transform: scale(1.06);
	}
	.out {
		opacity: 0.55;
	}
	.dealer-btn {
		display: grid;
		place-items: center;
		width: 1.1rem;
		height: 1.1rem;
		border-radius: 9999px;
		background: #fbf6ea;
		color: #1a1310;
		font-size: 0.6rem;
		font-weight: 900;
	}
	.bet {
		position: absolute;
		bottom: -0.9rem;
		border-radius: 9999px;
		background: #d4a93c;
		color: #1a1310;
		padding: 0 0.4rem;
		font-size: 0.65rem;
		font-weight: 800;
	}
</style>
