<!--
	The Peek table: poker's felt, seats and Telly. Everyone else holds their
	four in hand, off the table; the deck and the pile sit side by side in the
	middle, the card in play up in Telly's beam, and your four along the
	bottom over your bar. When your power reaches someone, the seats you can
	pick glow and the one you tap brings their four up above yours, numbered
	like yours; when someone else's power reaches someone, that four rises
	into Telly's beam for everyone. It turns the game's events into what
	everyone sees; the cards' moves live in cardMoves.svelte.ts.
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
	import { fadeIn, fadeOut } from '../motion';
	import { readyLine } from '../format';
	import BackToEnd from '../table/BackToEnd.svelte';
	import BeamLayer from '../table/BeamLayer.svelte';
	import { Dealer, TV_PIVOT } from '../table/dealer.svelte';
	import EmoteBubble from '../table/EmoteBubble.svelte';
	import { EMOJI } from '../table/emotes';
	import { countdown } from '../table/faces';
	import Felt from '../table/Felt.svelte';
	import Flights from '../table/Flights.svelte';
	import { Flights as FlightList } from '../table/flights.svelte';
	import { HAND, STAGE_W, type Pt } from '../table/geometry';
	import Labels, { Sayings } from '../table/Labels.svelte';
	import PCard from '../table/PCard.svelte';
	import { Reveal } from '../table/reveal.svelte';
	import SeatTile from '../table/SeatTile.svelte';
	import ShuffleDeck from '../table/ShuffleDeck.svelte';
	import { SHUFFLE_MOVES } from '../table/shuffler.svelte';
	import Spotlight from '../table/Spotlight.svelte';
	import { Stage } from '../table/stage.svelte';
	import TableFrame from '../table/TableFrame.svelte';
	import Telly from '../table/Telly.svelte';
	import { PeekMoves, type LeftOver } from './cardMoves.svelte';
	import FeltCards from './FeltCards.svelte';
	import FourRow from './FourRow.svelte';
	import {
		beamRow,
		deckSpot,
		HELD_AT,
		HELD_W,
		mineAt,
		MINE_W,
		pileSpot,
		upRow,
		UP_W
	} from './geometry';
	import { peekLineup } from './lineup';
	import MyFour from './MyFour.svelte';
	import PeekDock, { type DockMove } from './PeekDock.svelte';
	import PeekEnd from './PeekEnd.svelte';
	import Wins from './Wins.svelte';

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
	const nameOf = (userId: string) =>
		userId === me?.userId ? 'You' : (view.players.find((p) => p.userId === userId)?.name ?? '');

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

	// your power: the seat you've brought up (yours to change till you look), and what you've picked
	let target = $state<string | null>(null);
	let mine = $state<number | null>(null);
	let theirs = $state<number | null>(null);
	/** whose four stay up a moment after your look or swap, while it shows */
	let kept = $state<string | null>(null);
	let keptTimer: ReturnType<typeof setTimeout> | undefined;
	function keep(owner: string) {
		kept = owner;
		clearTimeout(keptTimer);
		keptTimer = setTimeout(() => (kept = null), 1600);
	}
	$effect(() => () => clearTimeout(keptTimer));
	$effect(() => {
		void view.turnNo;
		void view.stage;
		untrack(() => ((target = null), (mine = null), (theirs = null)));
	});
	const power = $derived(legal?.power ?? null);
	const cards: PeekMoves = new PeekMoves(
		{ stage, dealer, flights, me: () => me?.userId ?? null, up: () => up },
		untrack(() => view.handNo)
	);
	const turnLive = $derived(!!legal && !cards.heldLanding && !cards.dealingNow);
	/** your power reaches other seats: tap one to bring their four up */
	const reaching = $derived(
		turnLive &&
			legal!.stage === 'power' &&
			(power === 'lookTheirs' || power === 'lookSwap' || power === 'swap')
	);
	const looked = $derived(turnLive && legal!.stage === 'trade' ? legal!.looked : null);
	/** someone else's card you're being shown */
	const shownOwner = $derived(
		Object.keys(cards.faceUp)
			.map((k) => k.slice(0, k.lastIndexOf(':')))
			.find((owner) => owner !== me?.userId) ?? null
	);
	/** whose four are up above yours */
	const up: string | null = $derived(
		looked?.owner ?? (reaching ? target : null) ?? kept ?? shownOwner
	);
	function pickSeat(userId: string) {
		if (!reaching || !legal!.targets.includes(userId)) return void onseat?.(userId);
		play('tap', { volume: 0.4 });
		theirs = null;
		target = target === userId ? null : userId;
	}
	function pickTheirs(slot: number) {
		if (!up || !reaching) return;
		if (power === 'swap') return void (theirs = theirs === slot ? null : slot);
		keep(up);
		void send({ kind: 'look', target: up, slot });
	}
	function pickMine(slot: number) {
		if (!legal) return;
		if (legal.place) return void send({ kind: 'place', slot });
		if (power === 'lookMine') return void send({ kind: 'look', target: me!.userId, slot });
		if (looked || power === 'swap') mine = mine === slot ? null : slot;
	}
	const swapReady = $derived(
		turnLive && mine !== null && (!!looked || (power === 'swap' && !!target && theirs !== null))
	);
	function swap() {
		if (!swapReady) return;
		const [owner, slot] = looked ? [looked.owner, looked.slot] : [target!, theirs!];
		keep(owner);
		void send({ kind: 'trade', slot: mine!, target: owner, theirs: slot });
	}
	const mineTakes = $derived(
		turnLive && (legal!.place || !!looked || power === 'lookMine' || power === 'swap')
	);
	const hint = $derived.by(() => {
		if (!turnLive) return null;
		const l = legal!;
		if (l.stage === 'draw') return 'TAP THE DECK OR THE PILE';
		if (l.place) return 'TAP ONE OF YOURS TO SWAP IT IN';
		if (reaching && !target)
			return power === 'swap' ? 'TAP SOMEONE TO SWAP WITH' : 'TAP SOMEONE TO LOOK';
		return power === 'lookMine' ? POWER_HINT.lookMine : null;
	});
	const upLabel = $derived.by(() => {
		if (!up) return '';
		const name = nameOf(up).toUpperCase();
		if (looked) return `SWAP ONE OF YOURS FOR ${name}'S ${looked.slot + 1}?`;
		if (!reaching) return name;
		if (power !== 'swap') return `${name} · TAP ONE TO LOOK`;
		if (theirs !== null && mine !== null) return `${name}'S ${theirs + 1} FOR YOUR ${mine + 1}`;
		return `${name} · ONE OF THEIRS, ONE OF YOURS`;
	});

	// between rounds: who won; once half the table is ready, Telly counts down to the deal
	const result = $derived(view.phase === 'between' ? view.lastRound : null);
	const reveal = $derived(new Map((result?.hands ?? []).map((h) => [h.userId, h.cards])));
	const winners = $derived(new Set(result?.winners ?? []));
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

	const endAt = new Reveal(
		() => ({ ended: result?.roundNo ?? null, playing: playing ? view.handNo : null }),
		() => cards.busyUntil
	);
	$effect(() => {
		if (endAt.presenting >= 0) untrack(() => (cards.beam && cards.unspotlight(), dealer.present()));
	});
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
			hiddenRound !== result.roundNo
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

	/** someone else's look or swap: whose card, for everyone */
	const whose = (actor: string, owner: string, slot: number) =>
		owner === actor
			? `THEIR ${slot + 1}`
			: owner === me?.userId
				? `YOUR ${slot + 1}`
				: `${nameOf(owner).toUpperCase()}'S ${slot + 1}`;

	function handle(e: PeekEvent) {
		switch (e.t) {
			case 'round':
				dealer.hush();
				cards.deal(e.roundNo, e.dealt, e.top, leftOver);
				leftOver = { fours: [], top: null };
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
			case 'looked': {
				const { owner, slot } = e.at;
				if (e.userId !== me?.userId && owner !== me?.userId)
					cards.spotlight(
						owner,
						[slot],
						`${nameOf(e.userId).toUpperCase()} LOOKS AT ${whose(e.userId, owner, slot)}`
					);
				else if (e.userId !== me?.userId)
					say(stage.labelAt(e.userId), `LOOKS AT ${whose(e.userId, owner, slot)}`);
				cards.looked(e.at);
				break;
			}
			case 'traded': {
				const { owner, slot } = e.b;
				if (e.userId !== me?.userId && owner !== me?.userId)
					cards.spotlight(
						owner,
						[slot],
						`${nameOf(e.userId).toUpperCase()} SWAPS WITH ${whose(e.userId, owner, slot)}`
					);
				else if (e.userId !== me?.userId)
					say(stage.labelAt(e.userId), `SWAPS WITH ${whose(e.userId, owner, slot)}`);
				cards.traded(e.a, e.b);
				break;
			}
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
				cards.reveal(e.hands, nameOf, winners);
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
					Math.max(0, cards.busyUntil - Date.now())
				);
				break;
		}
	}
	const feed = new CommitFeed((events: GameEvent[]) => {
		let delay = 0;
		for (const e of events as unknown as PeekEvent[]) {
			if (e.t === 'reveal') cards.expectReveal(e.hands, delay);
			if (delay === 0) untrack(() => handle(e));
			else setTimeout(() => handle(e), delay);
			if (e.t === 'placed' || e.t === 'traded') delay += 300;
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
	/** what's on the table between rounds, for the next deal to gather up: your four and the pile */
	let leftOver: LeftOver = { fours: [], top: null };
	$effect(() => {
		if (!result) return;
		leftOver = {
			fours:
				showCards && me && inRound(me)
					? [{ owner: me.userId, cards: reveal.get(me.userId) ?? [null, null, null, null] }]
					: [],
			top: view.top
		};
	});
	const upFrom = $derived(up ? stage.avatarAt(up) : null);
	/** where your picked card's top is, for a swap's arrow */
	const mineTop = $derived.by((): Pt | null => {
		if (mine === null) return null;
		const [x, y] = mineAt(mine);
		return [x, y - MINE_W * 0.7 - 22];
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
	data-up={up ?? undefined}
>
	<Felt />

	<div class="overlay">
		<FeltCards
			deckCount={view.deckCount}
			deckAway={cards.deckAway}
			{pile}
			deckLit={turnLive && !!legal?.draw}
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
		<Telly {dealer} />
		{#if holding && !cards.heldLanding}
			<div class="held" style:left="{HELD_AT[0]}px" style:top="{HELD_AT[1]}px">
				<PCard card={heldCard} w={HELD_W} win />
			</div>
		{/if}
		{#if cards.beam}
			{@const b = cards.beam}
			{#key b.owner}
				<FourRow
					row={beamRow()}
					from={stage.avatarAt(b.owner)}
					name={nameOf(b.owner)}
					label={b.label}
					labelY={pileAt[1] + 48}
					faces={cards.facesOf(b.owner, reveal.get(b.owner) ?? null)}
					lit={b.lit}
					total={totalOf(b.owner)}
				/>
			{/key}
		{/if}
		{#if up}
			<div
				class="dim"
				style:left="{-stage.offX / stage.scale}px"
				style:top="{-stage.offY / stage.scale}px"
				style:width="{stage.boxW / stage.scale}px"
				style:height="{stage.boxH / stage.scale}px"
				in:fadeIn
				out:fadeOut
			></div>
		{/if}
		{#each others as p, i (p.userId)}
			{@const [ax, ay] = stage.avatarAt(p.userId)}
			{@const reach = reaching && legal!.targets.includes(p.userId)}
			<SeatTile
				x={ax}
				y={ay}
				name={p.name}
				userId={p.userId}
				photo={avatars.get(p.userId) ?? null}
				stack={null}
				acting={view.toAct === p.userId && !reaching}
				idle={view.toAct === p.userId && clock.now - view.turnStartedAt > SKIP_WAIT_MS}
				folded={p.inRound && p.folded && playing}
				away={p.status === 'sitting_out'}
				delay={0.35 + i * 0.07}
				winner={winners.has(p.userId)}
				ready={!!result && skippers.has(p.userId)}
				side={stage.sideOf(p.userId)}
				tag={knocked === p.userId ? 'KNOCKED' : null}
				pickable={reach && (!target || target === p.userId)}
				soft={reach && !!target && target !== p.userId}
				onclick={() => pickSeat(p.userId)}
			>
				{#snippet badge()}
					{#if p.wins > 0}<Wins n={p.wins} />{/if}
				{/snippet}
			</SeatTile>
		{/each}
		{#if up && upFrom}
			{#key up}
				<FourRow
					row={upRow()}
					from={upFrom}
					name={nameOf(up)}
					label={upLabel}
					labelY={upRow().at[0]![1] - UP_W * 0.7 - 22}
					faces={cards.facesOf(up, null)}
					lit={looked ? [looked.slot] : (cards.lit[up] ?? [])}
					picked={looked ? looked.slot : theirs}
					pickable={reaching}
					arrowTo={mineTop}
					onpick={pickTheirs}
				/>
			{/key}
		{/if}
		{#if me && showCards && inRound(me)}
			<MyFour
				known={seat?.known ?? []}
				faces={cards.facesOf(me.userId, reveal.get(me.userId) ?? null)}
				landed={cards.landed(me.userId)}
				pickable={mineTakes}
				picked={mine}
				lit={cards.lit[me.userId]?.[0] ?? null}
				hint={up ? null : (hint ?? (knocked === me.userId ? 'YOU KNOCKED · LAST TURNS' : null))}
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
		<Labels {sayings} />
	</div>
	{#snippet over()}
		{#if result && lineup.length && hiddenRound === result.roundNo}
			<BackToEnd onclick={() => (hiddenRound = -1)} />
		{/if}
	{/snippet}
	{#snippet dock()}
		{#if me}
			<PeekDock
				{me}
				photo={avatars.get(me.userId) ?? null}
				legal={turnLive ? legal : null}
				swap={swapReady}
				between={result && me.status === 'active' && !endShown
					? iSkipped
						? 'ready'
						: 'next'
					: null}
				status={result ? readyStatus : null}
				{busy}
				emote={myBubble ? { id: String(myBubble.id), char: EMOJI[myBubble.emote] ?? '' } : null}
				onaction={(kind: DockMove) =>
					kind === 'skip'
						? nextRound()
						: kind === 'swap'
							? swap()
							: void send({ kind } as PeekIntent)}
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
		knocker={result.knocker ? nameOf(result.knocker) || null : null}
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
	/* your power has brought someone's four up: the whole table steps back, the seats stay tappable */
	.dim {
		position: absolute;
		background: rgba(10, 0, 16, 0.42);
	}
	@keyframes beckon {
		50% {
			opacity: 0.4;
		}
	}
</style>
