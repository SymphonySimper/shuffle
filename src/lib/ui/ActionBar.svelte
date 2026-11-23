<script lang="ts">
	import { api } from '#convex/_generated/api.js';
	import type { Id } from '#convex/_generated/dataModel.js';
	import { call } from '#lib/client/call.svelte.ts';
	import {
		describeTray,
		valueOf,
		type Chips,
		type Intent,
		type PublicView,
		type SeatView
	} from '#lib/rules/client.ts';
	import ChipStack from './ChipStack.svelte';

	let {
		roomId,
		view,
		seat,
		myStack
	}: { roomId: Id<'rooms'>; view: PublicView; seat: SeatView; myStack: Chips } = $props();

	const legal = $derived(seat.legal);
	const me = $derived(view.players.find((p) => p.userId === seat.userId));
	let staged = $state<Chips>([0, 0, 0, 0]);
	let showBet = $state(false);
	let amount = $state(0);
	let busy = $state(false);
	let borrowAmount = $state(100);

	// Reset local input whenever the turn changes.
	$effect(() => {
		void view.turnNo;
		staged = [0, 0, 0, 0];
		showBet = false;
	});

	const remaining = $derived(myStack.map((n, i) => n - staged[i]!) as Chips);
	const tray = $derived(legal ? describeTray(valueOf(staged), legal, me?.streetBet ?? 0) : null);

	async function send(intent: Intent) {
		busy = true;
		await call(api.games.act, { roomId, turnNo: view.turnNo, intent: intent as never });
		busy = false;
		staged = [0, 0, 0, 0];
		showBet = false;
	}
	function toss(i: number) {
		if (remaining[i]! > 0) staged[i]!++;
	}
	function untoss(i: number) {
		if (staged[i]! > 0) staged[i]!--;
	}
	const chipsIf = () => (valueOf(staged) > 0 ? ([...staged] as Chips) : undefined);

	function openBet() {
		if (!legal) return;
		amount = legal.minTo;
		showBet = true;
	}
	const quick = $derived(
		legal
			? [
					{ label: 'Min', to: legal.minTo },
					{
						label: '½ pot',
						to: Math.max(legal.minTo, Math.round((view.potValue / 2 + view.currentBet) / 5) * 5)
					},
					{
						label: 'Pot',
						to: Math.max(legal.minTo, Math.round((view.potValue + view.currentBet) / 5) * 5)
					}
				].filter((q) => q.to <= legal.maxTo)
			: []
	);
</script>

{#if legal}
	<div class="flex flex-col gap-2">
		<!-- staging tray: tap your chips to toss them in -->
		<div class="flex items-center justify-between gap-2 rounded-xl bg-black/40 px-3 py-2">
			<ChipStack chips={remaining} size={26} onpick={toss} />
			{#if valueOf(staged) > 0}
				<div class="flex flex-col items-end">
					<ChipStack chips={staged} size={20} onpick={untoss} />
					<span class="text-[10px] text-ink/60">tap to take back</span>
				</div>
			{:else}
				<span class="text-xs text-ink/50">tap chips to toss</span>
			{/if}
		</div>

		{#if tray && valueOf(staged) > 0}
			<div class="flex gap-2">
				{#if tray.kind === 'needMore'}
					<span class="flex-1 text-center text-sm text-ink/70">
						Need {tray.amount} more to call
					</span>
				{:else if tray.kind === 'call'}
					<button
						class="btn-brass flex-1"
						disabled={busy}
						onclick={() => send({ kind: 'call', chips: chipsIf() })}
					>
						Call {tray.amount}
					</button>
				{:else if tray.kind === 'bet'}
					<button
						class="btn-brass flex-1"
						disabled={busy || !tray.allowed}
						onclick={() => send({ kind: 'bet', amount: tray.amount, chips: chipsIf() })}
					>
						{tray.allowed ? `Bet ${tray.amount}` : tray.reason}
					</button>
				{:else if tray.kind === 'callOrRaise'}
					<button
						class="btn-ghost flex-1"
						disabled={busy}
						onclick={() => send({ kind: 'call', chips: chipsIf() })}
					>
						Call {tray.call} ({tray.change} back)
					</button>
					<button
						class="btn-brass flex-1"
						disabled={busy || !tray.raiseAllowed}
						onclick={() => send({ kind: 'raise', to: tray.raiseTo, chips: chipsIf() })}
					>
						{tray.raiseAllowed ? `Raise to ${tray.raiseTo}` : tray.reason}
					</button>
				{:else if tray.kind === 'allIn'}
					<button class="btn-red flex-1" disabled={busy} onclick={() => send({ kind: 'allIn' })}>
						All in {tray.amount}
					</button>
				{/if}
			</div>
		{:else if showBet}
			<div class="flex flex-col gap-2 rounded-xl bg-black/40 p-3">
				<div class="flex items-center justify-between text-sm">
					<span>{legal.canBet ? 'Bet' : 'Raise to'}</span><span class="font-mono text-lg text-lamp">
						{amount}
					</span>
				</div>
				<input
					type="range"
					min={legal.minTo}
					max={legal.maxTo}
					step={5}
					bind:value={amount}
					class="accent-brass"
				/>
				<div class="flex gap-2">
					{#each quick as q (q.label)}<button
							class="btn-ghost flex-1 px-2 text-sm"
							onclick={() => (amount = q.to)}
						>
							{q.label}
						</button>{/each}
				</div>
				<div class="flex gap-2">
					<button class="btn-ghost flex-1" onclick={() => (showBet = false)}>Back</button>
					<button
						class="btn-brass flex-1"
						disabled={busy}
						onclick={() =>
							send(
								amount >= legal.maxTo
									? { kind: 'allIn' }
									: legal.canBet
										? { kind: 'bet', amount }
										: { kind: 'raise', to: amount }
							)}
					>
						{amount >= legal.maxTo
							? 'All in'
							: legal.canBet
								? `Bet ${amount}`
								: `Raise to ${amount}`}
					</button>
				</div>
			</div>
		{:else}
			<div class="grid grid-cols-3 gap-2">
				<button class="btn-ghost" disabled={busy} onclick={() => send({ kind: 'fold' })}>
					Fold
				</button>
				{#if legal.canCheck}
					<button class="btn-brass" disabled={busy} onclick={() => send({ kind: 'check' })}>
						Check
					</button>
				{:else}
					<button class="btn-brass" disabled={busy} onclick={() => send({ kind: 'call' })}>
						{legal.toCall >= legal.stack ? `All in ${legal.stack}` : `Call ${legal.toCall}`}
					</button>
				{/if}
				{#if legal.canBet || legal.canRaise}
					<button class="btn-ghost" disabled={busy} onclick={openBet}>
						{legal.canBet ? 'Bet' : 'Raise'}
					</button>
				{:else}
					<button class="btn-red" disabled={busy} onclick={() => send({ kind: 'allIn' })}>
						All in
					</button>
				{/if}
			</div>
		{/if}
	</div>
{:else if seat.loan.canBorrow}
	<div class="panel flex flex-col gap-2">
		<p class="text-sm">
			Broke. The dealer leans in: <span class="text-lamp">"I could spot you."</span><br />
			<span class="text-ink/60 text-xs">
				You owe {seat.loan.debt}. Up to {seat.loan.available} more. 2% interest per hand, half of each
				pot's profit pays it back.
			</span>
		</p>
		<input
			type="range"
			min={5}
			max={seat.loan.available}
			step={5}
			bind:value={borrowAmount}
			class="accent-brass"
		/>
		<button
			class="btn-brass"
			disabled={busy}
			onclick={() => send({ kind: 'borrow', amount: Math.min(borrowAmount, seat.loan.available) })}
		>
			Borrow {Math.min(borrowAmount, seat.loan.available)}
		</button>
	</div>
{:else if me}
	<div class="flex justify-center gap-2">
		{#if me.status === 'sitting_out'}
			<button class="btn-brass" onclick={() => send({ kind: 'return' })}>I'm back</button>
		{:else}
			<button class="btn-ghost text-sm" onclick={() => send({ kind: 'sitOut' })}>
				Sit out next hand
			</button>
		{/if}
		{#if view.phase === 'between' && view.lastHand?.uncontested && view.lastHand.winners[0]?.userId === seat.userId && !me.shown}
			<button class="btn-ghost text-sm" onclick={() => send({ kind: 'show' })}>Show cards</button>
		{/if}
	</div>
{/if}
