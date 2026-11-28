<!--
	The Pile-Up table: the same felt, seats and Telly as poker, with the draw
	pile under Telly, the discard pile in the middle, your hand fanned along
	the bottom and your bar under it. It turns the game's events into what
	everyone sees; Telly's beam moves every card (cardWork.svelte.ts).
-->
<script lang="ts">
	import { goto } from '$app/navigation';
	import { useQuery } from 'convex-svelte';
	import { onMount, untrack } from 'svelte';
	import { api } from '#convex/_generated/api.js';
	import type { Id } from '#convex/_generated/dataModel.js';
	import { call } from '#lib/client/call.svelte.ts';
	import { ticking } from '#lib/client/clock.svelte.ts';
	import { CommitFeed, type Commit } from '#lib/client/feed.svelte.ts';
	import { quality, sampleFrames } from '#lib/client/quality.svelte.ts';
	import { play as sound } from '#lib/client/sound.svelte.ts';
	import { readStored, writeStored } from '#lib/client/stored.ts';
	import {
		DEALER_NAME,
		DEAL_CLOCK_MS,
		SKIP_WAIT_MS,
		drawValue,
		type Color,
		type GameEvent,
		type PileEvent,
		type PileIntent,
		type PileSeatView,
		type PileView
	} from '#lib/rules/client.ts';
	import { readyLine } from '../format';
	import BackToEnd from '../table/BackToEnd.svelte';
	import BeamLayer from '../table/BeamLayer.svelte';
	import { Dealer, TV_PIVOT } from '../table/dealer.svelte';
	import EmoteBubble from '../table/EmoteBubble.svelte';
	import { EMOJI } from '../table/emotes';
	import { countdown, tally } from '../table/faces';
	import Felt from '../table/Felt.svelte';
	import Flights from '../table/Flights.svelte';
	import { Flights as FlightList } from '../table/flights.svelte';
	import Spotlight from '../table/Spotlight.svelte';
	import { HAND, STAGE_W, type Pt } from '../table/geometry';
	import { CardWork, THROW_MS, type Lift } from './cardWork.svelte';
	import { zoomCards } from './faceArt.svelte';
	import HeldFan from '../table/HeldFan.svelte';
	import Labels, { Sayings } from '../table/Labels.svelte';
	import { Reveal } from '../table/reveal.svelte';
	import RoundEnd, { type RoundEndAction } from '../table/RoundEnd.svelte';
	import SeatTile from '../table/SeatTile.svelte';
	import { flat, Stage } from '../table/stage.svelte';
	import Tv from '../table/Tv.svelte';
	import { HAND_CARD_W, RING } from './geometry';
	import FlatPiles from './FlatPiles.svelte';
	import Hand from './Hand.svelte';
	import { pileLineup } from './lineup';
	import PileDock from './PileDock.svelte';
	import Piles from './Piles.svelte';
	import Thrown from './Thrown.svelte';

	let {
		roomId,
		gameId,
		view,
		commits,
		seat,
		meId,
		avatars,
		onseat,
		onsend,
		width = $bindable(0)
	}: {
		roomId: Id<'rooms'>;
		gameId: string;
		view: PileView;
		commits: Commit[];
		seat: PileSeatView | null;
		meId: string;
		avatars: Map<string, string | null>;
		onseat?: (userId: string) => void;
		/** where moves go: the server, unless a dev page plays the game itself */
		onsend?: (intent: PileIntent) => Promise<void>;
		width?: number;
	} = $props();

	const me = $derived(view.players.find((p) => p.userId === meId && p.seat !== null) ?? null);
	const others = $derived(view.players.filter((p) => p.seat !== null && p.userId !== me?.userId));
	const playing = $derived(view.phase === 'playing');
	const legal = $derived(seat?.legal ?? null);
	const hand = $derived(me && seat ? seat.hand : []);
	const clock = ticking(1000);

	const stage = new Stage(
		() => view.players,
		() => me
	);
	zoomCards(() => stage.scale);
	$effect(() => {
		width = STAGE_W * stage.scale;
	});
	const dealer = new Dealer(() => quality.low);
	onMount(() => dealer.start());
	const flights = new FlightList();
	const cards = new CardWork({ stage, dealer, flights, me: () => me?.userId ?? null });

	// choosing: a card to play once you name its colour, a 7 waiting for who to swap with
	let selected = $state<number | null>(null);
	let colorFor = $state<number | null>(null);
	let swapWith = $state<number | null>(null);
	let busy = $state(false);
	$effect(() => {
		void view.turnNo;
		untrack(() => {
			selected = null;
			colorFor = null;
			swapWith = null;
		});
	});

	/** where the card you just played left your hand, for the beam to lift it from there */
	let lifted: { card: number; lift: Lift } | null = null;
	function liftOf(card: number): Lift | null {
		const el = stage.el?.querySelector<HTMLElement>(`[data-card="${card}"]`);
		if (!el || !stage.el) return null;
		const r = el.getBoundingClientRect();
		const s = stage.el.getBoundingClientRect();
		return {
			at: [
				(r.left + r.width / 2 - s.left) / stage.scale,
				(r.top + r.height / 2 - s.top) / stage.scale
			],
			w: HAND_CARD_W,
			rot: Number(el.dataset.rot ?? 0)
		};
	}
	async function send(intent: PileIntent) {
		if (intent.kind === 'play') {
			const lift = liftOf(intent.card);
			lifted = lift ? { card: intent.card, lift } : null;
		}
		busy = true;
		try {
			if (onsend) await onsend(intent);
			else await call(api.games.act, { roomId, turnNo: view.turnNo, intent: intent as never });
		} finally {
			busy = false;
		}
	}
	const FLICK_KEY = 'shuffle:pile:flicked';
	let knowsFlick = $state(readStored(FLICK_KEY) !== null);
	function playCard(card: number) {
		if (!legal) return;
		if (!knowsFlick) {
			knowsFlick = true;
			writeStored(FLICK_KEY, '1');
		}
		if (legal.needsTarget.includes(card)) swapWith = card;
		else if (legal.needsColor.includes(card)) colorFor = card;
		else void send({ kind: 'play', card });
	}
	function nameColor(color: Color) {
		if (legal?.pick) void send({ kind: 'pick', color });
		else if (colorFor !== null) void send({ kind: 'play', card: colorFor, color });
	}
	function tapSeat(userId: string) {
		if (swapWith !== null) void send({ kind: 'play', card: swapWith, target: userId });
		else onseat?.(userId);
	}

	// between rounds: who won; once half the table is ready, Telly counts down to the deal
	const result = $derived(view.phase === 'between' ? view.lastRound : null);
	let skippedRound = $state(-1);
	const skippers = $derived(new Set(result?.skipped ?? []));
	const iSkipped = $derived(
		!!me && !!result && (skippers.has(me.userId) || skippedRound === result.roundNo)
	);
	const voters = $derived(view.players.filter((p) => p.seat !== null && p.status === 'active'));
	const isReady = (userId: string) => skippers.has(userId) || (userId === me?.userId && iSkipped);
	const readyStatus = $derived(
		result
			? readyLine(
					voters.filter((p) => isReady(p.userId)).length,
					voters.length,
					result.dealAt ?? null,
					clock.now
				)
			: null
	);
	function nextRound() {
		if (!result) return;
		skippedRound = result.roundNo;
		sound('tap', { volume: 0.5 });
		void send({ kind: 'skip' });
	}

	// the round-end screen, as in every game: the table plays the round out, the
	// lights go on the winner, then Telly pulls the screen up out of his own
	const reveal = new Reveal(() => ({
		ended: result?.roundNo ?? null,
		playing: view.phase === 'playing' ? view.roundNo : null
	}));
	$effect(() => {
		if (reveal.presenting >= 0) untrack(() => dealer.present());
	});
	const spotlit = $derived(
		result?.winner &&
			reveal.spot === result.roundNo &&
			reveal.presenting !== result.roundNo &&
			stage.has(result.winner)
			? result.winner
			: null
	);
	const lineup = $derived(pileLineup(view, me?.userId ?? null, avatars));
	/** SEE TABLE: the round you put the screen away on */
	let hiddenRound = $state(-1);
	const endShown = $derived(
		!!result &&
			lineup.length > 0 &&
			reveal.shown === result.roundNo &&
			hiddenRound !== result.roundNo
	);
	const endAction: RoundEndAction = $derived(
		me?.status === 'active' ? (iSkipped ? 'ready' : 'next') : 'hide'
	);
	function endGo() {
		if (!result) return;
		if (endAction === 'hide') hiddenRound = result.roundNo;
		else if (!iSkipped) nextRound();
	}
	async function leave() {
		await call(api.rooms.leaveRoom, { roomId });
		goto('/');
	}

	// Telly: a pile-up's total on his screen, or the seconds to the next round
	$effect(() => {
		const pending = pendingShown;
		if (pending > 0) {
			dealer.count = tally(`+${pending}`);
			return () => (dealer.count = null);
		}
		const end = result?.dealAt;
		if (!end) return;
		const tick = () => {
			const left = end - Date.now();
			dealer.count = left > 0 ? countdown(Math.ceil(left / 1000), left / DEAL_CLOCK_MS) : null;
		};
		tick();
		const t = setInterval(tick, 200);
		return () => {
			clearInterval(t);
			dealer.count = null;
		};
	});
	const STALL_MS = 15_000;
	const stalled = $derived(!!view.toAct && playing && clock.now - view.turnStartedAt > STALL_MS);
	$effect(() => dealer.doze(stalled));
	onMount(() => () => dealer.doze(false));
	$effect(() => {
		const who = view.toAct;
		untrack(() => {
			if (dealer.busy) return;
			if (!who) dealer.rest();
			else dealer.look(who === me?.userId ? HAND[0] : stage.avatarAt(who)[0]);
		});
	});

	// what happened, on the felt and over the seats
	const sayings = new Sayings();
	const say = (at: Pt, text: string) => sayings.say(at, text);
	const middle = () => flat(...RING.c);
	let flips = $state<{ cards: number[]; color: Color } | null>(null);
	let flipTimer: ReturnType<typeof setTimeout> | undefined;
	$effect(() => () => clearTimeout(flipTimer));

	async function confetti(power: number) {
		if (quality.low) return;
		const { default: c } = await import('canvas-confetti');
		c({ particleCount: power, spread: 70, origin: { y: 0.6 }, disableForReducedMotion: true });
		sampleFrames();
	}

	/** who passes their hand to whom on a 0, in the order it goes */
	function passRing(direction: 1 | -1) {
		const ring = view.players
			.filter((p) => p.seat !== null && p.inRound && !p.out)
			.sort((a, b) => (a.seat! - b.seat!) * direction);
		return ring.map((p, i) => ({
			from: ring[(i - 1 + ring.length) % ring.length]!.userId,
			to: p.userId
		}));
	}

	function handle(e: PileEvent, counts: Record<string, number>) {
		switch (e.t) {
			case 'round':
				dealer.hush();
				flips = null;
				sound('shuffle', { volume: 0.6 });
				cards.give(e.dealt, 7);
				break;
			case 'play':
				cards.played(
					e.userId,
					e.card,
					e.userId === me?.userId && lifted?.card === e.card ? lifted.lift : null
				);
				sound('flip', { volume: 0.8, delayMs: 300 });
				break;
			case 'drew':
				if (e.reason === 'take') {
					// the countdown switches to this take only now, as its cards start to fly
					cards.taking(e.userId);
					say(stage.labelAt(e.userId), `+${e.count}`);
					if (e.count >= 10) dealer.show('wow', 2);
				}
				cards.give([e.userId], e.count, e.reason === 'take');
				break;
			case 'pileUp':
				dealer.show('wow', 1.2);
				if (e.total >= 10) sound('allIn', { volume: 0.7 });
				break;
			case 'skipped':
				say(stage.labelAt(e.userId), 'SKIPPED');
				break;
			case 'reverse':
				say(middle(), 'TURN BACK');
				break;
			case 'skipAll':
				say(stage.labelAt(e.userId), 'GO AGAIN');
				break;
			case 'swap':
				say(stage.labelAt(e.userId), 'SWAP!');
				say(stage.labelAt(e.with), 'SWAP!');
				cards.handOver(e.with, e.userId, counts[e.userId] ?? 0, true);
				cards.handOver(e.userId, e.with, counts[e.with] ?? 0, true);
				break;
			case 'passHands':
				say(middle(), 'PASS IT ON');
				for (const { from, to } of passRing(e.direction))
					cards.handOver(from, to, counts[to] ?? 0, false);
				break;
			case 'dump':
				if (e.cards.length) say(stage.labelAt(e.userId), `DUMPED ${e.cards.length}`);
				break;
			case 'spin':
				clearTimeout(flipTimer);
				flips = { cards: e.flipped, color: e.color };
				flipTimer = setTimeout(() => (flips = null), 3200);
				dealer.show('wow', 1.5);
				say(stage.labelAt(e.userId), `+${e.flipped.length}`);
				cards.give([e.userId], e.flipped.length);
				break;
			case 'out':
				dealer.show('cry', 2.2);
				say(stage.labelAt(e.userId), 'OUT!');
				cards.takeBack(e.userId, e.count);
				sound('allIn', { volume: 0.8 });
				break;
			case 'reshuffle':
				say(middle(), 'RESHUFFLE');
				cards.reshuffle();
				sound('shuffle', { volume: 0.5 });
				break;
			case 'roundEnd':
				dealer.show('happy', 2);
				if (e.winner) say(stage.labelAt(e.winner), 'WINS THE ROUND');
				if (e.winner === me?.userId) {
					sound('win', { volume: 0.8, delayMs: 200 });
					confetti(90);
				}
				break;
		}
	}
	/** each hand's count as the last commit left it */
	let counted: Record<string, number> = {};
	/** one after another: whatever follows a played card waits for it to land */
	const feed = new CommitFeed((events: GameEvent[]) => {
		let at = 0;
		let thrown = -1;
		const counts = Object.fromEntries(view.players.map((p) => [p.userId, p.count]));
		for (const e of events as unknown as PileEvent[]) {
			// hold back what the new view already shows, before it paints
			if (e.t === 'play') {
				cards.reserve(THROW_MS);
				thrown = e.card;
			}
			if (e.t === 'pileUp' && thrown >= 0) cards.holdPile(e.total - drawValue(thrown));
			if (e.t === 'drew') cards.expect(e.userId, e.count, e.reason === 'take');
			if (e.t === 'spin') cards.expect(e.userId, e.flipped.length);
			if (e.t === 'round') for (const id of e.dealt) cards.expect(id, 7);
			const moved =
				e.t === 'swap'
					? [e.userId, e.with]
					: e.t === 'passHands'
						? passRing(e.direction).map((r) => r.to)
						: [];
			for (const id of moved) cards.holdHand(id, counted[id] ?? 0, counts[id] ?? 0);
			if (at === 0) untrack(() => handle(e, counts));
			else setTimeout(() => handle(e, counts), at);
			at += e.t === 'play' ? THROW_MS * 0.85 : e.t === 'pileUp' ? 150 : 120;
		}
	});
	$effect(() => {
		feed.ingest(gameId, commits);
		counted = untrack(() => Object.fromEntries(view.players.map((p) => [p.userId, p.count])));
	});

	/** New cards in your hand fly in from the deck (or a swapped hand) and show as they land. */
	let known: Set<number> | null = null;
	$effect(() => {
		const now = me && seat ? seat.hand : null;
		untrack(() => {
			if (!now) return void (known = null);
			const fresh = known ? now.filter((c) => !known!.has(c)) : [];
			known = new Set(now);
			if (fresh.length) cards.arrive(fresh);
		});
	});
	/** your turn waits until the cards flying into your hand have all landed */
	const landing = $derived(cards.incoming.size > 0);
	/** a pile-up stays on the felt while its cards are taken, counting down */
	/**
	 * The pile-up on the felt: while a draw card is in the air, the total from
	 * before it; once it lands, the new total, then what's still flying to
	 * whoever took it.
	 */
	const pendingShown = $derived(
		cards.heldPile !== null ? cards.heldPile || cards.takingLeft : view.pending || cards.takingLeft
	);

	// reactions, and a chime on your turn
	const recent = useQuery(api.social.recentEmotes, () => ({ roomId }));
	const bubbles = $derived((recent.data ?? []).filter((e) => clock.now - e.at < 4_000));
	const myBubble = $derived(bubbles.findLast((b) => b.userId === me?.userId) ?? null);
	const emote = (emote: string) => call(api.social.emote, { roomId, emote });
	let chimed = -1;
	$effect(() => {
		if (view.toAct === me?.userId && view.turnNo !== chimed) {
			chimed = view.turnNo;
			sound('turn', { volume: 0.8 });
		}
	});

	const hint = $derived.by(() => {
		if (!legal) return null;
		if (swapWith !== null) return 'TAP WHO TO SWAP HANDS WITH';
		if (legal.pick) return 'PICK A COLOUR TO FLIP FOR';
		if (colorFor !== null) return 'PICK THE COLOUR';
		if (legal.take) return legal.playable.length ? `PILE ON +${view.lastDraw} OR TAKE THEM` : null;
		if (legal.keep) return legal.playable.length ? 'PLAY IT OR KEEP IT' : null;
		return legal.playable.length && !knowsFlick ? 'FLICK A CARD ONTO THE PILE' : null;
	});
	const alive = (p: { inRound: boolean; out: boolean }) => p.inRound && !p.out;
</script>

<div
	class="wrap"
	style:view-transition-name="felt"
	data-round={view.roundNo}
	data-turn={view.turnNo}
>
	<div class="box" bind:clientWidth={stage.boxW} bind:clientHeight={stage.boxH}>
		<div
			class="stage"
			bind:this={stage.el}
			style:width="{STAGE_W}px"
			style:height="{stage.height}px"
			style:transform="translate({stage.offX}px, {stage.offY}px) scale({stage.scale})"
		>
			<Felt>
				<Piles direction={view.direction} pending={pendingShown} {flips} />
			</Felt>

			<div class="overlay">
				<FlatPiles
					cards={[...view.under, ...(view.top === null ? [] : [view.top])].filter(
						(c) => !cards.hidden.has(c)
					)}
					drawCount={view.drawCount}
					named={view.top !== null && !cards.hidden.has(view.top) && view.stage !== 'pick'
						? view.color
						: null}
					lit={cards.holdingDeck > 0}
				/>
				<BeamLayer {dealer} height={stage.height} scale={stage.scale} />
				<Tv {dealer} />
				<button
					class="poke"
					aria-label="Poke {DEALER_NAME}"
					style:left="{TV_PIVOT[0]}px"
					style:top="{TV_PIVOT[1] - 6}px"
					onclick={() => dealer.poke()}
				></button>
				{#each others as p (p.userId)}
					{#if playing && alive(p) && p.count > 0}
						<HeldFan
							at={stage.avatarAt(p.userId)}
							side={stage.sideOf(p.userId)}
							acting={view.toAct === p.userId}
						/>
					{/if}
				{/each}
				{#each others as p, i (p.userId)}
					{@const [ax, ay] = stage.avatarAt(p.userId)}
					<SeatTile
						x={ax}
						y={ay}
						name={p.name}
						userId={p.userId}
						photo={avatars.get(p.userId) ?? null}
						stack={null}
						count={playing && alive(p) ? p.count - (cards.owed[p.userId] ?? 0) : null}
						settled={!cards.owed[p.userId]}
						out={p.inRound && p.out && (playing || !!result)}
						outAt={view.settings.outAt}
						acting={view.toAct === p.userId}
						idle={view.toAct === p.userId && clock.now - view.turnStartedAt > SKIP_WAIT_MS}
						away={p.status === 'sitting_out'}
						winner={result?.winner === p.userId}
						ready={!!result && skippers.has(p.userId)}
						pickable={swapWith !== null && alive(p)}
						delay={0.35 + i * 0.07}
						side={stage.sideOf(p.userId)}
						onclick={() => tapSeat(p.userId)}
					/>
				{/each}
				{#if me && playing && alive(me)}
					<Hand
						hand={hand.filter((c) => !cards.hidden.has(c) && !cards.incoming.has(c))}
						playable={legal?.playable ?? []}
						turn={!!legal && !landing && !legal.pick && colorFor === null && swapWith === null}
						bind:selected
						hint={landing ? null : hint}
						onplay={playCard}
					/>
				{/if}
				{#each cards.thrown as t (t.id)}
					<Thrown {dealer} {...t} ondone={() => cards.landed(t.id)} />
				{/each}
				{#each bubbles.filter((b) => b.userId !== me?.userId) as b (b.id)}
					{@const [x, y] = stage.avatarAt(b.userId)}
					<div class="said" style:left="{x + 30}px" style:top="{y - 50}px">
						<EmoteBubble char={EMOJI[b.emote] ?? ''} />
					</div>
				{/each}
				<Labels {sayings} />
			</div>
		</div>
		{#if result && lineup.length && hiddenRound === result.roundNo}
			<BackToEnd onclick={() => (hiddenRound = -1)} />
		{/if}
	</div>

	{#if me}
		<PileDock
			name={me.name}
			userId={me.userId}
			photo={avatars.get(me.userId) ?? null}
			count={hand.filter((c) => !cards.incoming.has(c)).length}
			outAt={view.settings.outAt}
			legal={legal && !landing && colorFor === null && swapWith === null ? legal : null}
			colors={!landing && (!!legal?.pick || colorFor !== null)}
			swapping={swapWith !== null}
			between={result && me.status === 'active' && !endShown ? (iSkipped ? 'ready' : 'next') : null}
			status={readyStatus}
			away={me.status === 'sitting_out'}
			out={playing && me.inRound && me.out}
			{busy}
			emote={myBubble ? { id: String(myBubble.id), char: EMOJI[myBubble.emote] ?? '' } : null}
			onaction={(kind) =>
				kind === 'skip'
					? nextRound()
					: void send(kind === 'return' ? { kind: 'return' } : { kind })}
			oncolor={nameColor}
			oncancel={() => (swapWith = null)}
			onemote={emote}
			bind:face={stage.myFace}
		/>
	{/if}
</div>

<Spotlight
	at={spotlit
		? [
				spotlit === me?.userId
					? (stage.myStack() ?? [0, 0])
					: stage.toScreen(stage.avatarAt(spotlit))
			]
		: []}
	r={Math.max(56, 70 * stage.scale)}
/>

{#if endShown && result}
	<RoundEnd
		no={result.roundNo}
		title="ROUND OVER"
		label="Round over"
		next="NEXT ROUND"
		rows={lineup}
		voters={voters.map((p) => ({
			userId: p.userId,
			name: p.userId === me?.userId ? 'You' : p.name,
			photo: avatars.get(p.userId) ?? null,
			done: isReady(p.userId)
		}))}
		action={endAction}
		dealAt={result.dealAt ?? null}
		from={stage.toScreen(TV_PIVOT)}
		bubbles={new Map(
			bubbles.map((b) => [b.userId, { id: String(b.id), char: EMOJI[b.emote] ?? '' }])
		)}
		onaction={endGo}
		onleave={leave}
		seated={!!me}
		onemote={me ? emote : null}
	/>
{/if}

<Flights {flights} />

<style>
	.wrap {
		position: relative;
		isolation: isolate;
		flex: 1;
		min-height: 0;
		display: flex;
		flex-direction: column;
	}
	.box {
		position: relative;
		flex: 1;
		min-width: 0;
		min-height: 0;
		overflow-x: clip;
	}
	.stage {
		position: absolute;
		left: 0;
		top: 0;
		transform-origin: 0 0;
	}
	.overlay {
		position: absolute;
		inset: 0;
		pointer-events: none;
	}
	.poke {
		position: absolute;
		width: 96px;
		height: 86px;
		margin: -43px 0 0 -48px;
		border-radius: 22px;
		pointer-events: auto;
	}
	.said {
		position: absolute;
	}
</style>
