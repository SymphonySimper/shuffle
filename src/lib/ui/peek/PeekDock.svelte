<!--
	Your bar under the Peek table: your avatar and rounds won, the one move
	that isn't a tap on the cards (KNOCK, THROW IT AWAY, SKIP a power, SWAP
	once a swap is picked, the next round), and reactions.
-->
<script lang="ts" module>
	export type DockMove = 'knock' | 'toss' | 'pass' | 'skip' | 'return' | 'swap';
</script>

<script lang="ts">
	import type { PeekLegal, PeekPublicPlayer } from '#lib/rules/client.ts';
	import Avatar from '../table/Avatar.svelte';
	import DockBar from '../table/DockBar.svelte';
	import EmoteBubble from '../table/EmoteBubble.svelte';
	import Wins from './Wins.svelte';

	let {
		me,
		photo,
		legal,
		swap = false,
		between = null,
		status = null,
		busy = false,
		emote = null,
		onaction,
		onemote,
		face = $bindable()
	}: {
		me: PeekPublicPlayer;
		photo: string | null;
		legal: PeekLegal | null;
		/** both cards of a swap are picked: SWAP confirms it */
		swap?: boolean;
		/** between rounds: whether you've asked for the next one */
		between?: 'next' | 'ready' | null;
		status?: string | null;
		busy?: boolean;
		emote?: { id: string; char: string } | null;
		onaction: (kind: DockMove) => void;
		onemote: (emote: string) => void;
		face?: HTMLElement;
	} = $props();
</script>

<DockBar {status} turn={!!legal} {onemote}>
	{#snippet who()}
		<span class="face" class:away={me.status !== 'active'} bind:this={face}>
			<Avatar name={me.name} userId={me.userId} {photo} size={46} />
		</span>
		{#if me.wins > 0}<span class="wins"><Wins n={me.wins} /></span>{/if}
		{#if emote}
			<span class="said">
				{#key emote.id}<EmoteBubble char={emote.char} />{/key}
			</span>
		{/if}
	{/snippet}

	{#if swap}
		<button class="btn-brass act" disabled={busy} onclick={() => onaction('swap')}>SWAP</button>
	{:else if legal?.knock}
		<button class="btn-brass act" disabled={busy} onclick={() => onaction('knock')}>KNOCK</button>
	{:else if legal?.toss}
		<button class="btn-ghost act" disabled={busy} onclick={() => onaction('toss')}>
			THROW IT AWAY
		</button>
	{:else if legal?.pass}
		<button class="btn-ghost act" disabled={busy} onclick={() => onaction('pass')}>
			{legal.stage === 'trade' ? 'KEEP MINE' : 'SKIP IT'}
		</button>
	{:else if me.status === 'sitting_out'}
		<button class="btn-brass act" disabled={busy} onclick={() => onaction('return')}>
			I'M BACK
		</button>
	{:else if between}
		<button
			class="act {between === 'next' ? 'btn-green' : 'btn-ghost'}"
			disabled={busy || between === 'ready'}
			onclick={() => onaction('skip')}
		>
			{between === 'next' ? 'NEXT ROUND' : 'READY'}
		</button>
	{:else}
		<div class="act"></div>
	{/if}
</DockBar>

<style>
	.face.away {
		filter: grayscale(1) brightness(0.7);
	}
	.face {
		display: block;
	}
	.wins {
		position: absolute;
		right: -10px;
		bottom: -6px;
	}
	.said {
		position: absolute;
		left: 40px;
		bottom: 44px;
	}
	.act {
		flex: 1;
		min-width: 0;
		height: 58px;
	}
</style>
