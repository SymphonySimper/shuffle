<!--
	The showdown, full screen: the board, then every shown hand ranked best
	first. Winners are gold, your row is cream. The bottom bar leaves the
	table, moves on (a skip vote, BORROW when you are bust, SEE TABLE when
	you can't vote) and sends reactions.
-->
<script lang="ts" module>
	import type { Card } from '#lib/rules/client.ts';

	export type ShowdownRow = {
		userId: string;
		name: string;
		photo: string | null;
		cards: Card[];
		hand: string;
		won: number;
		place: number;
		me: boolean;
	};
	export type ShowdownVoter = { userId: string; name: string; photo: string | null; done: boolean };
	/** next: vote to skip; ready: voted; borrow: bust, borrow first; hide: can't vote, just look */
	export type ShowdownAction = 'next' | 'ready' | 'borrow' | 'hide';
</script>

<script lang="ts">
	import { quality } from '#lib/client/quality.svelte.ts';
	import Crown from '../kit/Crown.svelte';
	import Icon from '../kit/Icon.svelte';
	import Sheet from '../kit/Sheet.svelte';
	import { driftOut, fadeIn, fadeOut, popIn, popOut } from '../motion';
	import Avatar from './Avatar.svelte';
	import DealerAvatar from './DealerAvatar.svelte';
	import { EMOJI } from './emotes';
	import PCard from './PCard.svelte';

	let {
		handNo,
		board,
		lit,
		rows,
		voters,
		action,
		drainMs,
		drainKey,
		bubbles,
		onaction,
		onleave,
		onemote = null
	}: {
		handNo: number;
		board: Card[];
		lit: Set<Card>;
		rows: ShowdownRow[];
		voters: ShowdownVoter[];
		action: ShowdownAction;
		/** time left before the next hand is dealt */
		drainMs: number;
		drainKey: number;
		bubbles: Map<string, { id: string; char: string }>;
		onaction: () => void;
		onleave: () => void;
		onemote?: ((emote: string) => void) | null;
	} = $props();

	const tight = $derived(rows.length > 6);
	const split = $derived(rows.filter((r) => r.won > 0 && r.place === 1).length > 1);
	const ready = $derived(voters.filter((v) => v.done).length);
	let boardBox = $state(0);
	const boardW = $derived(
		Math.max(40, Math.min(tight ? 50 : 58, Math.floor(((boardBox || 300) - 4 * 7) / 5)))
	);
	const pairW = $derived(tight ? 32 : 36);

	let asking = $state(false);
	let picking = $state(false);
</script>

<div
	class="showdown lounge"
	class:calm={quality.low}
	role="dialog"
	aria-label="Showdown"
	data-testid="showdown"
	in:fadeIn
	out:fadeOut
>
	<div class="col column">
		<header class="head">
			<span class="hno" aria-hidden="true"></span>
			<h2>SHOWDOWN</h2>
			<span class="hno">#{handNo}</span>
		</header>

		<div class="board" bind:clientWidth={boardBox}>
			{#each board as c (c)}
				<PCard card={c} w={boardW} win={lit.has(c)} lose={!lit.has(c)} />
			{/each}
		</div>
		{#if split}<p class="split">SPLIT POT</p>{/if}

		<ol class="rows" class:tight>
			{#each rows as r, i (r.userId)}
				{@const bubble = bubbles.get(r.userId)}
				<li class="rw" class:won={r.won > 0} class:me={r.me} style:--i={i}>
					<span class="place">{r.place}</span>
					<span class="avw">
						{#if r.won > 0}<span class="crown"><Crown size={30} /></span>{/if}
						<Avatar
							name={r.name}
							userId={r.userId}
							photo={r.photo}
							size={r.won > 0 ? (tight ? 40 : 44) : tight ? 34 : 38}
						/>
						{#if bubble}
							{#key bubble.id}
								<span class="bubble" in:popIn out:driftOut>{bubble.char}</span>
							{/key}
						{/if}
					</span>
					<span class="txt">
						<b>{r.name}</b>
						<small>{r.hand}</small>
					</span>
					<span class="pair">
						{#each r.cards as c (c)}
							<PCard card={c} w={r.won > 0 ? pairW + 4 : pairW} win={r.won > 0 && lit.has(c)} />
						{/each}
					</span>
					{#if r.won > 0}<span class="takes">+{r.won}</span>{/if}
				</li>
			{/each}
		</ol>

		<div class="foot">
			{#if voters.length}
				<div class="ready" aria-label="Who is ready for the next hand">
					<span class="faces">
						{#each voters as v (v.userId)}
							<span class="voter" class:done={v.done}>
								<Avatar name={v.name} userId={v.userId} photo={v.photo} size={26} />
								{#if v.done}<i in:popIn>✓</i>{/if}
							</span>
						{/each}
					</span>
					<small>
						{action === 'ready' ? 'Waiting for the others' : `${ready} of ${voters.length} ready`}
					</small>
				</div>
			{/if}
			<div class="bar">
				<button class="btn-red sq" aria-label="Leave the table" onclick={() => (asking = true)}>
					<Icon name="leave" size={26} stroke={2.6} />
				</button>
				<button
					class="go {action === 'ready'
						? 'btn-green'
						: action === 'hide'
							? 'btn-ghost'
							: 'btn-brass'}"
					aria-disabled={action === 'ready'}
					onclick={onaction}
				>
					{action === 'borrow'
						? 'BORROW'
						: action === 'ready'
							? 'READY'
							: action === 'hide'
								? 'SEE TABLE'
								: 'NEXT HAND'}
					{#key drainKey}
						<span class="drain" style:--ms="{drainMs}ms"></span>
					{/key}
				</button>
				{#if onemote}
					<div class="emotes">
						{#if picking}
							<div class="picker" in:popIn={{ start: 0.6 }} out:popOut>
								{#each Object.entries(EMOJI) as [k, v] (k)}
									<button onclick={() => ((picking = false), onemote(k))}>{v}</button>
								{/each}
							</div>
						{/if}
						<button
							class="btn-ghost sq"
							aria-label="Reactions"
							onclick={() => (picking = !picking)}
						>
							<Icon name="smile" size={26} stroke={2.2} />
						</button>
					</div>
				{/if}
			</div>
		</div>
	</div>
</div>

{#if asking}
	<Sheet onclose={() => (asking = false)}>
		<div class="leave">
			<DealerAvatar face="cry" size={72} />
			<h3>LEAVE THE TABLE?</h3>
			<p>Your chips stay in this game. Sit down again and they're yours.</p>
			<div class="actions">
				<button class="btn-red" onclick={() => ((asking = false), onleave())}>
					<Icon name="leave" size={24} stroke={2.6} /> LEAVE
				</button>
				<button class="btn-ghost" onclick={() => (asking = false)}>STAY</button>
			</div>
		</div>
	</Sheet>
{/if}

<style>
	.showdown {
		position: fixed;
		inset: 0;
		z-index: 40;
	}
	.showdown::before {
		background: repeating-conic-gradient(
			from 0deg at 50% 22%,
			#ffd6ff 0 5deg,
			transparent 5deg 15deg
		);
		mask: radial-gradient(circle at 50% 22%, transparent 10%, #000 30%, transparent 75%);
	}
	.col {
		height: 100%;
		display: flex;
		flex-direction: column;
		padding-top: calc(10px + env(safe-area-inset-top));
		padding-bottom: calc(22px + env(safe-area-inset-bottom));
	}
	.head {
		flex: none;
		display: flex;
		align-items: center;
		height: 48px;
	}
	.head h2 {
		flex: 1;
		margin: 0;
		text-align: center;
		font: clamp(20px, 6vw, 26px) var(--font-chunky);
		letter-spacing: 1.5px;
		color: #ffcf4a;
		text-shadow: 0 2px 0 #a8650a;
	}
	.hno {
		width: 44px;
		text-align: right;
		font: 14px var(--font-chunky);
		letter-spacing: 1px;
		color: rgba(255, 255, 255, 0.5);
	}
	.board {
		flex: none;
		display: flex;
		justify-content: center;
		gap: 7px;
		padding-top: 6px;
	}
	.split {
		flex: none;
		margin: 10px 0 0;
		text-align: center;
		font: 15px var(--font-chunky);
		letter-spacing: 1.5px;
		color: #ffcf4a;
		text-shadow: 0 2px 0 #a8650a;
	}

	.rows {
		flex: 0 1 auto;
		min-height: 0;
		overflow-y: auto;
		list-style: none;
		margin: 0 -12px;
		padding: 22px 12px 12px;
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	.rows.tight {
		gap: 6px;
		padding-top: 18px;
	}
	.rw {
		position: relative;
		flex: none;
		min-height: 68px;
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 6px 12px 6px 10px;
		border-radius: 20px;
		background: rgba(24, 8, 30, 0.88);
		animation: deal-in 0.4s cubic-bezier(0.2, 1.3, 0.4, 1) calc(var(--i) * 0.07s) backwards;
	}
	.tight .rw {
		min-height: 58px;
		gap: 9px;
	}
	.calm .rw {
		animation: none;
	}
	@keyframes deal-in {
		from {
			opacity: 0;
			transform: translateY(-12px) scale(0.92);
		}
	}
	.place {
		width: 14px;
		flex: none;
		text-align: center;
		font: 16px var(--font-chunky);
		color: rgba(255, 255, 255, 0.4);
	}
	.avw {
		position: relative;
		flex: none;
		display: grid;
	}
	.avw :global(.avatar) {
		border-width: 2px;
		box-shadow: none;
	}
	.crown {
		position: absolute;
		z-index: 1;
		left: 50%;
		top: -17px;
		margin-left: -15px;
		line-height: 0;
		transform: rotate(-10deg);
		filter: drop-shadow(0 2px 0 rgba(0, 0, 0, 0.35));
	}
	.bubble {
		position: absolute;
		z-index: 2;
		right: -14px;
		top: -16px;
		font-size: 24px;
		line-height: 1;
		pointer-events: none;
	}
	.txt {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 1px;
	}
	.txt b {
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	/* a hand name wraps to a second line rather than lose the words that decide it */
	.txt small {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
	}
	.txt b {
		font: clamp(15px, 4.4vw, 17px) / 1.15 var(--font-chunky);
		letter-spacing: 0.2px;
		color: #fff;
	}
	.txt small {
		font: 800 clamp(11px, 3.3vw, 12.5px) / 1.2 var(--font-body);
		color: rgba(255, 255, 255, 0.66);
	}
	.pair {
		flex: none;
		display: flex;
		padding-right: 2px;
	}
	.pair :global(.card:first-child) {
		transform: rotate(-5deg);
	}
	.pair :global(.card + .card) {
		margin-left: -12px;
		transform: rotate(6deg) translateY(1px);
	}

	/* winners: gold */
	.rw.won {
		min-height: 80px;
		background: linear-gradient(rgba(120, 80, 0, 0.94), rgba(70, 40, 0, 0.94));
		box-shadow:
			0 0 0 2px #ffcf4a,
			0 0 24px 4px rgba(255, 200, 60, 0.38);
	}
	.tight .rw.won {
		min-height: 68px;
	}
	.won .place {
		color: #ffcf4a;
	}
	.won .txt b {
		font-size: clamp(17px, 5vw, 20px);
	}
	.won .txt small {
		font: clamp(13px, 3.9vw, 15px) / 1.15 var(--font-chunky);
		letter-spacing: 0.7px;
		text-transform: uppercase;
		color: #ffe39a;
	}
	.takes {
		position: absolute;
		right: -5px;
		top: -11px;
		padding: 2px 11px;
		border-radius: 999px;
		font: 17px/1.2 var(--font-chunky);
		color: #3a1d00;
		background: linear-gradient(#ffe066, #ffb21e);
		box-shadow: 0 2px 0 #a8650a;
		transform: rotate(5deg);
	}

	/* you: cream, like the cards */
	.rw.me {
		background: linear-gradient(170deg, #fffdf6, #f1e6d0);
		box-shadow:
			0 4px 0 #b8a580,
			0 8px 16px rgba(0, 0, 0, 0.35);
	}
	.me .place {
		color: #a8650a;
	}
	.me .txt b {
		color: #2a0c38;
	}
	.me .txt small {
		color: rgba(42, 12, 56, 0.72);
	}
	.me .avw :global(.avatar) {
		border-color: #2a0c38;
	}
	/* you won: a gold row with a cream rim */
	.rw.won.me {
		background: linear-gradient(rgba(120, 80, 0, 0.94), rgba(70, 40, 0, 0.94));
		box-shadow:
			0 0 0 4px #fff3d6,
			0 0 0 6px #ffcf4a,
			0 0 26px 6px rgba(255, 200, 60, 0.4);
	}
	.won.me .place {
		color: #ffcf4a;
	}
	.won.me .txt b {
		color: #fff3d6;
	}
	.won.me .txt small {
		color: #ffe39a;
	}
	.won.me .avw :global(.avatar) {
		border-color: #fff3d6;
	}

	.foot {
		flex: none;
		margin-top: auto;
		padding-top: 10px;
		display: flex;
		flex-direction: column;
		gap: 12px;
	}
	.ready {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: 6px 10px;
	}
	.faces {
		display: flex;
		gap: 7px;
	}
	.voter {
		position: relative;
		opacity: 0.45;
		transition: opacity 0.2s;
	}
	.voter.done {
		opacity: 1;
	}
	.voter :global(.avatar) {
		border-width: 2px;
		box-shadow: none;
	}
	.voter i {
		position: absolute;
		right: -5px;
		bottom: -5px;
		width: 15px;
		height: 15px;
		border-radius: 50%;
		background: #3ddc84;
		color: #062012;
		font: 900 10px/15px var(--font-body);
		font-style: normal;
		text-align: center;
	}
	.ready small {
		flex: none;
		font: 800 12px/1 var(--font-body);
		letter-spacing: 0.3px;
		color: rgba(255, 255, 255, 0.6);
	}
	.bar {
		display: flex;
		align-items: center;
		gap: 10px;
	}
	.sq {
		width: 64px;
		padding: 0;
		flex: none;
	}
	.go {
		position: relative;
		flex: 1;
		min-width: 0;
		overflow: hidden;
	}
	.go[aria-disabled='true'] {
		pointer-events: none;
	}
	.drain {
		position: absolute;
		left: 0;
		bottom: 0;
		width: 100%;
		height: 5px;
		background: rgba(0, 0, 0, 0.28);
		transform-origin: left;
		animation: drain var(--ms) linear forwards;
	}
	@keyframes drain {
		to {
			transform: scaleX(0);
		}
	}
	.emotes {
		position: relative;
	}
	.picker {
		position: absolute;
		transform-origin: 100% 100%;
		right: 0;
		bottom: 76px;
		display: grid;
		grid-template-columns: repeat(4, 44px);
		gap: 4px;
		padding: 8px;
		border-radius: 16px;
		background: rgba(24, 8, 30, 0.96);
		z-index: 5;
	}
	.picker button {
		font-size: 26px;
		background: none;
		border: 0;
	}

	.leave {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 12px;
		padding: 10px var(--gutter) calc(24px + env(safe-area-inset-bottom));
		text-align: center;
	}
	.leave h3 {
		margin: 6px 0 0;
		font: 26px var(--font-chunky);
		letter-spacing: 1px;
		color: #ffcf4a;
		text-shadow: 0 2px 0 #a8650a;
	}
	.leave p {
		margin: 0;
		max-width: 300px;
		font: 700 15px/1.4 var(--font-body);
		color: rgba(255, 246, 230, 0.8);
	}
	.actions {
		align-self: stretch;
		display: flex;
		flex-direction: column;
		gap: 14px;
		margin-top: 8px;
	}
</style>
