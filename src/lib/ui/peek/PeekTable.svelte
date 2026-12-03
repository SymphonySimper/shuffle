<!--
	The Peek table: poker's felt, seats, chips and Telly, with everyone's four
	face down in front of them, the deck and the pile side by side in the
	middle over the pot, the card in play up in Telly's beam, and your four
	along the bottom over your bar. It turns the game's events into what everyone sees;
	the cards' moves live in cardMoves.svelte.ts, the chips' in poker's
	chipMoves.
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
	import { play } from '#lib/client/sound.svelte.ts';
	import {
		DEAL_CLOCK_MS,
		DEALER_NAME,
		POWER_HINT,
		SKIP_WAIT_MS,
		type Card,
		type GameEvent,
		type PeekEvent,
		type PeekIntent,
		type PeekSeatView,
		type PeekView,
		type Power
	} from '#lib/rules/client.ts';
	import { readyLine } from '../format';
	import BackToEnd from '../table/BackToEnd.svelte';
	import Bait from '../table/Bait.svelte';
	import BeamLayer from '../table/BeamLayer.svelte';
	import Carry from '../table/Carry.svelte';
	import ChipPile from '../table/ChipPile.svelte';
	import { ChipMoves } from '../table/chipMoves.svelte';
	import { Dealer, TV_PIVOT } from '../table/dealer.svelte';
	import EmoteBubble from '../table/EmoteBubble.svelte';
	import { EMOJI } from '../table/emotes';
	import { countdown } from '../table/faces';
	import Felt from '../table/Felt.svelte';
	import Flights from '../table/Flights.svelte';
	import { Flights as FlightList } from '../table/flights.svelte';
	import { HAND, STAGE_W, type Pt } from '../table/geometry';
	import Labels, { Sayings } from '../table/Labels.svelte';
	import Lights from '../table/Lights.svelte';
	import OfferClock from '../table/OfferClock.svelte';
	import PCard from '../table/PCard.svelte';
	import PotLabel from '../table/PotLabel.svelte';
	import { Reveal } from '../table/reveal.svelte';
	import SeatTile from '../table/SeatTile.svelte';
	import ShuffleDeck from '../table/ShuffleDeck.svelte';
	import { SHUFFLE_MOVES } from '../table/shuffler.svelte';
	import Spotlight from '../table/Spotlight.svelte';
	import { Stage } from '../table/stage.svelte';
	import TableFrame from '../table/TableFrame.svelte';
	import Telly from '../table/Telly.svelte';
	import { PeekMoves, type LeftOver } from './cardMoves.svelte';
	import FeltCards, { type Four } from './FeltCards.svelte';
	import { deckSpot, gridEdge, gridOf, HELD_AT, HELD_W, pileSpot } from './geometry';
	import { peekLineup } from './lineup';
	import MyFour from './MyFour.svelte';
	import PeekDock, { type DockMove } from './PeekDock.svelte';
	import PeekEnd from './PeekEnd.svelte';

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
		view: PeekView;
		commits: Commit[];
		seat: PeekSeatView | null;
		meId: string;
		avatars: Map<string, string | null>;
		onseat?: (userId: string) => void;
		/** where moves go: the server, unless a dev page plays the game itself */
		onsend?: (intent: PeekIntent) => Promise<void>;
		width?: number;
	} = $props();

	const me = $derived(view.players.find((p) => p.userId === meId && p.seat !== null) ?? null);
	const others = $derived(view.players.filter((p) => p.seat !== null && p.userId !== me?.userId));
	const playing = $derived(view.phase === 'playing');
	const legal = $derived(seat?.legal ?? null);
	const clock = ticking(1000);

	const stage = new Stage(
		() => view.players,
		() => me
	);
	$effect(() => {
		width = STAGE_W * stage.scale;
	});
	const dealer = new Dealer(() => quality.low);
	onMount(() => dealer.start());
	const flights = new FlightList();
	const chips = new ChipMoves({ view: () => view, me: () => me, stage, dealer, flights });
	const cards = new PeekMoves(
		{ stage, dealer, flights, me: () => me?.userId ?? null },
		untrack(() => view.handNo)
	);

	let busy = $state(false);
	async function send(intent: PeekIntent) {
		busy = true;
		try {
			if (onsend) await onsend(intent);
			else await call(api.games.act, { roomId, turnNo: view.turnNo, intent: intent as never });
		} finally {
			busy = false;
		}
	}

	// a jack or queen: one of yours, then one of theirs (either way round)
	let mine = $state<number | null>(null);
	let theirs = $state<{ owner: string; slot: number } | null>(null);
	$effect(() => {
		void view.turnNo;
		void view.stage;
		untrack(() => ((mine = null), (theirs = null)));
	});
	const power = $derived(legal?.power ?? null);
	const turnLive = $derived(!!legal && !cards.heldLanding && !cards.dealingNow);
	function pickMine(slot: number) {
		if (!legal) return;
		if (legal.place) return void send({ kind: 'place', slot });
		if (legal.stage === 'trade' && legal.looked)
			return void send({
				kind: 'trade',
				slot,
				target: legal.looked.owner,
				theirs: legal.looked.slot
			});
		if (power === 'lookMine') return void send({ kind: 'look', target: me!.userId, slot });
		if (power === 'swap') {
			if (theirs) void send({ kind: 'trade', slot, target: theirs.owner, theirs: theirs.slot });
			else mine = slot;
		}
	}
	function pickTheirs(owner: string, slot: number) {
		if (power === 'swap') {
			if (mine !== null) void send({ kind: 'trade', slot: mine, target: owner, theirs: slot });
			else theirs = { owner, slot };
		} else if (power === 'lookTheirs' || power === 'lookSwap')
			void send({ kind: 'look', target: owner, slot });
	}
	const mineTakes = $derived(
		turnLive &&
			(legal!.place ||
				legal!.stage === 'trade' ||
				power === 'lookMine' ||
				(power === 'swap' && mine === null))
	);
	const theirsTake = (userId: string) =>
		turnLive &&
		legal!.stage === 'power' &&
		legal!.targets.includes(userId) &&
		(power === 'lookTheirs' || power === 'lookSwap' || (power === 'swap' && theirs === null));
	const hint = $derived.by(() => {
		if (!turnLive) return null;
		const l = legal!;
		if (l.stage === 'draw') return 'TAP THE DECK OR THE PILE';
		if (l.place) return 'TAP ONE OF YOURS TO SWAP IT IN';
		if (l.stage === 'trade') return 'SWAP ONE OF YOURS FOR IT?';
		if (power === 'swap' && mine !== null) return 'NOW ONE OF THEIRS';
		if (power === 'swap' && theirs) return 'NOW ONE OF YOURS';
		return power ? POWER_HINT[power] : null;
	});

	// between rounds: who won; once half the table is ready, Telly counts down to the deal
	const result = $derived(view.phase === 'between' ? view.lastRound : null);
	const reveal = $derived(new Map((result?.hands ?? []).map((h) => [h.userId, h.cards])));
	const winners = $derived(new Set(result?.winners.map((w) => w.userId) ?? []));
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
		play('tap', { volume: 0.5 });
		void send({ kind: 'skip' });
	}

	/** Telly's loan offer before the next round: the lights drop and he dangles chips at the broke. */
	const offer = $derived(view.phase === 'between' ? view.offer : null);
	const offeredMe = $derived(!!me && !!offer?.userIds.includes(me.userId));
	const tempted = $derived(offer ? (offeredMe ? me!.userId : offer.userIds[0]!) : null);
	$effect(() => {
		const at = tempted ? stage.avatarAt(tempted) : null;
		const close = offeredMe;
		untrack(() => dealer.tempt(at, close));
	});
	$effect(() => () => dealer.tempt(null));

	const endAt = new Reveal(
		() => ({
			ended: result?.roundNo ?? null,
			playing: playing ? view.handNo : null,
			offer: !!offer
		}),
		() => Math.max(chips.busyUntil, cards.busyUntil)
	);
	$effect(() => {
		if (endAt.presenting >= 0) untrack(() => (chips.settle(), dealer.present()));
	});
	const offerMade = $derived(!!offer || (!!result && endAt.offered === result.roundNo));
	const spotlit = $derived(
		result && endAt.spot === result.roundNo && endAt.presenting !== result.roundNo
			? [...winners].filter((id) => stage.has(id))
			: []
	);
	const lineup = $derived(peekLineup(view, me?.userId ?? null, avatars));
	let hiddenRound = $state(-1);
	const endShown = $derived(
		!!result &&
			lineup.length > 0 &&
			endAt.shown === result.roundNo &&
			hiddenRound !== result.roundNo &&
			!offerMade
	);
	const endAction = $derived(me?.status === 'active' ? (iSkipped ? 'ready' : 'next') : 'hide');
	function endGo() {
		if (!result) return;
		if (endAction === 'hide') hiddenRound = result.roundNo;
		else if (!iSkipped) nextRound();
	}
	async function leave() {
		await call(api.rooms.leaveRoom, { roomId });
		goto('/');
	}

	// Telly: the seconds to the next round once the clock runs
	$effect(() => {
		const end = result && !endShown ? result.dealAt : undefined;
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
	// the card in play: his beam lifts it up (cardMoves.drew), then it stays there by itself
	const holding = $derived(playing && view.holding);
	const heldCard = $derived(
		view.taken ?? (view.toAct === me?.userId ? (legal?.held ?? null) : null)
	);
	/** the card in play as it last showed, for its flight once it's put in */
	let lastHeld: Card | null = null;
	$effect(() => {
		if (holding) lastHeld = heldCard;
	});

	// what happened, over the seats
	const sayings = new Sayings();
	const say = (at: Pt, text: string) => sayings.say(at, text);
	const POWER_SAID: Record<Power, string> = {
		lookMine: 'LOOKS AT ONE',
		lookTheirs: 'TAKES A PEEK',
		swap: 'SWAPS',
		lookSwap: 'PEEKS, MAY SWAP'
	};
	async function confetti(power: number) {
		if (quality.low) return;
		const { default: c } = await import('canvas-confetti');
		c({ particleCount: power, spread: 70, origin: { y: 0.6 }, disableForReducedMotion: true });
		sampleFrames();
	}

	function handle(e: PeekEvent) {
		switch (e.t) {
			case 'round':
				dealer.hush();
				cards.deal(e.roundNo, e.dealt, e.top, leftOver);
				leftOver = { fours: [], top: null };
				break;
			case 'chips':
				chips.moved(e);
				break;
			case 'drew':
				cards.drew(e.from, e.from === 'pile' ? view.taken : null);
				break;
			case 'placed':
				cards.placed(e.userId, e.slot, e.out, lastHeld);
				break;
			case 'tossed':
				cards.tossed(e.card);
				if (e.power) say(stage.labelAt(e.userId), POWER_SAID[e.power]);
				break;
			case 'looked':
				cards.looked(e.at);
				break;
			case 'traded':
				cards.traded(e.a, e.b);
				say(stage.labelAt(e.b.owner), 'SWAPPED!');
				break;
			case 'knock':
				dealer.show('wow', 1.6);
				say(stage.labelAt(e.userId), 'KNOCK KNOCK');
				play('allIn', { volume: 0.6 });
				break;
			case 'fold':
				say(stage.labelAt(e.userId), 'OUT OF THE ROUND');
				break;
			case 'reshuffle':
				say(deckSpot().at, 'RESHUFFLE');
				play('shuffle', { volume: 0.5 });
				break;
			case 'reveal':
				cards.reveal(e.hands);
				break;
			case 'win':
				setTimeout(
					() => {
						dealer.show('happy', 1.8);
						if (e.userId === me?.userId) {
							play('win', { volume: 0.8, delayMs: 300 });
							confetti(90);
						}
					},
					Math.max(0, chips.busyUntil - Date.now())
				);
				break;
			case 'pocket':
				say(pileSpot().at, `${DEALER_NAME} pockets ${e.amount}`);
				break;
			case 'loan':
				dealer.show('smug', 1.8);
				say(stage.labelAt(e.userId), `+${e.amount} loan`);
				break;
			case 'bust':
				say(stage.labelAt(e.userId), 'BUST!');
				break;
			case 'repay':
				setTimeout(
					() => {
						say(stage.labelAt(e.userId), `${DEALER_NAME} takes ${e.amount}`);
						chips.repaid(e.userId, e.amount);
					},
					Math.max(0, chips.busyUntil - Date.now()) + 1900
				);
				break;
			case 'interest':
				say(stage.labelAt(e.userId), `+${e.amount} owed`);
				break;
		}
	}
	const feed = new CommitFeed((events: GameEvent[]) => {
		let delay = 0;
		for (const e of events) chips.expect(e);
		for (const e of events as unknown as PeekEvent[]) {
			if (e.t === 'reveal') cards.expectReveal(e.hands, delay);
			if (delay === 0) untrack(() => handle(e));
			else setTimeout(() => handle(e), delay);
			if (e.t === 'chips' || e.t === 'win') delay += 140;
			else if (e.t === 'placed' || e.t === 'traded') delay += 300;
			else if (e.t === 'reveal') delay += cards.revealMs(e.hands) + 400;
		}
	});
	$effect(() => feed.ingest(gameId, commits));
	// what you're shown turns up once its round's deal is under way
	$effect(() => {
		const g = seat?.glimpses ?? [];
		if (cards.dealt === view.handNo || !playing) untrack(() => cards.show(g));
	});

	// reactions, and a chime on your turn
	const recent = useQuery(api.social.recentEmotes, () => ({ roomId }));
	const bubbles = $derived((recent.data ?? []).filter((e) => clock.now - e.at < 4_000));
	const myBubble = $derived(bubbles.findLast((b) => b.userId === me?.userId) ?? null);
	const emote = (emote: string) => call(api.social.emote, { roomId, emote });
	let chimed = -1;
	$effect(() => {
		if (view.toAct === me?.userId && view.stage === 'draw' && view.turnNo !== chimed) {
			chimed = view.turnNo;
			play('turn', { volume: 0.8 });
		}
	});

	const inRound = (p: { inRound: boolean; folded: boolean }) => p.inRound && !p.folded;
	const showCards = $derived(playing || reveal.size > 0);
	const totals = $derived(new Map((result?.hands ?? []).map((h) => [h.userId, h.total])));
	const totalOf = (userId: string) => {
		const value = totals.get(userId);
		return value === undefined || !cards.allUp(userId) ? null : { value, low: winners.has(userId) };
	};
	const fours: Four[] = $derived(
		others
			.filter((p) => showCards && inRound(p))
			.map((p) => {
				const total = totalOf(p.userId);
				return {
					userId: p.userId,
					name: p.name,
					cards: gridOf(stage.slotOf(p.userId), stage.slots.size).slice(0, cards.landed(p.userId)),
					faces: cards.facesOf(p.userId, reveal.get(p.userId) ?? null),
					lit: cards.lit[p.userId]?.[0] ?? (theirs?.owner === p.userId ? theirs.slot : null),
					pickable: theirsTake(p.userId),
					total: total && { ...total, at: gridEdge(stage.slotOf(p.userId)).out }
				};
			})
	);
	/** what's on the table between rounds, for the next deal to gather up */
	let leftOver: LeftOver = { fours: [], top: null };
	$effect(() => {
		if (!result) return;
		const ids = [...(me && inRound(me) ? [me.userId] : []), ...fours.map((f) => f.userId)];
		leftOver = {
			fours: showCards
				? ids.map((owner) => ({ owner, cards: reveal.get(owner) ?? [null, null, null, null] }))
				: [],
			top: view.top
		};
	});
	const pile = $derived(
		[...view.under, ...(view.top === null ? [] : [view.top])].slice(
			0,
			Math.max(0, view.under.length + (view.top === null ? 0 : 1) - cards.pileHold)
		)
	);
	const deckAt = deckSpot().at;
	/** the deck's and the pile's tap rings, round a card */
	const tapW = Math.round(deckSpot().w + 10);
	const pileAt = pileSpot().at;
	const knocked = $derived(view.knocker && playing ? view.knocker : null);
</script>

<TableFrame
	{stage}
	data-hand={view.handNo}
	data-turn={view.turnNo}
	data-stage={view.stage}
	data-phase={view.phase}
	data-dealing={cards.dealingNow ? 1 : undefined}
>
	{#snippet before()}
		<Lights down={!!offer} half={!!offer && !offeredMe} />
	{/snippet}
	<Felt>
		{#snippet lying()}
			{#if chips.middle > 0 && !lineup.length}<PotLabel value={chips.middle} />{/if}
			{#each chips.potPiles as p, i (i)}
				<ChipPile u={p.u} v={p.v} chips={p.chips} seed={i + 1} />
			{/each}
		{/snippet}
	</Felt>

	<div class="overlay">
		<FeltCards
			deckCount={view.deckCount}
			deckAway={cards.deckAway}
			{pile}
			{fours}
			deckLit={turnLive && !!legal?.draw}
			onpick={pickTheirs}
		/>
		{#if turnLive && legal?.stage === 'draw'}
			{#if legal.draw && view.deckCount > 0}
				<button
					class="tap"
					aria-label="Draw from the deck"
					style:left="{deckAt[0]}px"
					style:top="{deckAt[1]}px"
					style:--w="{tapW}px"
					onclick={() => send({ kind: 'draw' })}
				></button>
			{/if}
			{#if legal.take && view.top !== null}
				<button
					class="tap"
					aria-label="Take the top of the pile"
					style:left="{pileAt[0]}px"
					style:top="{pileAt[1]}px"
					style:--w="{tapW}px"
					onclick={() => send({ kind: 'take' })}
				></button>
			{/if}
		{/if}
		{#if cards.shuffle.on && !quality.low}
			<ShuffleDeck
				at={deckAt}
				size={tapW - 8}
				lie={0.72}
				hover={[deckAt[0], deckAt[1] - 34]}
				zoom={1.3}
				seconds={SHUFFLE_MOVES}
				count={6}
				onready={(d) => cards.shuffle.ready(d)}
				onlook={(x) => dealer.look(deckAt[0] + (x - deckAt[0]) * 3)}
				ondone={() => cards.shuffle.ready(null)}
			/>
		{/if}
		<BeamLayer {dealer} height={stage.height} scale={stage.scale} />
		{#if tempted}
			{@const [tx, ty] = stage.avatarAt(tempted)}
			<Bait {dealer} target={[tx + (tx < STAGE_W / 2 ? 66 : -66), ty + 6]} close={offeredMe} />
		{/if}
		<Telly {dealer} />
		{#each chips.carries as c (c.id)}
			<Carry {dealer} {...c} ondone={() => chips.carried(c.id)} />
		{/each}
		{#if holding && !cards.heldLanding}
			<div class="held" style:left="{HELD_AT[0]}px" style:top="{HELD_AT[1]}px">
				<PCard card={heldCard} w={HELD_W} win />
			</div>
		{/if}
		{#each others as p, i (p.userId)}
			{@const [ax, ay] = stage.avatarAt(p.userId)}
			<SeatTile
				x={ax}
				y={ay}
				name={p.name}
				userId={p.userId}
				photo={avatars.get(p.userId) ?? null}
				stack={chips.stackOf(p.userId, p.stackValue)}
				acting={view.toAct === p.userId}
				idle={view.toAct === p.userId && clock.now - view.turnStartedAt > SKIP_WAIT_MS}
				folded={p.inRound && p.folded && playing}
				away={p.status === 'sitting_out'}
				delay={0.35 + i * 0.07}
				winner={winners.has(p.userId)}
				ready={!!result && skippers.has(p.userId)}
				side={stage.sideOf(p.userId)}
				tag={knocked === p.userId ? 'KNOCKED' : null}
				onclick={() => onseat?.(p.userId)}
			/>
		{/each}
		{#if me && showCards && inRound(me)}
			<MyFour
				known={seat?.known ?? []}
				faces={cards.facesOf(me.userId, reveal.get(me.userId) ?? null)}
				landed={cards.landed(me.userId)}
				pickable={mineTakes}
				picked={mine}
				lit={cards.lit[me.userId]?.[0] ?? null}
				hint={hint ?? (knocked === me.userId ? 'YOU KNOCKED · LAST TURNS' : null)}
				total={totalOf(me.userId)}
				onpick={pickMine}
			/>
		{/if}
		{#each bubbles.filter((b) => b.userId !== me?.userId) as b (b.id)}
			{@const [x, y] = stage.avatarAt(b.userId)}
			<div class="said" style:left="{x + 30}px" style:top="{y - 50}px">
				<EmoteBubble char={EMOJI[b.emote] ?? ''} />
			</div>
		{/each}
		{#if offer}
			{#each offer.userIds.filter((id) => id !== me?.userId) as id (id)}
				{#key offer.until}
					<OfferClock at={stage.avatarAt(id)} until={offer.until} />
				{/key}
			{/each}
		{/if}
		<Labels {sayings} />
	</div>
	{#snippet over()}
		{#if result && lineup.length && hiddenRound === result.roundNo && !offerMade}
			<BackToEnd onclick={() => (hiddenRound = -1)} />
		{/if}
	{/snippet}
	{#snippet dock()}
		{#if me}
			<PeekDock
				{me}
				stack={chips.stackOf(me.userId, me.stackValue)}
				photo={avatars.get(me.userId) ?? null}
				legal={turnLive ? legal : null}
				turnNo={view.turnNo}
				between={result && me.status === 'active' && !endShown && !offeredMe
					? iSkipped
						? 'ready'
						: 'next'
					: null}
				status={result && !offer ? readyStatus : null}
				loan={offeredMe && seat?.loan.offered && offer
					? { max: seat.loan.available, until: offer.until }
					: null}
				{busy}
				emote={myBubble ? { id: String(myBubble.id), char: EMOJI[myBubble.emote] ?? '' } : null}
				onaction={(kind: DockMove) =>
					kind === 'skip' ? nextRound() : void send({ kind } as PeekIntent)}
				onborrow={(amount) => void send({ kind: 'borrow', amount })}
				onemote={emote}
				bind:face={stage.myFace}
			/>
		{/if}
	{/snippet}
</TableFrame>

<Spotlight
	at={spotlit.map((id) =>
		id === me?.userId ? (stage.myStack() ?? [0, 0]) : stage.toScreen(stage.avatarAt(id))
	)}
	r={Math.max(56, 70 * stage.scale)}
/>

{#if endShown && result}
	<PeekEnd
		no={result.roundNo}
		knocker={result.knocker
			? result.knocker === me?.userId
				? 'You'
				: (view.players.find((p) => p.userId === result.knocker)?.name ?? null)
			: null}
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
	.overlay {
		position: absolute;
		inset: 0;
		pointer-events: none;
	}
	/* the deck or the pile, when you can draw from it: a ring that beckons */
	.tap {
		position: absolute;
		width: var(--w);
		height: calc(var(--w) * 1.05);
		translate: -50% -50%;
		border-radius: 12px;
		pointer-events: auto;
		box-shadow:
			0 0 0 2.5px #ffcf4a,
			0 0 18px rgba(255, 207, 74, 0.65);
		animation: beckon 1.4s ease-in-out infinite;
	}
	.held {
		position: absolute;
		z-index: 1000;
		translate: -50% -50%;
		rotate: -4deg;
	}
	.said {
		position: absolute;
	}
	@keyframes beckon {
		50% {
			opacity: 0.4;
		}
	}
</style>
