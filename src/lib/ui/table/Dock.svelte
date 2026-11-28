<script lang="ts">
	import {
		type Intent,
		type PublicPlayer,
		type PublicView,
		type SeatView
	} from '#lib/rules/client.ts';
	import Icon from '../kit/Icon.svelte';
	import Num from '../kit/Num.svelte';
	import { slideDown, slideUp } from '../motion';
	import Avatar from './Avatar.svelte';
	import BetSheet from './BetSheet.svelte';
	import DealerButton from './DealerButton.svelte';
	import EmoteBubble from './EmoteBubble.svelte';
	import EmotePicker from './EmotePicker.svelte';

	let {
		view,
		seat,
		me,
		stack,
		photo,
		onthrow,
		onsheet,
		send,
		onemote,
		emote = null,
		button = false,
		held = true,
		face = $bindable()
	}: {
		view: PublicView;
		seat: SeatView | null;
		me: PublicPlayer;
		/** your stack as it shows: winnings once they land */
		stack: number;
		photo: string | null;
		onthrow: (denom: number, from: DOMRect) => void;
		onsheet: (sheet: HTMLElement | null) => void;
		send: (intent: Intent) => Promise<void>;
		onemote: (emote: string) => void;
		emote?: { id: string; char: string } | null;
		button?: boolean;
		/** your cards are in your hand: your move waits for them */
		held?: boolean;
		face?: HTMLElement;
	} = $props();

	const legal = $derived(held ? (seat?.legal ?? null) : null);
	const shove = $derived(!!legal && legal.toCall >= legal.stack);
	let busy = $state(false);

	const loanMax = $derived(seat?.loan.available ?? 0);
	/** Telly's offer before the next hand: the borrow sheet opens by itself. */
	const canLoan = $derived(!legal && !!seat?.loan.offered && loanMax > 0);

	let sheet = $state<'bet' | 'borrow' | null>(null);
	let sheetEl = $state<HTMLElement>();
	const open = $derived(
		(sheet === 'bet' && !!legal) || (sheet === 'borrow' && canLoan) ? sheet : null
	);
	// a new turn closes the sheet; a new view on the same turn (someone else borrowing) does not
	const turnNo = $derived(view.turnNo);
	$effect(() => {
		void turnNo;
		sheet = null;
	});
	$effect(() => {
		onsheet(open && sheetEl ? sheetEl : null);
	});

	let offerSeen = 0;
	$effect(() => {
		const until = canLoan ? (view.offer?.until ?? 0) : 0;
		if (until && until !== offerSeen) {
			offerSeen = until;
			sheet = 'borrow';
		}
	});

	/**
	 * A press held this long is a long press, not a tap, and does nothing, as on
	 * a phone. With a mouse it would otherwise CHECK on release.
	 */
	const HOLD_MS = 500;
	let downAt = 0;
	const tap = (f: () => void) => () => {
		const long = downAt > 0 && performance.now() - downAt > HOLD_MS;
		downAt = 0;
		if (!long) f();
	};

	async function go(intent: Intent) {
		busy = true;
		try {
			await send(intent);
		} finally {
			busy = false;
		}
	}
	function bet(intent: Intent, thrown: { d: number; from: DOMRect }[]) {
		sheet = null;
		onsheet(null);
		for (const t of thrown.slice(0, 12)) onthrow(t.d, t.from);
		void go(intent);
	}

	let picking = $state(false);
</script>

<div class="dock" class:waiting={!legal} class:out={me.folded || me.status !== 'active'}>
	<div
		class="row1"
		class:covered={!!open}
		role="group"
		aria-label="Your move"
		onpointerdown={() => (downAt = performance.now())}
	>
		<div class="me" class:turn={!!legal}>
			{#if me.debt > 0}<em class="debt">owes {me.debt}</em>{/if}
			<span class="stack" aria-label="You have {stack}"><Num value={stack} /></span>
			<span class="face" bind:this={face}>
				<Avatar name={me.name} userId={me.userId} {photo} size={42} />
			</span>
			{#if button}<span class="puck"><DealerButton /></span>{/if}
			{#if emote}
				<span class="said">
					{#key emote.id}<EmoteBubble char={emote.char} />{/key}
				</span>
			{/if}
		</div>

		{#if legal}
			{#if legal.canCheck}
				<button class="btn call" disabled={busy} onclick={tap(() => go({ kind: 'check' }))}>
					CHECK
				</button>
			{:else if shove}
				<button class="btn call" disabled={busy} onclick={tap(() => go({ kind: 'allIn' }))}>
					ALL IN {legal.stack}
				</button>
			{:else}
				<button class="btn call" disabled={busy} onclick={tap(() => go({ kind: 'call' }))}>
					CALL {legal.toCall}
				</button>
			{/if}
			<button
				class="btn raise"
				disabled={busy || shove || !(legal.canBet || legal.canRaise)}
				onclick={tap(() => (sheet = 'bet'))}
			>
				{legal.canBet ? 'BET' : 'RAISE'}
			</button>
		{:else if canLoan}
			<button class="btn raise wide" disabled={busy} onclick={tap(() => (sheet = 'borrow'))}>
				BORROW
			</button>
		{:else if me.status === 'sitting_out'}
			<button class="btn call wide" disabled={busy} onclick={tap(() => go({ kind: 'return' }))}>
				I'M BACK
			</button>
		{:else}
			<div class="btn call dim">CALL</div>
			<div class="btn raise dim">RAISE</div>
		{/if}

		<div class="emotes">
			{#if picking}
				<EmotePicker onpick={(k) => ((picking = false), onemote(k))} />
			{/if}
			<button class="round" aria-label="Emotes" onclick={() => (picking = !picking)}>
				<Icon name="smile" size={22} stroke={2.2} />
			</button>
		</div>
	</div>

	{#if open}
		<div
			class="sheetwrap"
			in:slideUp
			out:slideDown
			onoutrostart={(e) => {
				const el = e.currentTarget as HTMLElement;
				el.inert = true;
				el.dataset.closing = '';
			}}
		>
			<BetSheet
				{view}
				legal={open === 'bet' ? legal : null}
				borrow={open === 'borrow' ? loanMax : null}
				offer={open === 'borrow' ? view.offer : null}
				onsitout={() => ((sheet = null), void go({ kind: 'sitOut' }))}
				{me}
				{busy}
				bind:el={sheetEl}
				onsend={bet}
				onback={() => (sheet = null)}
			/>
		</div>
	{/if}
</div>

<style>
	.dock {
		position: relative;
		isolation: isolate;
		width: 100%;
		max-width: var(--sheet);
		margin-inline: auto;
		padding: 18px 10px calc(22px + env(safe-area-inset-bottom));
	}
	.dock::before {
		content: '';
		position: absolute;
		top: 0;
		bottom: 0;
		left: 50%;
		width: 100vw;
		transform: translateX(-50%);
		background: linear-gradient(180deg, rgba(20, 6, 26, 0), rgba(20, 6, 26, 0.94) 22px);
		z-index: -1;
		pointer-events: none;
	}

	.row1 {
		display: flex;
		gap: 8px;
		align-items: flex-end;
		transition: opacity 0.2s;
	}
	.row1.covered {
		opacity: 0;
	}
	.btn {
		flex: 1;
		min-width: 0;
		height: 58px;
		padding: 0 8px;
		border-radius: 18px;
		border: 0;
		font: clamp(16px, 5vw, 21px) / 1 var(--font-chunky);
		letter-spacing: 0.4px;
		white-space: nowrap;
		color: #fff;
		display: flex;
		align-items: center;
		justify-content: center;
		transition: transform 0.15s;
	}
	.btn:active:not(:disabled) {
		transform: scale(0.95);
	}
	.btn:disabled {
		filter: grayscale(0.5);
		opacity: 0.6;
	}
	.call {
		flex: 1.4;
		background: linear-gradient(#ffe066, #ffb21e);
		color: #3a1d00;
		box-shadow:
			0 5px 0 #a8650a,
			inset 0 3px 0 rgba(255, 255, 255, 0.5);
	}
	.raise {
		background: linear-gradient(#3fd68a, #159a5a);
		text-shadow: 0 2px 0 rgba(0, 0, 0, 0.35);
		box-shadow:
			0 5px 0 #0c5a33,
			inset 0 3px 0 rgba(255, 255, 255, 0.35);
	}
	.wide {
		flex: 2.4;
	}
	.dim {
		opacity: 0.35;
		filter: grayscale(0.6);
		pointer-events: none;
	}
	.round {
		width: 46px;
		height: 46px;
		border-radius: 50%;
		display: grid;
		place-items: center;
		flex: none;
		color: #fff;
		background: rgba(255, 255, 255, 0.1);
	}
	.me {
		position: relative;
		width: 52px;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 3px;
		color: #ffcf4a;
		font: 17px/1 var(--font-chunky);
		flex: none;
	}
	.face {
		display: block;
		margin-bottom: 8px;
	}
	.puck {
		position: absolute;
		bottom: 2px;
		right: -6px;
	}
	.said {
		position: absolute;
		left: 6px;
		bottom: calc(100% + 6px);
		z-index: 6;
	}
	.turn .face {
		--avatar-shadow: 0 0 0 3px #ffcf4a, 0 0 16px 4px rgba(255, 207, 74, 0.6);
		animation: pulse 1.4s ease-in-out infinite;
	}
	.out .face {
		filter: grayscale(1);
		opacity: 0.7;
	}
	.debt {
		position: absolute;
		bottom: calc(100% + 2px);
		left: 50%;
		transform: translateX(-50%);
		font: 800 10px/1.2 var(--font-body);
		font-style: normal;
		color: #ff8a96;
		white-space: nowrap;
	}
	.emotes {
		position: relative;
		margin-bottom: 6px;
	}
	.sheetwrap {
		position: absolute;
		left: 0;
		right: 0;
		bottom: 0;
		z-index: 8;
	}
	@keyframes pulse {
		50% {
			transform: scale(1.06);
		}
	}
</style>
