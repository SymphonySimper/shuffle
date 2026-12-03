<!--
	Your bar under the Peek table: your avatar and chips, the one move that isn't
	a tap on the cards (KNOCK, THROW IT AWAY, SKIP a power, the next round), and
	reactions. Telly's loan offer before a round opens the loan sheet over it,
	as at poker.
-->
<script lang="ts" module>
	export type DockMove = 'knock' | 'toss' | 'pass' | 'skip' | 'return' | 'sitOut';
</script>

<script lang="ts">
	import type { PeekLegal, PeekPublicPlayer } from '#lib/rules/client.ts';
	import Num from '../kit/Num.svelte';
	import { slideDown, slideUp } from '../motion';
	import Avatar from '../table/Avatar.svelte';
	import BetSheet from '../table/BetSheet.svelte';
	import DockBar from '../table/DockBar.svelte';
	import EmoteBubble from '../table/EmoteBubble.svelte';

	let {
		me,
		stack,
		photo,
		legal,
		turnNo,
		between = null,
		status = null,
		loan = null,
		busy = false,
		emote = null,
		onaction,
		onborrow,
		onemote,
		face = $bindable()
	}: {
		me: PeekPublicPlayer;
		/** your chips as they show: winnings once they land */
		stack: number;
		photo: string | null;
		legal: PeekLegal | null;
		turnNo: number;
		/** between rounds: whether you've asked for the next one */
		between?: 'next' | 'ready' | null;
		status?: string | null;
		/** Telly's offer before the next round: the most he'll lend, and until when */
		loan?: { max: number; until: number } | null;
		busy?: boolean;
		emote?: { id: string; char: string } | null;
		onaction: (kind: DockMove) => void;
		onborrow: (amount: number) => void;
		onemote: (emote: string) => void;
		face?: HTMLElement;
	} = $props();

	let sheet = $state(false);
	let seen = 0;
	$effect(() => {
		const until = loan?.until ?? 0;
		if (until && until !== seen) {
			seen = until;
			sheet = true;
		}
	});
	const open = $derived(sheet && !!loan);
</script>

<DockBar {status} turn={!!legal} onemote={open ? null : onemote}>
	{#snippet who()}
		<span class="face" class:away={me.status !== 'active'} bind:this={face}>
			<Avatar name={me.name} userId={me.userId} {photo} size={46} />
		</span>
		<span class="chips" aria-label="You have {stack}"><Num value={stack} /></span>
		{#if me.debt > 0}<em class="debt">owes {me.debt}</em>{/if}
		{#if emote}
			<span class="said">
				{#key emote.id}<EmoteBubble char={emote.char} />{/key}
			</span>
		{/if}
	{/snippet}

	{#if legal?.knock}
		<button class="btn-brass act" disabled={busy} onclick={() => onaction('knock')}>KNOCK</button>
	{:else if legal?.toss}
		<button class="btn-ghost act" disabled={busy} onclick={() => onaction('toss')}>
			THROW IT AWAY
		</button>
	{:else if legal?.pass}
		<button class="btn-ghost act" disabled={busy} onclick={() => onaction('pass')}>
			{legal.stage === 'trade' ? 'KEEP MINE' : 'SKIP IT'}
		</button>
	{:else if loan}
		<button class="btn-brass act" disabled={busy} onclick={() => (sheet = true)}>BORROW</button>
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

	{#snippet over()}
		{#if open && loan}
			<div class="sheet" in:slideUp out:slideDown>
				<BetSheet
					view={{ potValue: 0, currentBet: 0, turnNo }}
					borrow={loan.max}
					offer={{ until: loan.until }}
					{me}
					{busy}
					onsend={(i) => i.kind === 'borrow' && ((sheet = false), onborrow(i.amount))}
					onback={() => (sheet = false)}
					onsitout={() => ((sheet = false), onaction('sitOut'))}
				/>
			</div>
		{/if}
	{/snippet}
</DockBar>

<style>
	.face.away {
		filter: grayscale(1) brightness(0.7);
	}
	.face {
		display: block;
	}
	.chips {
		position: absolute;
		left: 50%;
		bottom: -9px;
		translate: -50% 0;
		padding: 0 6px;
		border-radius: 9px;
		background: rgba(18, 6, 26, 0.92);
		color: #ffcf4a;
		font: 15px/19px var(--font-chunky);
		white-space: nowrap;
	}
	.debt {
		position: absolute;
		bottom: calc(100% + 2px);
		left: 50%;
		translate: -50% 0;
		font: 800 10px/1.2 var(--font-body);
		color: #ff8a96;
		white-space: nowrap;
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
	.sheet {
		position: absolute;
		inset: auto 0 0;
		z-index: 8;
	}
</style>
