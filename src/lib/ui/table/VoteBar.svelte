<!-- A vote in progress: who it's about, the question, the ballots so far, the clock, and your yes/no. -->
<script lang="ts">
	import Icon from '../kit/Icon.svelte';
	import { api } from '#convex/_generated/api.js';
	import type { Id } from '#convex/_generated/dataModel.js';
	import { call } from '#lib/client/call.svelte.ts';
	import type { Vote } from '#lib/rules/client.ts';
	import Avatar from './Avatar.svelte';
	import { onMount } from 'svelte';
	import { play } from '#lib/client/sound.svelte.ts';

	let {
		roomId,
		vote,
		me,
		names,
		avatars
	}: {
		roomId: Id<'rooms'>;
		vote: Vote;
		me: string;
		names: Map<string, string>;
		avatars: Map<string, string | null>;
	} = $props();

	onMount(() => play('vote', { volume: 0.5 }));
	let now = $state(Date.now());
	$effect(() => {
		const t = setInterval(() => (now = Date.now()), 500);
		return () => clearInterval(t);
	});
	const total = $derived(vote.expiresAt - vote.createdAt);
	const left = $derived(Math.max(0, vote.expiresAt - now));
	const target = $derived(vote.target ? (names.get(vote.target) ?? 'them') : '');
	const question = $derived(
		{
			kick: `KICK ${target}?`,
			skip: `SKIP ${target}?`,
			end: 'END THE GAME?',
			lock: 'LOCK THE DOOR?',
			unlock: 'UNLOCK THE DOOR?'
		}[vote.type].toUpperCase()
	);
	const ballots = $derived(
		vote.voters.map((v) => (vote.yes.includes(v) ? 'y' : vote.no.includes(v) ? 'n' : ''))
	);
	const canVote = $derived(
		vote.voters.includes(me) && !vote.yes.includes(me) && !vote.no.includes(me)
	);
	const R = 12;
	const C = 2 * Math.PI * R;
</script>

<div class="vote" role="status">
	{#if vote.target}
		<div class="who">
			<Avatar
				name={target}
				userId={vote.target}
				photo={avatars.get(vote.target) ?? null}
				size={36}
			/>
			<span class="badge" class:red={vote.type === 'kick'}>
				<Icon name={vote.type === 'kick' ? 'kick' : 'skip'} size={12} stroke={3} />
			</span>
		</div>
	{:else}
		<div class="who icon">
			<Icon name={vote.type === 'end' ? 'flag' : vote.type === 'lock' ? 'lock' : 'unlock'} />
		</div>
	{/if}
	<div class="mid">
		<b>{question}</b>
		<div class="pips">
			{#each ballots as b, i (i)}<i class={b}></i>{/each}
		</div>
	</div>
	<div class="timer">
		<svg viewBox="0 0 30 30">
			<circle
				cx="15"
				cy="15"
				r={R}
				fill="none"
				stroke="rgba(255,255,255,.15)"
				stroke-width="3"
			/><circle
				cx="15"
				cy="15"
				r={R}
				fill="none"
				stroke="#ffcf4a"
				stroke-width="3"
				stroke-linecap="round"
				stroke-dasharray={C}
				stroke-dashoffset={C * (1 - left / total)}
			/>
		</svg>
		<span>{Math.ceil(left / 1000)}</span>
	</div>
	{#if canVote}
		<button
			class="vbtn no"
			aria-label="Vote no"
			onclick={() => call(api.votes.cast, { roomId, yes: false })}
		>
			<svg viewBox="0 0 24 24" fill="none" stroke="#ff8a96" stroke-width="3" stroke-linecap="round">
				<path d="M6 6l12 12M18 6L6 18" />
			</svg>
		</button>
		<button
			class="vbtn yes"
			aria-label="Vote yes"
			onclick={() => call(api.votes.cast, { roomId, yes: true })}
		>
			<svg
				viewBox="0 0 24 24"
				fill="none"
				stroke="#fff"
				stroke-width="3"
				stroke-linecap="round"
				stroke-linejoin="round"
			>
				<path d="M5 12l5 5 9-10" />
			</svg>
		</button>
	{/if}
</div>

<style>
	.vote {
		height: 52px;
		border-radius: 18px;
		padding: 0 6px 0 8px;
		display: flex;
		align-items: center;
		gap: 8px;
		background: rgba(24, 8, 30, 0.95);
		box-shadow: 0 6px 18px rgba(0, 0, 0, 0.45);
		color: #fff;
	}
	.who {
		position: relative;
		flex: none;
	}
	.who.icon {
		width: 36px;
		height: 36px;
		display: grid;
		place-items: center;
		border-radius: 12px;
		color: #ffcf4a;
		background: rgba(255, 207, 74, 0.14);
	}
	.badge {
		position: absolute;
		right: -6px;
		bottom: -5px;
		width: 20px;
		height: 20px;
		display: grid;
		place-items: center;
		border-radius: 50%;
		color: #3a1d00;
		background: linear-gradient(#ffe066, #ffb21e);
		box-shadow: 0 0 0 2px #1e0a26;
	}
	.badge.red {
		color: #fff;
		background: linear-gradient(#ff5a6a, #d0213a);
	}
	.mid {
		flex: 1;
		min-width: 0;
	}
	.mid b {
		display: block;
		font: 15px/1 var(--font-chunky);
		letter-spacing: 0.5px;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.pips {
		display: flex;
		gap: 4px;
		margin-top: 5px;
	}
	.pips i {
		width: 9px;
		height: 9px;
		border-radius: 50%;
		background: rgba(255, 255, 255, 0.2);
	}
	.pips i.y {
		background: #3fd68a;
	}
	.pips i.n {
		background: #ff5a6a;
	}
	.timer {
		position: relative;
		width: 30px;
		height: 30px;
		flex: none;
	}
	.timer svg {
		width: 30px;
		height: 30px;
		transform: rotate(-90deg);
	}
	.timer span {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		font: 11px var(--font-chunky);
		color: #ffcf4a;
	}
	.vbtn {
		width: 38px;
		height: 38px;
		border-radius: 50%;
		display: grid;
		place-items: center;
		flex: none;
		border: 0;
	}
	.vbtn svg {
		width: 20px;
		height: 20px;
	}
	.vbtn.yes {
		background: #159a5a;
		box-shadow: 0 3px 0 #0c5a33;
	}
	.vbtn.no {
		background: rgba(255, 255, 255, 0.08);
	}
</style>
