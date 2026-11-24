<!-- End of a game: a podium for the top three, everyone's net, and what the house made. -->
<script lang="ts">
	import type { PublicView } from '#lib/rules/client.ts';
	import TrayChip from './kit/TrayChip.svelte';
	import Avatar from './table/Avatar.svelte';

	let { view, avatars }: { view: PublicView; avatars: Map<string, string | null> } = $props();

	const rows = $derived(
		view.players
			.map((p) => ({
				userId: p.userId,
				name: p.name,
				stack: p.stackValue,
				debt: p.debt,
				net: p.stackValue - view.startingStack - p.debt
			}))
			.sort((a, b) => b.net - a.net)
	);
	const dealerNet = $derived(-rows.reduce((a, r) => a + r.net, 0));
	const sign = (n: number) => (n > 0 ? `+${n}` : `${n}`);
	// Podium order on screen: 2nd, 1st, 3rd.
	const podium = $derived(
		[rows[1], rows[0], rows[2]]
			.map((r, i) => (r ? { ...r, place: [2, 1, 3][i]! } : null))
			.filter((r) => r !== null)
	);
</script>

<div class="podium">
	{#each podium as r (r.userId)}
		<div class="step p{r.place}">
			{#if r.place === 1}<span class="crown" aria-hidden="true">👑</span>{/if}
			<Avatar
				name={r.name}
				userId={r.userId}
				photo={avatars.get(r.userId) ?? null}
				size={r.place === 1 ? 58 : 46}
			/>
			<b class="nm">{r.name}</b>
			<span class="net" class:up={r.net > 0} class:down={r.net < 0}>{sign(r.net)}</span>
			<div class="block"><span>{r.place}</span></div>
		</div>
	{/each}
</div>

<ul class="list">
	{#each rows as r, i (r.userId)}
		<li>
			<span class="pos">{i + 1}</span>
			<Avatar name={r.name} userId={r.userId} photo={avatars.get(r.userId) ?? null} size={34} />
			<span class="who">
				<b>{r.name}</b>
				<small>{r.stack} chips{r.debt ? ` · owes ${r.debt}` : ''}</small>
			</span>
			<span class="net" class:up={r.net > 0} class:down={r.net < 0}>{sign(r.net)}</span>
		</li>
	{/each}
	<li class="house">
		<span class="pos"></span>
		<span class="chip"><TrayChip d={50} size={34} /></span>
		<span class="who">
			<b>The house</b>
			<small>
				{dealerNet > 0
					? 'interest and odd chips'
					: dealerNet < 0
						? 'got stiffed on loans'
						: 'broke even'}
			</small>
		</span>
		<span class="net" class:up={dealerNet > 0} class:down={dealerNet < 0}>{sign(dealerNet)}</span>
	</li>
</ul>

<style>
	.podium {
		display: flex;
		justify-content: center;
		align-items: flex-end;
		gap: 10px;
		padding: 18px 0 0;
	}
	.step {
		position: relative;
		width: 104px;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 4px;
	}
	.crown {
		position: absolute;
		top: -22px;
		font-size: 24px;
		transform: rotate(-8deg);
	}
	.nm {
		max-width: 100px;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font: 15px var(--font-chunky);
		color: #fff;
	}
	.block {
		align-self: stretch;
		margin-top: 4px;
		border-radius: 12px 12px 0 0;
		display: grid;
		place-items: center;
		background: linear-gradient(rgba(255, 255, 255, 0.16), rgba(255, 255, 255, 0.04));
		border: 1.5px solid rgba(255, 255, 255, 0.14);
		border-bottom: 0;
	}
	.block span {
		font: 26px var(--font-chunky);
		color: rgba(255, 255, 255, 0.5);
	}
	.p1 .block {
		height: 70px;
		background: linear-gradient(rgba(255, 207, 74, 0.45), rgba(255, 207, 74, 0.08));
		border-color: rgba(255, 207, 74, 0.6);
	}
	.p1 .block span {
		color: #ffcf4a;
	}
	.p2 .block {
		height: 48px;
	}
	.p3 .block {
		height: 34px;
	}
	.net {
		padding: 2px 10px;
		border-radius: 999px;
		font: 15px var(--font-chunky);
		letter-spacing: 0.3px;
		background: rgba(255, 255, 255, 0.1);
		color: rgba(255, 255, 255, 0.8);
		white-space: nowrap;
	}
	.net.up {
		background: rgba(63, 214, 138, 0.18);
		color: #7fe6b0;
	}
	.net.down {
		background: rgba(255, 90, 106, 0.16);
		color: #ff8a96;
	}
	.list {
		list-style: none;
		margin: 0;
		padding: 12px 0 4px;
		border-top: 1.5px solid rgba(255, 255, 255, 0.1);
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	li {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 8px 10px;
		border-radius: 14px;
		background: rgba(255, 255, 255, 0.04);
	}
	li :global(.avatar) {
		border-width: 2px;
		box-shadow: none;
	}
	.pos {
		width: 16px;
		text-align: center;
		font: 15px var(--font-chunky);
		color: rgba(255, 255, 255, 0.45);
	}
	.who {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
	}
	.who b {
		font: 16px/1.1 var(--font-chunky);
		color: #fff;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.who small {
		font: 700 11px var(--font-body);
		color: rgba(255, 255, 255, 0.55);
	}
	.house {
		margin-top: 4px;
		border: 1.5px dashed rgba(255, 255, 255, 0.14);
		background: none;
	}
	.chip {
		display: grid;
	}
</style>
