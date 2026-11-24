<!--
	Your side of the table: fold icon, the main action, raise; then your
	avatar and stack, the chip tray and emotes. Chips you tap or flick are
	thrown onto the felt (the table draws them); the buttons commit them.
-->
<script lang="ts">
	import {
		DENOMS,
		describeTray,
		valueOf,
		type Chips,
		type Intent,
		type PublicPlayer,
		type PublicView,
		type SeatView,
		DEALER_NAME
	} from '#lib/rules/client.ts';
	import Num from '../kit/Num.svelte';
	import { driftOut, fadeOut, popIn, popOut, slideUp } from '../motion';
	import Avatar from './Avatar.svelte';
	import { CHIP_COLOR } from './chips';

	let {
		view,
		seat,
		me,
		photo,
		staged,
		peeking,
		onthrow,
		onclear,
		onpreview,
		send,
		onemote,
		emote = null
	}: {
		view: PublicView;
		seat: SeatView | null;
		me: PublicPlayer;
		photo: string | null;
		/** Chips you have thrown onto the felt, as counts per denomination. */
		staged: Chips;
		peeking: boolean;
		onthrow: (denom: number, from: DOMRect) => void;
		onclear: () => void;
		/** Raise strip preview: the amount to draw on the felt, or null. */
		onpreview: (amount: number | null) => void;
		send: (intent: Intent) => Promise<void>;
		onemote: (emote: string) => void;
		/** The emote you just sent, shown over your own avatar. */
		emote?: { id: string; char: string } | null;
	} = $props();

	const legal = $derived(seat?.legal ?? null);
	const tossed = $derived(valueOf(staged));
	const tray = $derived(legal ? describeTray(tossed, legal, me.streetBet) : null);
	const remaining = $derived(me.stack.map((n, i) => n - staged[i]!) as Chips);
	const chipsIf = () => (tossed > 0 ? ([...staged] as Chips) : undefined);
	let busy = $state(false);

	// ---- raise strip ---------------------------------------------------------
	let raising = $state(false);
	let amount = $state(0);
	$effect(() => {
		void view.turnNo;
		raising = false;
	});
	$effect(() => onpreview(raising ? amount - me.streetBet : null));
	const round5 = (n: number) => Math.round(n / 5) * 5;
	const presets = $derived(
		legal
			? [
					{ label: 'MIN', to: legal.minTo },
					{
						label: '½ POT',
						to: Math.max(legal.minTo, round5(view.potValue / 2 + view.currentBet))
					},
					{ label: 'POT', to: Math.max(legal.minTo, round5(view.potValue + view.currentBet)) },
					{ label: 'ALL IN', to: legal.maxTo }
				].map((p) => ({ ...p, to: Math.min(p.to, legal.maxTo) }))
			: []
	);
	function openRaise() {
		if (!legal) return;
		onclear();
		amount = presets[1]?.to ?? legal.minTo;
		raising = true;
	}

	// ---- loan strip ------------------------------------------------------------
	let borrow = $state(100);
	const loanMax = $derived(seat?.loan.available ?? 0);

	async function go(intent: Intent) {
		busy = true;
		raising = false;
		await send(intent);
		busy = false;
	}

	// ---- tray: tap or flick a chip to throw it -------------------------------
	let drag: { d: number; x0: number; y0: number; t0: number; el: HTMLElement } | null = null;
	function down(e: PointerEvent, d: number) {
		if (!legal || remaining[DENOMS.indexOf(d as never)]! <= 0) return;
		const el = e.currentTarget as HTMLElement;
		el.setPointerCapture(e.pointerId);
		drag = { d, x0: e.clientX, y0: e.clientY, t0: performance.now(), el };
	}
	function move(e: PointerEvent) {
		if (!drag) return;
		drag.el.style.transform = `translate(${e.clientX - drag.x0}px, ${Math.min(0, e.clientY - drag.y0)}px)`;
	}
	function up(e: PointerEvent) {
		if (!drag) return;
		const { d, x0, y0, t0, el } = drag;
		drag = null;
		const dy = e.clientY - y0;
		const moved = Math.hypot(e.clientX - x0, dy);
		const flick = dy < -24 && dy / Math.max(1, performance.now() - t0) < -0.25;
		const from = el.getBoundingClientRect();
		el.style.transform = '';
		if (moved < 10 || flick || dy < -60) {
			raising = false;
			onthrow(d, from);
		}
	}

	// ---- emotes ---------------------------------------------------------------
	const EMOJI: Record<string, string> = {
		laugh: '😂',
		cry: '😭',
		angry: '😤',
		cool: '😎',
		thumbs: '👍',
		money: '🤑',
		skull: '💀',
		clap: '👏'
	};
	let picking = $state(false);
</script>

<div class="dock" class:waiting={!legal} class:out={me.folded || me.status !== 'active'}>
	{#if raising && legal}
		<div
			class="strip"
			in:slideUp={{ y: 16, duration: 220, opacity: 0 }}
			out:fadeOut={{ duration: 140 }}
		>
			<div class="row">
				<div class="val">{amount}</div>
				<input
					type="range"
					min={legal.minTo}
					max={legal.maxTo}
					step={5}
					bind:value={amount}
					aria-label="Raise to"
				/>
			</div>
			<div class="presets">
				{#each presets as p (p.label)}
					<button class:on={amount === p.to} onclick={() => (amount = p.to)}>{p.label}</button>
				{/each}
			</div>
		</div>
	{:else if seat?.loan.canBorrow && !legal}
		<div
			class="strip"
			in:slideUp={{ y: 16, duration: 220, opacity: 0 }}
			out:fadeOut={{ duration: 140 }}
		>
			<div class="row">
				<div class="val">{Math.min(borrow, loanMax)}</div>
				<input
					type="range"
					min={5}
					max={loanMax}
					step={5}
					bind:value={borrow}
					aria-label="Borrow"
				/>
			</div>
			<p class="note">
				{DEALER_NAME} spots you. 2% a hand; half of each pot's profit pays it back.
			</p>
		</div>
	{/if}

	<div class="row1">
		{#if legal}
			<button
				class="round fold"
				aria-label="Fold"
				disabled={busy}
				onclick={() => go({ kind: 'fold' })}
			>
				<svg
					viewBox="0 0 24 24"
					fill="none"
					stroke="#ff8a96"
					stroke-width="2.4"
					stroke-linecap="round"
					stroke-linejoin="round"
				>
					<rect x="4" y="5" width="10" height="14" rx="2" transform="rotate(-12 9 12)" /><path
						d="M15 9l5 5M20 9l-5 5"
					/>
				</svg>
			</button>
			<!-- main action: check, call, or call with the chips you threw -->
			{#if tray?.kind === 'needMore'}
				<button class="btn call" disabled>+{tray.amount}</button>
			{:else if tossed > 0 && (tray?.kind === 'call' || tray?.kind === 'callOrRaise')}
				<button
					class="btn call"
					disabled={busy}
					onclick={() => go({ kind: 'call', chips: chipsIf() })}
				>
					CALL {legal.toCall}
					{#if tray?.kind === 'callOrRaise' && tray.change > 0}<small>
							{tray.change} BACK
						</small>{/if}
				</button>
			{:else if legal.canCheck}
				<button class="btn call" disabled={busy} onclick={() => (onclear(), go({ kind: 'check' }))}>
					CHECK
				</button>
			{:else if legal.toCall >= legal.stack}
				<button class="btn call" disabled={busy} onclick={() => go({ kind: 'allIn' })}>
					ALL IN {legal.stack}
				</button>
			{:else}
				<button class="btn call" disabled={busy} onclick={() => (onclear(), go({ kind: 'call' }))}>
					CALL {legal.toCall}
				</button>
			{/if}
			<!-- raise: from the strip, or with the chips you threw -->
			{#if raising}
				<button
					class="btn raise"
					disabled={busy}
					onclick={() =>
						go(
							amount >= legal.maxTo
								? { kind: 'allIn' }
								: legal.canBet
									? { kind: 'bet', amount }
									: { kind: 'raise', to: amount }
						)}
				>
					{amount >= legal.maxTo ? 'ALL IN' : `${legal.canBet ? 'BET' : 'RAISE'} ${amount}`}
				</button>
			{:else if tray?.kind === 'allIn'}
				<button class="btn raise" disabled={busy} onclick={() => go({ kind: 'allIn' })}>
					ALL IN {tray.amount}
				</button>
			{:else if tray?.kind === 'bet'}
				<button
					class="btn raise"
					disabled={busy || !tray.allowed}
					onclick={() => go({ kind: 'bet', amount: tray.amount, chips: chipsIf() })}
				>
					{tray.allowed ? `BET ${tray.amount}` : `MIN ${legal.minTo}`}
				</button>
			{:else if tray?.kind === 'callOrRaise'}
				<button
					class="btn raise"
					disabled={busy || !tray.raiseAllowed}
					onclick={() => go({ kind: 'raise', to: tray.raiseTo, chips: chipsIf() })}
				>
					{tray.raiseAllowed ? `RAISE ${tray.raiseTo}` : `MIN ${legal.minTo}`}
				</button>
			{:else if legal.canBet || legal.canRaise}
				<button class="btn raise" disabled={busy} onclick={openRaise}>
					{legal.canBet ? 'BET' : 'RAISE'}
				</button>
			{:else}
				<button class="btn raise" disabled>RAISE</button>
			{/if}
		{:else if seat?.loan.canBorrow}
			<button
				class="btn raise wide"
				disabled={busy || loanMax <= 0}
				onclick={() => go({ kind: 'borrow', amount: Math.min(borrow, loanMax) })}
			>
				BORROW {Math.min(borrow, loanMax)}
			</button>
		{:else if me.status === 'sitting_out'}
			<button class="btn call wide" disabled={busy} onclick={() => go({ kind: 'return' })}>
				I'M BACK
			</button>
		{:else if view.phase === 'between' && view.lastHand?.uncontested && view.lastHand.winners[0]?.userId === me.userId && !me.shown}
			<button class="btn raise wide" disabled={busy} onclick={() => go({ kind: 'show' })}>
				SHOW MY CARDS
			</button>
		{:else}
			<div class="round fold dim" aria-hidden="true"></div>
			<div class="btn call dim">CALL</div>
			<div class="btn raise dim">RAISE</div>
		{/if}
	</div>

	<div class="row2">
		<div class="me" class:turn={!!legal}>
			<Avatar name={me.name} userId={me.userId} {photo} size={42} />
			{#if emote}
				{#key emote.id}
					<span class="bubble" in:popIn out:driftOut>{emote.char}</span>
				{/key}
			{/if}
			<span class="stack"><Num value={me.stackValue} /></span>
			{#if me.debt > 0}<em class="debt">owes {me.debt}</em>{/if}
		</div>
		<div class="tray">
			{#each DENOMS as d, i (d)}
				<button
					class="chip"
					class:empty={remaining[i]! <= 0}
					style:--c={CHIP_COLOR[d]}
					aria-label="Throw a {d}"
					onpointerdown={(e) => down(e, d)}
					onpointermove={move}
					onpointerup={up}
					onpointercancel={() => (drag = null)}
				>
					<span>{d}</span><em>{remaining[i]}</em>
				</button>
			{/each}
		</div>
		<div class="emotes">
			{#if picking}
				<div class="picker" in:popIn={{ start: 0.6 }} out:popOut>
					{#each Object.entries(EMOJI) as [k, v] (k)}
						<button onclick={() => ((picking = false), onemote(k))}>{v}</button>
					{/each}
				</div>
			{/if}
			<button class="round" aria-label="Emotes" onclick={() => (picking = !picking)}>
				<svg
					viewBox="0 0 24 24"
					fill="none"
					stroke="#fff"
					stroke-width="2.2"
					stroke-linecap="round"
				>
					<circle cx="12" cy="12" r="9" /><path d="M8.5 14.5c1.8 2 5.2 2 7 0" /><circle
						cx="9"
						cy="10"
						r=".6"
						fill="#fff"
					/><circle cx="15" cy="10" r=".6" fill="#fff" />
				</svg>
			</button>
		</div>
	</div>
</div>

<style>
	.dock {
		position: relative;
		isolation: isolate;
		padding: 18px 10px calc(22px + env(safe-area-inset-bottom));
	}
	/* the fade spans the whole screen width, not just the centred column */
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

	.row1,
	.row2 {
		display: flex;
		gap: 8px;
		align-items: center;
	}
	.row1 {
		margin-bottom: 10px;
	}
	.btn {
		height: 58px;
		padding: 10px 20px;
		border-radius: 18px;
		border: 0;
		font: 21px/1 var(--font-chunky);
		letter-spacing: 0.4px;
		color: #fff;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 2px;
		transition: transform 0.15s;
	}
	.btn:active:not(:disabled) {
		transform: scale(0.95);
	}
	.btn small {
		font: 800 11px var(--font-body);
		letter-spacing: 0.5px;
		opacity: 0.85;
	}
	.btn:disabled {
		filter: grayscale(0.5);
		opacity: 0.6;
	}
	.call {
		flex: 1.5;
		background: linear-gradient(#ffe066, #ffb21e);
		color: #3a1d00;
		box-shadow:
			0 5px 0 #a8650a,
			inset 0 3px 0 rgba(255, 255, 255, 0.5);
	}
	.raise {
		flex: 1;
		background: linear-gradient(#3fd68a, #159a5a);
		text-shadow: 0 2px 0 rgba(0, 0, 0, 0.35);
		box-shadow:
			0 5px 0 #0c5a33,
			inset 0 3px 0 rgba(255, 255, 255, 0.35);
	}
	.wide {
		flex: 1;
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
		background: rgba(255, 255, 255, 0.1);
	}
	.round svg {
		width: 22px;
		height: 22px;
	}
	.round.fold {
		background: rgba(216, 31, 54, 0.18);
	}
	.me {
		position: relative;
		width: 56px;
		display: flex;
		flex-direction: column;
		align-items: center;
		color: #ffcf4a;
		font: 17px/1 var(--font-chunky);
		flex: none;
	}
	.me :global(.avatar) {
		margin-bottom: 4px;
	}
	/* your emote, popping out of the top of your avatar */
	.bubble {
		position: absolute;
		left: 6px;
		bottom: calc(100% + 6px);
		z-index: 6;
		padding: 4px 8px;
		border-radius: 14px;
		background: #fff;
		font-size: 24px;
		line-height: 1;
		box-shadow: 0 3px 0 rgba(0, 0, 0, 0.3);
		transform: rotate(-5deg);
		pointer-events: none;
	}
	.bubble::after {
		content: '';
		position: absolute;
		left: 12px;
		bottom: -7px;
		border: 7px solid transparent;
		border-top-color: #fff;
		border-bottom: 0;
	}
	.me.turn :global(.avatar) {
		box-shadow:
			0 0 0 3px #ffcf4a,
			0 0 16px 4px rgba(255, 207, 74, 0.6);
		animation: pulse 1.4s ease-in-out infinite;
	}
	.out .me :global(.avatar) {
		filter: grayscale(1);
		opacity: 0.7;
	}
	.out .tray,
	.waiting .tray {
		opacity: 0.4;
	}
	/* Out of the flow, in space the dock always keeps, so showing the hand name
	   (while peeking) or a debt never changes the dock's height or moves the table. */
	.me em {
		position: absolute;
		top: calc(100% + 3px);
		left: 50%;
		transform: translateX(-50%);
		font: 800 10px/1.2 var(--font-body);
		font-style: normal;
		color: rgba(255, 246, 230, 0.8);
		white-space: nowrap;
	}
	.me em.debt {
		color: #ff8a96;
	}
	.tray {
		flex: 1;
		display: flex;
		justify-content: space-around;
		gap: 6px;
		padding: 7px 8px;
		border-radius: 16px;
		background: rgba(0, 0, 0, 0.32);
	}
	.chip {
		width: 46px;
		height: 46px;
		border-radius: 50%;
		border: 0;
		position: relative;
		display: grid;
		place-items: center;
		font: 15px var(--font-chunky);
		color: #fff;
		text-shadow: 0 1px 0 rgba(0, 0, 0, 0.5);
		background: var(--c);
		box-shadow: 0 3px 0 rgba(0, 0, 0, 0.45);
		touch-action: none;
	}
	.chip::before {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: 50%;
		background: repeating-conic-gradient(
			from 8deg,
			rgba(255, 255, 255, 0.92) 0 18deg,
			transparent 18deg 60deg
		);
		mask: radial-gradient(circle, transparent 60%, #000 62% 88%, transparent 90%);
	}
	.chip::after {
		content: '';
		position: absolute;
		inset: 11px;
		border-radius: 50%;
	}
	.chip span {
		position: relative;
		z-index: 1;
		pointer-events: none;
	}
	.chip em {
		position: absolute;
		right: -6px;
		bottom: -6px;
		z-index: 2;
		min-width: 18px;
		font: 12px/17px var(--font-chunky);
		font-style: normal;
		text-align: center;
		background: #fff6e6;
		color: #1a0f14;
		border-radius: 9px;
		padding: 0 4px;
		box-shadow: 0 2px 0 #c6b48f;
		pointer-events: none;
	}
	.chip.empty {
		opacity: 0.3;
	}
	.emotes {
		position: relative;
	}
	.picker {
		position: absolute;
		transform-origin: 100% 100%;
		right: 0;
		bottom: 56px;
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
	.strip {
		position: absolute;
		left: 8px;
		right: 8px;
		bottom: calc(100% - 8px);
		padding: 8px 12px 10px;
		border-radius: 20px;
		background: rgba(24, 8, 30, 0.96);
		box-shadow: 0 10px 30px rgba(0, 0, 0, 0.5);
		color: #fff;
		z-index: 4;
	}
	.strip .row {
		display: flex;
		align-items: center;
		gap: 10px;
	}
	.val {
		width: 62px;
		text-align: center;
		font: 26px/1 var(--font-chunky);
		color: #7fe6b0;
		flex: none;
	}
	input[type='range'] {
		flex: 1;
		accent-color: #3fd68a;
		height: 34px;
	}
	.presets {
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		gap: 6px;
		margin-top: 4px;
	}
	.presets button {
		padding: 6px 0;
		border-radius: 12px;
		font: 14px var(--font-chunky);
		letter-spacing: 0.4px;
		color: #fff;
		background: rgba(255, 255, 255, 0.08);
	}
	.presets button.on {
		background: rgba(63, 214, 138, 0.2);
		color: #7fe6b0;
	}
	.note {
		margin: 4px 0 0;
		font: 800 11px/1.3 var(--font-body);
		color: rgba(255, 246, 230, 0.75);
	}
	@keyframes pulse {
		50% {
			transform: scale(1.06);
		}
	}
</style>
