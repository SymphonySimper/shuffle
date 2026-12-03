<!--
	The end of every hand or round, in every game, full screen: a title, what
	the game shows on top (poker's board), then everyone ranked, the winners
	gold, your row cream, whoever is out of it dimmed at the bottom. The game
	fills in each row's right side. The foot shows who is ready and when the
	deal comes; the bar leaves the table, moves on (NEXT votes for the next
	deal, SEE TABLE when you can't vote) and sends reactions. Telly pulls it
	up out of his screen (`from`).
-->
<script lang="ts" module>
	export type RoundEndRow = {
		userId: string;
		name: string;
		photo: string | null;
		/** null: out of it (folded, knocked out) */
		place: number | null;
		won: boolean;
		/** what they won, on a badge */
		takes?: string | null;
		me: boolean;
		/** folded or knocked out: dimmed */
		out: boolean;
		/** the line under the name */
		note: string;
	};
	export type RoundEndVoter = { userId: string; name: string; photo: string | null; done: boolean };
	/** next: vote for the next deal; ready: voted; hide: can't vote, just look */
	export type RoundEndAction = 'next' | 'ready' | 'hide';
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import { ticking } from '#lib/client/clock.svelte.ts';
	import { quality } from '#lib/client/quality.svelte.ts';
	import { readyLine } from '../format';
	import Crown from '../kit/Crown.svelte';
	import Icon from '../kit/Icon.svelte';
	import LeaveSheet from '../kit/LeaveSheet.svelte';
	import { driftOut, fadeOut, growFrom, popIn } from '../motion';
	import Avatar from './Avatar.svelte';
	import EmotePicker from './EmotePicker.svelte';

	let {
		no,
		title,
		label,
		testid = 'round-end',
		next = 'NEXT HAND',
		rows,
		voters,
		action,
		dealAt,
		from = null,
		bubbles,
		onaction,
		onleave,
		seated,
		onemote = null,
		top,
		side
	}: {
		/** the hand or round number */
		no: number;
		title: string;
		/** what a screen reader calls it */
		label: string;
		testid?: string;
		/** the vote button: NEXT HAND, NEXT ROUND */
		next?: string;
		rows: RoundEndRow[];
		voters: RoundEndVoter[];
		action: RoundEndAction;
		/** when the next deal goes ahead even if not everyone is ready (ms): once half are */
		dealAt: number | null;
		/** where it grows from: Telly's screen (client px) */
		from?: [number, number] | null;
		bubbles: Map<string, { id: string; char: string }>;
		onaction: () => void;
		onleave: () => void;
		/** has a seat (leaving keeps their place) rather than watching */
		seated: boolean;
		onemote?: ((emote: string) => void) | null;
		/** under the title: what the game shows of the hand (poker's board) */
		top?: Snippet<[tight: boolean]>;
		/** each row's right side */
		side?: Snippet<[row: RoundEndRow, tight: boolean]>;
	} = $props();

	const tight = $derived(rows.length > 6);
	const ready = $derived(voters.filter((v) => v.done).length);
	const clock = ticking(1000);
	const status = $derived(readyLine(ready, voters.length, dealAt, clock.now));

	let asking = $state(false);
	let picking = $state(false);
</script>

<div
	class="end lounge"
	class:calm={quality.low}
	role="dialog"
	aria-label={label}
	data-testid={testid}
	in:growFrom={{ at: from }}
	out:fadeOut
>
	<div class="col column">
		<header class="head">
			<span class="no" aria-hidden="true"></span>
			<h2>{title}</h2>
			<span class="no">#{no}</span>
		</header>

		{@render top?.(tight)}

		<ol class="rows" class:tight>
			{#each rows as r, i (r.userId)}
				{@const bubble = bubbles.get(r.userId)}
				<li class="rw" class:won={r.won} class:me={r.me} class:out={r.out} style:--i={i}>
					<span class="place">{r.place ?? '–'}</span>
					<span class="avw">
						{#if r.won}<span class="crown"><Crown size={30} /></span>{/if}
						<Avatar
							name={r.name}
							userId={r.userId}
							photo={r.photo}
							size={r.won ? (tight ? 40 : 44) : tight ? 34 : 38}
							flat
						/>
						{#if bubble}
							{#key bubble.id}
								<span class="bubble" in:popIn out:driftOut>{bubble.char}</span>
							{/key}
						{/if}
					</span>
					<span class="txt">
						<b>{r.name}</b>
						<small>{r.note}</small>
					</span>
					{@render side?.(r, tight)}
					{#if r.takes}<span class="takes">{r.takes}</span>{/if}
				</li>
			{/each}
		</ol>

		<div class="foot">
			{#if voters.length}
				<div class="ready" aria-label="Who is ready for the next deal">
					<span class="faces">
						{#each voters as v (v.userId)}
							<span class="voter" class:done={v.done}>
								<Avatar name={v.name} userId={v.userId} photo={v.photo} size={26} flat />
								{#if v.done}<i in:popIn>✓</i>{/if}
							</span>
						{/each}
					</span>
					<small>{status}</small>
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
					{action === 'ready'
						? voters.length > ready
							? `WAITING FOR ${voters.length - ready}`
							: 'DEALING'
						: action === 'hide'
							? 'SEE TABLE'
							: next}
				</button>
				{#if onemote}
					<div class="emotes">
						{#if picking}
							<EmotePicker onpick={(k) => ((picking = false), onemote(k))} />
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
	<LeaveSheet
		from={seated ? 'seat' : 'watching'}
		onleave={() => ((asking = false), onleave())}
		onclose={() => (asking = false)}
	/>
{/if}

<style>
	.end {
		position: fixed;
		inset: 0;
		z-index: 40;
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
	.no {
		width: 44px;
		text-align: right;
		font: 14px var(--font-chunky);
		letter-spacing: 1px;
		color: rgba(255, 255, 255, 0.5);
	}

	.rows {
		flex: 0 1 auto;
		min-height: 0;
		overflow-y: auto;
		list-style: none;
		/* room for the winner's glow: a scrolling list clips sideways too */
		margin: 0 -30px;
		padding: 22px 30px 12px;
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
	/* out of it: there, but dimmed */
	.rw.out {
		min-height: 0;
		opacity: 0.62;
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
	.me .avw {
		--avatar-ring: #2a0c38;
	}
	/* what a game puts on the right of a row (`side`) reads its ink from here */
	.rw {
		--row-ink: #fff;
	}
	.rw.me {
		--row-ink: #2a0c38;
	}
	.rw.won.me {
		--row-ink: #fff3d6;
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
	.won.me .avw {
		--avatar-ring: #fff3d6;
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
		flex: 1;
		min-width: 0;
	}
	.go[aria-disabled='true'] {
		pointer-events: none;
	}
	.emotes {
		position: relative;
	}
</style>
