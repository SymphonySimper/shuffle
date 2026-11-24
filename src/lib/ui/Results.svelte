<!-- End of a game: everyone ranked by net, the dealer among them, with a podium for the top three. -->
<script lang="ts" module>
	export type ResultRow = {
		userId: string;
		name: string;
		avatar: string | null;
		/** Chips in front of them at the end. */
		stack: number;
		debt: number;
		net: number;
	};
</script>

<script lang="ts">
	import { quality } from '#lib/client/quality.svelte.ts';
	import { DEALER_NAME } from '#lib/rules/client.ts';
	import Crown from './kit/Crown.svelte';
	import DealerAvatar from './table/DealerAvatar.svelte';
	import Avatar from './table/Avatar.svelte';

	let { players }: { players: ResultRow[] } = $props();

	// Every chip a player is up came from someone: whatever is left over went to the dealer.
	const dealerNet = $derived(-players.reduce((a, r) => a + r.net, 0));
	// The dealer is ranked with everyone else (behind players he ties with).
	type Entry = ResultRow & { dealer: boolean };
	const rows: Entry[] = $derived(
		[
			...players.map((p) => ({ ...p, dealer: false })),
			{
				userId: 'dealer',
				name: DEALER_NAME,
				avatar: null,
				stack: 0,
				debt: 0,
				net: dealerNet,
				dealer: true
			}
		].sort((a, b) => b.net - a.net || Number(a.dealer) - Number(b.dealer))
	);
	// His face says how the house did.
	const dealerFace = $derived(dealerNet > 0 ? 'cash' : dealerNet < 0 ? 'cry' : 'idle');
	const dealerNote = $derived(
		dealerNet > 0 ? 'interest and odd chips' : dealerNet < 0 ? 'got stiffed on loans' : 'broke even'
	);
	const sign = (n: number) => (n > 0 ? `+${n}` : `${n}`);
	// Podium order on screen: 2nd, 1st, 3rd.
	const podium = $derived(
		[rows[1], rows[0], rows[2]]
			.map((r, i) => (r ? { ...r, place: [2, 1, 3][i]! } : null))
			.filter((r) => r !== null)
	);
</script>

<div class="podium" class:calm={quality.low}>
	{#each podium as r (r.userId)}
		<div class="step p{r.place}">
			<div class="face">
				{#if r.place === 1}
					<!-- the winner: a slow sunburst behind, a crown floating just over their head -->
					<span class="halo" aria-hidden="true"></span>
					<span class="crown"><Crown size={50} /></span>
					{#if !quality.low}
						<span class="twinkle t1" aria-hidden="true"></span>
						<span class="twinkle t2" aria-hidden="true"></span>
						<span class="twinkle t3" aria-hidden="true"></span>
					{/if}
				{/if}
				{#if r.dealer}
					<DealerAvatar face={dealerFace} size={r.place === 1 ? 58 : 46} />
				{:else}
					<Avatar name={r.name} userId={r.userId} photo={r.avatar} size={r.place === 1 ? 58 : 46} />
				{/if}
			</div>
			<b class="nm">{r.name}</b>
			<span class="net" class:up={r.net > 0} class:down={r.net < 0}>{sign(r.net)}</span>
			<div class="plinth"><span>{r.place}</span></div>
		</div>
	{/each}
</div>

<ul class="list">
	{#each rows as r, i (r.userId)}
		<li>
			<span class="pos">{i + 1}</span>
			{#if r.dealer}
				<DealerAvatar face={dealerFace} size={34} />
			{:else}
				<Avatar name={r.name} userId={r.userId} photo={r.avatar} size={34} />
			{/if}
			<span class="who">
				<b>{r.name}</b>
				<small>
					{r.dealer
						? `the dealer · ${dealerNote}`
						: `${r.stack} chips${r.debt ? ` · owes ${r.debt}` : ''}`}
				</small>
			</span>
			<span class="net" class:up={r.net > 0} class:down={r.net < 0}>{sign(r.net)}</span>
		</li>
	{/each}
</ul>

<style>
	.podium {
		display: flex;
		justify-content: center;
		align-items: flex-end;
		gap: 10px;
		/* headroom for the winner's floating crown */
		padding: 50px 0 0;
	}
	.step {
		position: relative;
		width: 104px;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 4px;
	}
	.face {
		position: relative;
		display: grid;
		place-items: center;
	}
	.face > :global(:is(.avatar, .dealer-avatar)) {
		position: relative;
		z-index: 2;
	}
	/* amber rays turning slowly behind the winner, fading out at the edges */
	.halo {
		position: absolute;
		z-index: 0;
		left: 50%;
		top: 50%;
		width: 136px;
		height: 136px;
		margin: -68px 0 0 -68px;
		border-radius: 50%;
		background:
			radial-gradient(closest-side, rgba(255, 207, 74, 0.45), rgba(255, 207, 74, 0) 70%),
			repeating-conic-gradient(rgba(255, 207, 74, 0.32) 0 9deg, transparent 9deg 30deg);
		mask: radial-gradient(closest-side, #000 20%, transparent 92%);
		animation: spin 18s linear infinite;
		pointer-events: none;
	}
	/* the crown floats over their head, its band just tucked behind the tile */
	.crown {
		position: absolute;
		z-index: 1;
		left: 50%;
		top: -30px;
		margin-left: -25px;
		line-height: 0;
		filter: drop-shadow(0 3px 0 rgba(0, 0, 0, 0.35)) drop-shadow(0 0 10px rgba(255, 207, 74, 0.5));
		animation: float 2.6s ease-in-out infinite alternate;
	}
	.twinkle {
		position: absolute;
		z-index: 3;
		width: 12px;
		height: 12px;
		background: #fff6d0;
		clip-path: polygon(50% 0, 62% 38%, 100% 50%, 62% 62%, 50% 100%, 38% 62%, 0 50%, 38% 38%);
		filter: drop-shadow(0 0 4px #ffcf4a);
		animation: twinkle 2.2s ease-in-out infinite;
		pointer-events: none;
	}
	.t1 {
		left: -14px;
		top: -26px;
	}
	.t2 {
		right: -16px;
		top: -10px;
		width: 9px;
		height: 9px;
		animation-delay: 0.8s;
	}
	.t3 {
		left: -8px;
		bottom: 6px;
		width: 8px;
		height: 8px;
		animation-delay: 1.5s;
	}
	.calm .halo,
	.calm .crown {
		animation: none;
	}
	@keyframes spin {
		to {
			transform: rotate(360deg);
		}
	}
	@keyframes float {
		from {
			transform: translateY(1px) rotate(-9deg);
		}
		to {
			transform: translateY(-5px) rotate(-4deg);
		}
	}
	@keyframes twinkle {
		0%,
		100% {
			opacity: 0;
			transform: scale(0.3) rotate(0deg);
		}
		50% {
			opacity: 1;
			transform: scale(1) rotate(45deg);
		}
	}
	.nm {
		max-width: 100px;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font: 15px var(--font-chunky);
		color: #fff;
	}
	.plinth {
		align-self: stretch;
		margin-top: 4px;
		border-radius: 12px 12px 0 0;
		display: grid;
		place-items: center;
		background: linear-gradient(rgba(255, 255, 255, 0.16), rgba(255, 255, 255, 0.04));
		border-bottom: 0;
	}
	.plinth span {
		font: 26px var(--font-chunky);
		color: rgba(255, 255, 255, 0.5);
	}
	.p1 .plinth {
		height: 70px;
		background: linear-gradient(rgba(255, 207, 74, 0.45), rgba(255, 207, 74, 0.08));
	}
	.p1 .plinth span {
		color: #ffcf4a;
	}
	.p2 .plinth {
		height: 48px;
	}
	.p3 .plinth {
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
</style>
