<script lang="ts">
	import { fly, scale } from 'svelte/transition';
	import type { Id } from '#convex/_generated/dataModel.js';
	import { api } from '#convex/_generated/api.js';
	import { call } from '#lib/client/call.svelte.ts';
	import { CommitFeed, type Commit } from '#lib/client/feed.svelte.ts';
	import { quality, sampleFrames } from '#lib/client/quality.svelte.ts';
	import {
		CATEGORY_NAMES,
		effectTier,
		SKIP_WAIT_MS,
		DENOMS,
		type Chips,
		type GameEvent,
		type PublicView,
		type SeatView
	} from '#lib/rules/client.ts';
	import ActionBar from './ActionBar.svelte';
	import Card from './Card.svelte';
	import ChipStack from './ChipStack.svelte';
	import Dealer, { type Pose } from './Dealer.svelte';
	import Seat from './Seat.svelte';
	import { DEALER_ANCHOR, POT_ANCHOR, seatAnchor } from './layout';

	let {
		roomId,
		gameId,
		view,
		commits,
		seat,
		seatCommits,
		meId,
		avatars
	}: {
		roomId: Id<'rooms'>;
		gameId: string;
		view: PublicView;
		commits: Commit[];
		seat: SeatView | null;
		seatCommits: Commit[];
		meId: string;
		avatars: Map<string, string | null>;
	} = $props();

	const me = $derived(view.players.find((p) => p.userId === meId && p.seat !== null) ?? null);
	const mySeatNo = $derived(me?.seat ?? null);
	const opponents = $derived(view.players.filter((p) => p.seat !== null && p.userId !== meId));
	const names = $derived(new Map(view.players.map((p) => [p.userId, p.name])));
	const winnerBest = $derived(
		new Set(view.phase === 'between' ? (view.lastHand?.winners.flatMap((w) => w.cards) ?? []) : [])
	);

	let now = $state(Date.now());
	$effect(() => {
		const t = setInterval(() => (now = Date.now()), 1000);
		return () => clearInterval(t);
	});

	// ---- effects -------------------------------------------------------------
	let w = $state(360);
	let h = $state(480);
	let pose = $state<Pose>('idle');
	let poseTimer: ReturnType<typeof setTimeout> | undefined;
	function setPose(p: Pose, ms: number) {
		pose = p;
		clearTimeout(poseTimer);
		poseTimer = setTimeout(() => (pose = 'idle'), ms);
	}

	interface Flight {
		id: number;
		kind: 'chip' | 'card';
		denom: number;
		from: { x: number; y: number };
		to: { x: number; y: number };
		delay: number;
	}
	interface Label {
		id: number;
		text: string;
		at: { x: number; y: number };
		big: boolean;
	}
	let flights = $state<Flight[]>([]);
	let labels = $state<Label[]>([]);
	let banner = $state<{ id: number; text: string; sub: string } | null>(null);
	let takeover = $state<{ text: string; sub: string } | null>(null);
	let nextId = 1;

	const anchorOf = (who: string) => {
		if (who === 'pot') return POT_ANCHOR;
		if (who === 'dealer') return DEALER_ANCHOR;
		if (who === meId && mySeatNo !== null) return { x: 50, y: 98 };
		const p = view.players.find((q) => q.userId === who);
		return p?.seat != null ? seatAnchor(p.seat, mySeatNo) : DEALER_ANCHOR;
	};
	const flyChip = (from: string, to: string, chips: Chips, delay = 0) => {
		if (flights.length > 14) return;
		const i = chips.findLastIndex((n) => n > 0);
		flights.push({
			id: nextId++,
			kind: 'chip',
			denom: DENOMS[Math.max(0, i)]!,
			from: anchorOf(from),
			to: anchorOf(to),
			delay
		});
	};
	const say = (who: string, text: string, big = false) => {
		const id = nextId++;
		labels.push({ id, text, at: anchorOf(who), big });
		setTimeout(() => (labels = labels.filter((l) => l.id !== id)), big ? 2200 : 1500);
	};
	async function confetti(power: number) {
		if (quality.low) return;
		const { default: c } = await import('canvas-confetti');
		c({ particleCount: power, spread: 70, origin: { y: 0.55 }, disableForReducedMotion: true });
		sampleFrames();
	}

	function handle(e: GameEvent) {
		switch (e.t) {
			case 'hand': {
				setPose('shuffle', 900);
				setTimeout(() => setPose('deal', 1200), 900);
				const dealt = e.dealt;
				dealt.forEach((id, k) => {
					for (let r = 0; r < 2; r++)
						flights.push({
							id: nextId++,
							kind: 'card',
							denom: 0,
							from: DEALER_ANCHOR,
							to: anchorOf(id),
							delay: 900 + (r * dealt.length + k) * 90
						});
				});
				break;
			}
			case 'chips':
				flyChip(e.from, e.to, e.chips);
				break;
			case 'act': {
				const label =
					e.kind === 'fold'
						? 'Fold'
						: e.kind === 'check'
							? 'Check'
							: e.allIn
								? 'ALL IN!'
								: e.kind === 'call'
									? `Call ${e.amount}`
									: e.kind === 'bet'
										? `Bet ${e.amount}`
										: `Raise to ${e.amount}`;
				say(e.userId, label, effectTier(e) === 'moment');
				if (e.allIn) confetti(30);
				break;
			}
			case 'win': {
				const tier = effectTier(e);
				const name = names.get(e.userId) ?? 'Someone';
				const what = e.category ? CATEGORY_NAMES[e.category] : 'everyone folded';
				if (tier === 'takeover') {
					takeover = {
						text: CATEGORY_NAMES[e.category!].toUpperCase(),
						sub: `${name} takes ${e.amount}`
					};
					setTimeout(() => (takeover = null), quality.low ? 1500 : 3200);
					confetti(160);
				} else {
					banner = {
						id: nextId++,
						text: `${name} wins ${e.amount}`,
						sub: e.uncontested ? 'Nobody wanted to see it' : `with ${what}`
					};
					setTimeout(() => (banner = null), 2600);
					if (tier === 'moment') confetti(70);
				}
				setPose('push', 1400);
				break;
			}
			case 'pocket':
				setPose('pocket', 1600);
				say('dealer', `slips ${e.amount} into his pocket`);
				break;
			case 'loan':
				setPose('push', 1400);
				say(e.userId, `+${e.amount} loan`, true);
				break;
			case 'interest':
				say(e.userId, `+${e.amount} interest`);
				break;
			case 'repay':
				say(e.userId, `${e.amount} to the dealer`);
				break;
			case 'bust':
				say(e.userId, 'BUST!', true);
				setPose('shrug', 1600);
				break;
		}
	}

	const feed = new CommitFeed((events) => {
		let delay = 0;
		for (const e of events) {
			setTimeout(() => handle(e), delay);
			if (e.t === 'chips' || e.t === 'win') delay += 140;
		}
	});
	$effect(() => feed.ingest(gameId, commits));
	// Private commits (my hole cards) need no animation beyond the deal flights.
	$effect(() => void seatCommits);

	function flightAnim(node: HTMLElement, f: Flight) {
		const dx = ((f.to.x - f.from.x) / 100) * w;
		const dy = ((f.to.y - f.from.y) / 100) * h;
		const a = node.animate(
			[
				{ transform: 'translate(-50%, -50%) scale(0.9)', opacity: 1 },
				{
					transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(1)`,
					opacity: 1,
					offset: 0.85
				},
				{ transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(1)`, opacity: 0 }
			],
			{
				duration: quality.low ? 250 : 520,
				delay: f.delay,
				easing: 'cubic-bezier(.3,.7,.3,1)',
				fill: 'both'
			}
		);
		a.onfinish = () => (flights = flights.filter((x) => x.id !== f.id));
	}

	// ---- seat menu -----------------------------------------------------------
	let menuFor = $state<string | null>(null);
	const menuPlayer = $derived(view.players.find((p) => p.userId === menuFor));
	async function vote(type: 'kick' | 'skip', target: string) {
		menuFor = null;
		await call(api.votes.call, { roomId, type, target: target as Id<'users'> });
	}
</script>

<div class="flex min-h-0 flex-1 flex-col">
	<div
		class="relative mx-auto w-full max-w-md flex-1"
		style:min-height="58dvh"
		bind:clientWidth={w}
		bind:clientHeight={h}
	>
		<img
			src="/art/table.svg"
			alt=""
			class="absolute inset-x-[4%] top-[6%] h-[88%] w-[92%]"
			draggable="false"
		/>
		<img
			src="/art/smoke.svg"
			alt=""
			class="ambient smoke pointer-events-none absolute inset-x-0 top-0 w-full opacity-80"
			draggable="false"
		/>

		<div
			class="absolute -translate-x-1/2 -translate-y-1/2"
			style:left="{DEALER_ANCHOR.x}%"
			style:top="{DEALER_ANCHOR.y - 6}%"
		>
			<Dealer {pose} size={92} />
		</div>

		<!-- board -->
		<div class="absolute left-1/2 flex -translate-x-1/2 gap-1" style:top="35%">
			{#each view.board as c (c)}
				<div in:fly={{ y: -20, duration: quality.low ? 0 : 300 }}>
					<Card card={c} size="md" glow={winnerBest.has(c)} />
				</div>
			{/each}
		</div>

		<!-- pot -->
		{#if view.potValue > 0}
			<div
				class="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center"
				style:left="{POT_ANCHOR.x}%"
				style:top="{POT_ANCHOR.y}%"
			>
				<ChipStack chips={view.pot} size={20} />
				<span class="text-xs font-bold text-lamp">Pot {view.potValue}</span>
			</div>
		{/if}

		{#each opponents as p (p.userId)}
			{@const a = seatAnchor(p.seat!, mySeatNo)}
			<div
				class="absolute -translate-x-1/2 -translate-y-1/2"
				style:left="{a.x}%"
				style:top="{a.y}%"
			>
				<Seat
					player={p}
					toAct={view.toAct === p.userId}
					button={view.button === p.seat}
					waitedMs={view.toAct === p.userId ? now - view.turnStartedAt : 0}
					avatar={avatars.get(p.userId) ?? null}
					onclick={() => (menuFor = p.userId)}
				/>
			</div>
		{/each}

		<!-- flights -->
		{#each flights as f (f.id)}
			<div
				class="pointer-events-none absolute z-20"
				style:left="{f.from.x}%"
				style:top="{f.from.y}%"
				use:flightAnim={f}
			>
				{#if f.kind === 'card'}<Card size="sm" />{:else}<span
						class="block size-5 rounded-full border-2 border-dashed border-ink"
						style:background={f.denom === 5
							? '#c8443a'
							: f.denom === 10
								? '#2f6db5'
								: f.denom === 25
									? '#2f8a4e'
									: '#2a2230'}
					></span>{/if}
			</div>
		{/each}

		{#each labels as l (l.id)}
			<div
				class="pointer-events-none absolute z-30 -translate-x-1/2 whitespace-nowrap rounded-full px-3 py-1 font-bold shadow-lg"
				class:text-lg={l.big}
				class:bg-cherry={l.big}
				class:bg-black={!l.big}
				class:text-xs={!l.big}
				style:left="{l.at.x}%"
				style:top="{l.at.y - 9}%"
				in:fly={{ y: 10, duration: 200 }}
				out:fly={{ y: -16, duration: 300 }}
			>
				{l.text}
			</div>
		{/each}

		{#if banner}
			{#key banner.id}
				<div
					class="pointer-events-none absolute inset-x-6 top-[47%] z-30 text-center"
					in:scale={{ start: 0.6, duration: 250 }}
					out:fly={{ y: -20, duration: 300 }}
				>
					<p class="font-display text-3xl text-lamp drop-shadow-[0_2px_0_#000]">{banner.text}</p>
					<p class="text-sm text-ink/80">{banner.sub}</p>
				</div>
			{/key}
		{/if}
	</div>

	<!-- my seat -->
	{#if me && seat}
		<div class="mx-auto flex w-full max-w-md flex-col gap-2 px-3 pb-3">
			<div class="flex items-end justify-between">
				<div class="flex gap-1.5">
					{#each seat.hole as c (c)}<div in:fly={{ y: 30, duration: quality.low ? 0 : 300 }}>
							<Card card={c} size="lg" dim={me.folded} glow={winnerBest.has(c)} />
						</div>{/each}
				</div>
				<div class="text-right">
					<p class="text-xs text-ink/60">
						{me.name}{view.button === me.seat ? ' · dealer button' : ''}
					</p>
					<p class="font-mono text-2xl text-lamp">{me.stackValue}</p>
					{#if me.debt > 0}<p class="text-xs text-cherry">owes the house {me.debt}</p>{/if}
					{#if me.streetBet > 0}<p class="text-xs">in: {me.streetBet}</p>{/if}
				</div>
			</div>
			{#if view.toAct === meId}<p class="text-center text-sm font-semibold text-lamp">
					Your move
				</p>{/if}
			<ActionBar {roomId} {view} {seat} myStack={me.stack} />
		</div>
	{/if}
</div>

{#if menuPlayer}
	<div
		class="fixed inset-0 z-40 flex items-end bg-black/50"
		role="presentation"
		onclick={() => (menuFor = null)}
	>
		<div
			class="panel mx-auto mb-6 flex w-[90%] max-w-sm flex-col gap-2"
			role="dialog"
			tabindex="-1"
			onclick={(e) => e.stopPropagation()}
			onkeydown={() => {}}
		>
			<p class="font-semibold">{menuPlayer.name}</p>
			<p class="text-xs text-ink/60">
				{menuPlayer.stackValue} chips{menuPlayer.debt ? ` · owes ${menuPlayer.debt}` : ''}
			</p>
			{#if view.toAct === menuPlayer.userId}
				<button
					class="btn-ghost"
					disabled={now - view.turnStartedAt < SKIP_WAIT_MS}
					onclick={() => vote('skip', menuPlayer.userId)}
				>
					{now - view.turnStartedAt < SKIP_WAIT_MS
						? `Vote to skip in ${Math.ceil((SKIP_WAIT_MS - (now - view.turnStartedAt)) / 1000)}s`
						: 'Vote to skip their turn'}
				</button>
			{/if}
			<button class="btn-red" onclick={() => vote('kick', menuPlayer.userId)}>Vote to kick</button>
			<button class="btn-ghost" onclick={() => (menuFor = null)}>Never mind</button>
		</div>
	</div>
{/if}

{#if takeover}
	<button
		class="takeover fixed inset-0 z-50 flex flex-col items-center justify-center"
		onclick={() => (takeover = null)}
		transition:scale={{ start: 1.2, duration: 300 }}
	>
		<div class="beam left ambient"></div>
		<div class="beam right ambient"></div>
		<p class="neon font-display text-5xl">{takeover.text}</p>
		<p class="mt-3 text-lg text-ink">{takeover.sub}</p>
		<p class="mt-8 text-xs text-ink/50">tap to skip</p>
	</button>
{/if}

<style>
	.smoke {
		animation: drift 24s ease-in-out infinite alternate;
		will-change: transform;
	}
	@keyframes drift {
		to {
			transform: translate(-6%, 3%) scale(1.08);
		}
	}
	.takeover {
		background: radial-gradient(circle at 50% 45%, rgba(40, 20, 10, 0.85), rgba(0, 0, 0, 0.95));
		overflow: hidden;
	}
	.neon {
		color: #fff4d6;
		text-shadow:
			0 0 6px #ffd48a,
			0 0 18px #ff8a3c,
			0 0 36px #c8443a;
		animation: flicker 1.2s steps(2) 2;
	}
	@keyframes flicker {
		50% {
			opacity: 0.6;
		}
	}
	.beam {
		position: absolute;
		top: -10%;
		width: 40%;
		height: 130%;
		background: linear-gradient(to bottom, rgba(255, 212, 138, 0.35), transparent 70%);
		clip-path: polygon(45% 0, 55% 0, 100% 100%, 0 100%);
	}
	.beam.left {
		left: 5%;
		transform-origin: 50% 0;
		animation: sweep 1.6s ease-in-out infinite alternate;
	}
	.beam.right {
		right: 5%;
		transform-origin: 50% 0;
		animation: sweep 1.6s ease-in-out infinite alternate-reverse;
	}
	@keyframes sweep {
		from {
			transform: rotate(-14deg);
		}
		to {
			transform: rotate(14deg);
		}
	}
</style>
