<!--
	The poker table: the felt and everyone round it, scaled to fit, your dock
	below it, and the showdown over it. It turns the game's events into
	what everyone sees; the moving parts live in table/:
	  stage.svelte.ts      where everything sits, and the fitted stage
	  chipMoves.svelte.ts  bets, the pot, winnings carried by the beam
	  dealing.svelte.ts    the shuffle, the deal, folds, the board
	  flights.svelte.ts    anything flying across the screen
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
		DEALER_NAME,
		effectTier,
		NEXT_HAND_DELAY_MS,
		SKIP_WAIT_MS,
		type Card,
		type GameEvent,
		type Intent,
		type PublicView,
		type SeatView
	} from '#lib/rules/client.ts';
	import Icon from './kit/Icon.svelte';
	import Num from './kit/Num.svelte';
	import { fadeIn } from './motion';
	import Bait from './table/Bait.svelte';
	import BeamLayer from './table/BeamLayer.svelte';
	import Board from './table/Board.svelte';
	import Carry from './table/Carry.svelte';
	import ChipPile from './table/ChipPile.svelte';
	import Lie from './table/Lie.svelte';
	import { BET_K, ChipMoves } from './table/chipMoves.svelte';
	import { looksLike, stackColumns } from './table/chips';
	import { Dealer, TAUNTS, TV_PIVOT, type Taunt } from './table/dealer.svelte';
	import DealerButton from './table/DealerButton.svelte';
	import { Dealing, SHUFFLE_MOVES } from './table/dealing.svelte';
	import Deck from './table/Deck.svelte';
	import Dock from './table/Dock.svelte';
	import EmoteBubble from './table/EmoteBubble.svelte';
	import { EMOJI } from './table/emotes';
	import { countdown } from './table/faces';
	import Felt from './table/Felt.svelte';
	import Flights from './table/Flights.svelte';
	import FoldSheet, { FoldAsk } from './table/FoldSheet.svelte';
	import { Flights as FlightList, LIE } from './table/flights.svelte';
	import { DECK, HAND, project, STAGE_W, type Pt } from './table/geometry';
	import HeldFan from './table/HeldFan.svelte';
	import Labels, { Sayings } from './table/Labels.svelte';
	import Lights from './table/Lights.svelte';
	import { lineupOf } from './table/lineup';
	import MyCards from './table/MyCards.svelte';
	import OfferClock from './table/OfferClock.svelte';
	import PCard from './table/PCard.svelte';
	import Pickup from './table/Pickup.svelte';
	import PotLabel from './table/PotLabel.svelte';
	import { Reveal } from './table/reveal.svelte';
	import SeatTile, { type Move } from './table/SeatTile.svelte';
	import Showdown, { type ShowdownAction } from './table/Showdown.svelte';
	import Spotlight from './table/Spotlight.svelte';
	import ShuffleDeck from './table/ShuffleDeck.svelte';
	import { DECK_PT, even, Stage } from './table/stage.svelte';
	import Tv from './table/Tv.svelte';

	let {
		roomId,
		gameId,
		view,
		commits,
		seat,
		meId,
		avatars,
		onseat,
		width = $bindable(0)
	}: {
		roomId: Id<'rooms'>;
		gameId: string;
		view: PublicView;
		commits: Commit[];
		seat: SeatView | null;
		meId: string;
		avatars: Map<string, string | null>;
		onseat?: (userId: string) => void;
		/** the table's width on screen, for the top bar to line up with */
		width?: number;
	} = $props();

	const me = $derived(view.players.find((p) => p.userId === meId && p.seat !== null) ?? null);
	const others = $derived(view.players.filter((p) => p.seat !== null && p.userId !== me?.userId));
	const handLive = $derived(view.phase !== 'between' && view.phase !== 'ended');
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
	const parts = { view: () => view, me: () => me, stage, dealer, flights };
	const chips = new ChipMoves(parts);
	const cards = new Dealing(parts, chips);

	// all in: the felt turns red, the lights go down, everyone leans toward the player
	let shover = $state<string | null>(null);
	let jolted = $state(false);
	let joltTimer: ReturnType<typeof setTimeout> | undefined;
	$effect(() => () => clearTimeout(joltTimer));
	const allInIds = $derived(
		handLive
			? view.players.filter((p) => p.seat !== null && p.allIn && !p.folded).map((p) => p.userId)
			: []
	);
	const star = $derived(shover && allInIds.includes(shover) ? shover : (allInIds.at(-1) ?? null));

	// the showdown, and the wait for the next hand
	const result = $derived(view.phase === 'between' ? view.lastHand : null);
	const winners = $derived(new Set(result?.winners.map((w) => w.userId) ?? []));
	const best = $derived(
		new Set<Card>(
			view.players.filter((p) => winners.has(p.userId)).flatMap((p) => p.shownBest ?? [])
		)
	);
	const showdown = $derived(!!result && !result.uncontested && best.size > 0);
	const cardState = (c: Card) => (showdown ? (best.has(c) ? 'win' : 'lose') : null);
	const lineup = $derived(lineupOf(view, me?.userId ?? null, avatars, seat?.hole ?? []));
	let hiddenHand = $state(-1);
	let skippedHand = $state(-1);
	const skippers = $derived(new Set(result?.skipped ?? []));
	const voters = $derived(view.players.filter((p) => p.seat !== null && p.status === 'active'));
	const canSkip = $derived(!!me && voters.some((p) => p.userId === me!.userId));
	const iSkipped = $derived(
		!!me && (skippers.has(me.userId) || (skippedHand === result?.handNo && !!result))
	);
	const showdownAction: ShowdownAction = $derived(canSkip ? (iSkipped ? 'ready' : 'next') : 'hide');
	function showdownGo() {
		if (!result) return;
		if (showdownAction === 'hide') hiddenHand = result.handNo;
		else if (!iSkipped) {
			skippedHand = result.handNo;
			play('tap', { volume: 0.5 });
			call(api.games.act, { roomId, intent: { kind: 'skip' } });
		}
	}
	/** Telly's loan offer before the next hand: the lights drop and he dangles chips at the broke. */
	const offer = $derived(view.phase === 'between' ? view.offer : null);
	const offeredMe = $derived(!!me && !!offer?.userIds.includes(me.userId));
	const tempted = $derived(offer ? (offeredMe ? me!.userId : offer.userIds[0]!) : null);
	async function leave() {
		await call(api.rooms.leaveRoom, { roomId });
		goto('/');
	}
	const reveal = new Reveal(
		() => view,
		() => chips.busyUntil
	);
	const offerMade = $derived(!!offer || (!!result && reveal.offered === result.handNo));
	/** the winners of a showdown, in the light from when the pot leaves till the results */
	const spotlit = $derived(
		result && showdown && reveal.spot === result.handNo && reveal.presenting !== result.handNo
			? [...winners].filter((id) => stage.has(id))
			: []
	);
	// Telly pulls the showdown up out of his screen
	$effect(() => {
		if (reveal.presenting >= 0) untrack(() => (chips.settle(), dealer.present()));
	});
	/** Back at the table after SEE TABLE: Telly counts down to the deal, ready seats get a tick. */
	const waiting = $derived(
		!!result && lineup.length > 0 && hiddenHand === result.handNo && !offerMade
	);
	$effect(() => {
		if (!waiting || !result) return;
		const total = NEXT_HAND_DELAY_MS - 400;
		const end = reveal.endedAt + total;
		const tick = () => {
			const left = end - Date.now();
			dealer.count = left > 0 ? countdown(Math.ceil(left / 1000), left / total) : null;
		};
		tick();
		const t = setInterval(tick, 200);
		return () => {
			clearInterval(t);
			dealer.count = null;
		};
	});

	// your cards: peeking darkens the page round them; a flick folds, once you say so
	const folding = new FoldAsk();
	let peeking = $state(false);
	let peekAt = $state<Pt>([0, 0]);
	let flungHand = -1;
	function flickFold() {
		flungHand = view.handNo;
		play('fold', { volume: 0.75 });
		let failed = false;
		return call(
			api.games.act,
			{ roomId, turnNo: view.turnNo, intent: { kind: 'fold' } },
			{ onError: () => ((failed = true), false) }
		).then(() => {
			if (failed) throw new Error('fold refused');
		});
	}

	/**
	 * The bet sheet covers the bottom of the table, which stays put. Your cards
	 * rise to float over the sheet's top edge (stage px), so you can still see
	 * and peek at them; never up past the board.
	 */
	let rise = $state(0);
	function onsheet(sheet: HTMLElement | null) {
		// measured once as it opens: they are mid-rise after that
		if (untrack(() => rise) && sheet) return;
		const dock = sheet?.closest('.dock')?.getBoundingClientRect();
		const held = [...(stage.el?.querySelectorAll<HTMLElement>('.mine .hold') ?? [])].map((c) =>
			c.getBoundingClientRect()
		);
		if (!sheet || !dock || offeredMe || !held.length) return void (rise = 0);
		const top = Math.min(...held.map((c) => c.top));
		const sheetTop = dock.bottom - sheet.offsetHeight;
		const want = top + Math.max(...held.map((c) => c.height)) * 0.5 - sheetTop;
		const board = [...stage.el!.querySelectorAll<HTMLElement>('.slot, .card.placed')]
			.map((c) => c.getBoundingClientRect().top)
			.filter((t) => t > 0);
		const cap = board.length ? top - Math.min(...board) : want;
		rise = Math.max(0, Math.min(want, cap)) / stage.scale;
	}

	// Telly follows the game
	const STALL_MS = 15_000;
	const stalled = $derived(!!view.toAct && handLive && clock.now - view.turnStartedAt > STALL_MS);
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
	$effect(() => {
		const x = star ? stage.avatarAt(star)[0] : null;
		untrack(() => dealer.watch(x));
	});
	$effect(() => {
		const at = tempted ? stage.avatarAt(tempted) : null;
		const close = offeredMe;
		untrack(() => dealer.tempt(at, close));
	});
	$effect(() => () => dealer.tempt(null));

	/**
	 * The folds he has a go at: always one where checking was free, otherwise
	 * about one in three, never the same player twice running, never for a
	 * timeout or someone leaving. Every screen picks the same.
	 */
	let lastTaunt: { userId: string; kind: Taunt } | null = null;
	function tauntFor(e: { userId: string; free?: boolean; forced?: boolean }): Taunt | null {
		if (e.forced) return null;
		let roll = 2166136261;
		for (const c of `${gameId}:${view.handNo}:${e.userId}`)
			roll = Math.imul(roll ^ c.charCodeAt(0), 16777619) >>> 0;
		if (!e.free && (roll % 3 !== 0 || lastTaunt?.userId === e.userId)) return null;
		const kinds = TAUNTS.filter((k) => k !== lastTaunt?.kind);
		const kind = kinds[Math.floor(roll / 3) % kinds.length]!;
		lastTaunt = { userId: e.userId, kind };
		return kind;
	}

	/** what each player did last this street, on their seat */
	let moves = $state<Record<string, Move>>({});
	const sayings = new Sayings();
	const say = (at: Pt, text: string) => sayings.say(at, text);
	async function confetti(power: number) {
		if (quality.low) return;
		const { default: c } = await import('canvas-confetti');
		c({ particleCount: power, spread: 70, origin: { y: 0.6 }, disableForReducedMotion: true });
		sampleFrames();
	}

	function won(e: Extract<GameEvent, { t: 'win' }>) {
		dealer.show('happy', 1.8);
		if (e.userId === me?.userId) play('win', { volume: 0.8, delayMs: 300 });
		const tier = effectTier(e);
		if (tier === 'takeover') confetti(180);
		else if (tier === 'moment') confetti(70);
	}
	function handle(e: GameEvent) {
		switch (e.t) {
			case 'hand':
				dealer.hush();
				moves = {};
				cards.deal(e);
				break;
			case 'chips':
				chips.moved(e);
				break;
			case 'board':
				moves = Object.fromEntries(Object.entries(moves).filter(([, m]) => m.kind === 'fold'));
				break;
			case 'act':
				moves[e.userId] = {
					kind: e.allIn ? 'allIn' : (e.kind as Move['kind']),
					amount: e.amount ?? 0
				};
				if (e.allIn) {
					shover = e.userId;
					dealer.shout();
					if (!quality.low) {
						jolted = true;
						clearTimeout(joltTimer);
						joltTimer = setTimeout(() => (jolted = false), 1600);
					}
					confetti(30);
					play('allIn', { volume: 0.8 });
					play('pot', { volume: 0.7, delayMs: 120 });
				} else if (e.kind === 'fold') {
					const mine = e.userId === me?.userId;
					const flicked = mine && flungHand === view.handNo;
					if (!flicked) play('fold', { volume: 0.75 });
					const kind = tauntFor(e);
					cards.toss(
						e.userId,
						flicked,
						kind ? () => dealer.taunt(kind, stage.avatarAt(e.userId), mine) : undefined
					);
				} else if (e.kind === 'check') play('check', { volume: 0.8 });
				break;
			case 'win':
				// after the last board card is out and the pot is on its way
				setTimeout(() => won(e), Math.max(0, chips.busyUntil - Date.now()));
				break;
			case 'pocket':
				say(DECK_PT, `${DEALER_NAME} pockets ${e.amount}`);
				break;
			case 'loan':
				dealer.show('smug', 1.8);
				say(stage.labelAt(e.userId), `+${e.amount} loan`);
				break;
			case 'bust':
				say(stage.labelAt(e.userId), 'BUST!');
				break;
			case 'repay':
				// once the pot has landed, Telly takes his cut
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
	const feed = new CommitFeed((events) => {
		let delay = 0;
		for (const e of events) {
			chips.expect(e);
			if (e.t === 'hand') cards.expect(e);
		}
		for (const e of events) {
			setTimeout(() => handle(e), delay);
			if (e.t === 'chips' || e.t === 'win') delay += 140;
		}
	});
	$effect(() => feed.ingest(gameId, commits));

	// reactions, and a chime on your turn
	const recent = useQuery(api.social.recentEmotes, () => ({ roomId }));
	const bubbles = $derived((recent.data ?? []).filter((e) => clock.now - e.at < 4_000));
	const myBubble = $derived(bubbles.findLast((b) => b.userId === me?.userId) ?? null);
	const emote = (emote: string) => call(api.social.emote, { roomId, emote });
	let heardEmote = 0;
	$effect(() => {
		const latest = Math.max(0, ...(recent.data ?? []).map((e) => e.at));
		if (heardEmote && latest > heardEmote) play('emote', { volume: 0.7 });
		heardEmote = Math.max(heardEmote || latest || 1, latest);
	});
	const myCardsIn = $derived(!!me && cards.holding(me.userId));
	let chimed = -1;
	$effect(() => {
		if (view.toAct === me?.userId && myCardsIn && view.turnNo !== chimed) {
			chimed = view.turnNo;
			play('turn', { volume: 0.8 });
		}
	});

	/** A move from the dock; if it's refused, the chips you threw on the felt go. */
	async function send(intent: Intent) {
		await call(
			api.games.act,
			{ roomId, turnNo: view.turnNo, intent: intent as never },
			{ onError: () => (chips.clearTossed(), false) }
		);
	}
	const buttonHolder = $derived(
		view.players.find((p) => p.seat !== null && p.seat === view.button) ?? null
	);
</script>

<div
	class="wrap"
	style:view-transition-name="felt"
	data-hand={view.handNo}
	data-turn={view.turnNo}
	data-thrown={chips.tossed.length + chips.flying.length}
	data-allin={star ?? undefined}
>
	<Lights down={!!star || !!offer} half={!!offer && !offeredMe} />
	<div class="box" bind:clientWidth={stage.boxW} bind:clientHeight={stage.boxH}>
		<div
			class="stage"
			bind:this={stage.el}
			style:width="{STAGE_W}px"
			style:height="{stage.height}px"
			style:transform="translate({stage.offX}px, {stage.offY}px) scale({stage.scale})"
		>
			<Felt red={!!star}>
				{#snippet lying()}
					<Deck shuffling={cards.shuffling} />
					<Board cards={view.board} out={cards.boardOut} lit={cardState} />
					{#if chips.middle > 0 && !lineup.length}<PotLabel value={chips.middle} />{/if}
					{#each chips.potPiles as p, i (i)}
						<ChipPile u={p.u} v={p.v} chips={p.chips} seed={i + 1} />
					{/each}
					{#each chips.shownBets as b (b.id)}
						<ChipPile
							u={b.at[0]}
							v={b.at[1]}
							chips={looksLike(b.amount).slice(0, 6)}
							seed={b.amount}
							size={b.userId === me?.userId ? 1 : BET_K * even(b.at)}
						/>
					{/each}
					{#each others as p (p.userId)}
						{@const s = stage.slotOf(p.userId)}
						{#each stackColumns(chips.stackChips(p)) as col, ci (col.d)}
							<ChipPile
								u={s.stack[0] + col.du}
								v={s.stack[1] + col.dv}
								chips={col.chips}
								size={0.54 * even(s.stack)}
								seed={ci + 3}
							/>
						{/each}
					{/each}
					{#each others as p (p.userId)}
						{#if p.inHand && !p.folded}
							{@const s = stage.slotOf(p.userId)}
							{#if p.shown}
								{#each lineup.length ? [] : p.shown as c, i (c)}
									<Lie u={s.cards[0] + (i ? 14 : -14)} v={s.cards[1]}>
										<PCard
											card={c}
											w={40}
											u={0}
											v={0}
											rot={s.rot / 3 + (i ? 6 : -6)}
											win={cardState(c) === 'win'}
											lose={cardState(c) === 'lose'}
										/>
									</Lie>
								{/each}
							{:else if cards.onFelt(p.userId)}
								{@const pair = stage.feltPair(p.userId)}
								{#each pair.slice(0, cards.cardsShown(p.userId)) as c, i (i)}
									<Lie u={c.u} v={c.v} depth={pair[0].v}>
										<PCard card={null} w={c.w} u={0} v={0} rot={c.rot} />
									</Lie>
								{/each}
							{/if}
						{/if}
					{/each}
					{#each chips.tossed as t (t.id)}
						<ChipPile u={t.u} v={t.v} chips={[t.d]} seed={t.id} />
					{/each}
					{#if me && me.inHand && !me.folded && cards.onFelt(me.userId)}
						{@const pair = stage.feltPair(me.userId)}
						{#each pair.slice(0, cards.cardsShown(me.userId)) as c, i (i)}
							<Lie u={c.u} v={c.v} depth={pair[0].v}>
								<PCard card={null} w={c.w} u={0} v={0} rot={c.rot} />
							</Lie>
						{/each}
					{/if}
				{/snippet}
			</Felt>

			<!-- above the felt, upright; only seats, Telly and your cards take taps -->
			<div class="overlay">
				{#if cards.shuffling && !quality.low}
					{@const [dx, dy, dk] = project(...DECK)}
					<ShuffleDeck
						at={[dx, dy]}
						size={40 * dk}
						lie={LIE}
						hover={[dx, dy + 46]}
						zoom={1.7}
						seconds={SHUFFLE_MOVES}
						count={6}
						onready={(d) => cards.shuffledBy(d)}
						onlook={(x) => dealer.look(dx + (x - dx) * 3)}
						ondone={() => cards.shuffledBy(null)}
					/>
				{/if}
				<BeamLayer {dealer} height={stage.height} scale={stage.scale} />
				{#if tempted}
					{@const [tx, ty] = stage.avatarAt(tempted)}
					<!-- beside their seat, where their chips would be: the felt side -->
					<Bait {dealer} target={[tx + (tx < STAGE_W / 2 ? 66 : -66), ty + 6]} close={offeredMe} />
				{/if}
				<Tv {dealer} />
				<button
					class="poke"
					aria-label="Poke {DEALER_NAME}"
					style:left="{TV_PIVOT[0]}px"
					style:top="{TV_PIVOT[1] - 6}px"
					onclick={() => dealer.poke()}
				></button>
				{#each chips.carries as c (c.id)}
					<Carry {dealer} {...c} ondone={() => chips.carried(c.id)} />
				{/each}
				{#each others as p (p.userId)}
					{@const shown = chips.stackOf(p.userId, p.stackValue)}
					{#if shown > 0}
						{@const s = stage.slotOf(p.userId)}
						{@const [x, y] = project(s.stack[0], s.stack[1] + 20)}
						<div class="stk" style:left="{x}px" style:top="{y}px" aria-label="{p.name} has {shown}">
							<Num value={shown} />
						</div>
					{/if}
				{/each}
				{#each chips.shownBets as b (b.id)}
					{#if looksLike(b.amount).length > 1}
						{@const [x, y] = project(b.at[0], b.at[1] + 10)}
						<div class="amt" style:left="{x}px" style:top="{y}px"><Num value={b.amount} /></div>
					{/if}
				{/each}
				{#each others as p (p.userId)}
					{#if p.inHand && !p.folded && !p.shown && (handLive || view.phase === 'between') && cards.holding(p.userId)}
						<HeldFan
							at={stage.avatarAt(p.userId)}
							side={stage.sideOf(p.userId)}
							acting={view.toAct === p.userId}
						/>
					{/if}
				{/each}
				{#each cards.pickups as j (j.id)}
					<Pickup {...j} dealer={j.toss ? undefined : dealer} ondone={() => cards.pickedUp(j)} />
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
						acting={view.toAct === p.userId}
						idle={view.toAct === p.userId && clock.now - view.turnStartedAt > SKIP_WAIT_MS}
						folded={p.inHand && p.folded && handLive}
						away={p.status === 'sitting_out'}
						allIn={p.allIn && handLive}
						lean={stage.lean(p.userId, star)}
						hop={jolted && p.userId !== star}
						delay={0.35 + i * 0.07}
						winner={winners.has(p.userId)}
						ready={waiting && skippers.has(p.userId)}
						move={handLive ? (moves[p.userId] ?? null) : null}
						side={stage.sideOf(p.userId)}
						onclick={() => onseat?.(p.userId)}
					/>
				{/each}
				{#if me && seat?.hole.length === 2 && me.inHand && !me.folded}
					<MyCards
						hole={seat.hole}
						hand={view.handNo}
						held={cards.holding(me.userId)}
						shown={!!me.shown}
						hidden={lineup.some((h) => h.userId === me?.userId)}
						canFold={!!seat.legal}
						hint={!rise}
						{rise}
						lit={cardState}
						scale={stage.scale}
						toScreen={(p) => stage.toScreen(p)}
						ask={folding.ask}
						onfold={flickFold}
						bind:peeking
						bind:peekAt
					/>
				{/if}
				{#if buttonHolder && buttonHolder.userId !== me?.userId}
					{@const [bx, by] = stage.avatarAt(buttonHolder.userId)}
					<div
						class="button"
						style:transform="translate({bx + stage.sideOf(buttonHolder.userId) * 29}px, {by +
							10}px)"
					>
						<DealerButton />
					</div>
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
		</div>
		{#if waiting}
			<button
				class="btn-ghost results"
				aria-label="Back to the showdown"
				onclick={() => (hiddenHand = -1)}
				in:fadeIn
			>
				<Icon name="trophy" size={28} stroke={2.2} />
			</button>
		{/if}
	</div>

	{#if me}
		<Dock
			{view}
			{seat}
			{me}
			stack={chips.stackOf(me.userId, me.stackValue)}
			photo={avatars.get(me.userId) ?? null}
			onthrow={(d, from) => chips.throwChip(d, from)}
			{onsheet}
			{send}
			onemote={emote}
			emote={myBubble ? { id: String(myBubble.id), char: EMOJI[myBubble.emote] ?? '' } : null}
			button={buttonHolder?.userId === me.userId}
			held={myCardsIn}
			bind:face={stage.myFace}
		/>
	{/if}
</div>

<Spotlight
	at={spotlit.map((id) =>
		id === me?.userId ? (stage.myStack() ?? [0, 0]) : stage.toScreen(stage.avatarAt(id))
	)}
	r={Math.max(56, 70 * stage.scale)}
/>

<div class="privacy" class:on={peeking} style:--px="{peekAt[0]}px" style:--py="{peekAt[1]}px"></div>

{#if result && lineup.length && reveal.shown === result.handNo && hiddenHand !== result.handNo && !offerMade}
	<Showdown
		handNo={result.handNo}
		title={result.uncontested ? 'EVERYONE FOLDED' : 'SHOWDOWN'}
		board={view.board}
		lit={best}
		rows={lineup}
		voters={voters.map((p) => ({
			userId: p.userId,
			name: p.userId === me?.userId ? 'You' : p.name,
			photo: avatars.get(p.userId) ?? null,
			done: skippers.has(p.userId) || (p.userId === me?.userId && iSkipped)
		}))}
		action={showdownAction}
		dealAt={reveal.endedAt + NEXT_HAND_DELAY_MS - 400}
		from={stage.toScreen(TV_PIVOT)}
		bubbles={new Map(
			bubbles.map((b) => [b.userId, { id: String(b.id), char: EMOJI[b.emote] ?? '' }])
		)}
		onaction={showdownGo}
		onshow={() => call(api.games.act, { roomId, intent: { kind: 'show' } })}
		onleave={leave}
		seated={!!me}
		onemote={me ? emote : null}
	/>
{/if}

<FoldSheet asking={folding} legal={seat?.legal ?? null} />

<Flights {flights} />

<style>
	.wrap {
		position: relative;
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
		/* seat hit areas reach past the edge; clip so nothing can scroll the lounge sideways */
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
		cursor: pointer;
		pointer-events: auto;
	}
	/* back to the showdown, in the empty top corner while you wait at the table */
	.results {
		position: absolute;
		z-index: 5;
		top: 10px;
		right: 12px;
		width: 64px;
		padding: 0;
	}
	.stk {
		position: absolute;
		transform: translate(-50%, 0);
		padding: 0 6px;
		border-radius: 7px;
		background: rgba(22, 8, 24, 0.82);
		color: #ffcf4a;
		font: 12px/16px var(--font-chunky);
	}
	.amt {
		position: absolute;
		transform: translate(-50%, 0);
		padding: 0 7px;
		border-radius: 8px;
		background: #fff6e6;
		color: #1a0f14;
		font: 14px/19px var(--font-chunky);
		box-shadow: 0 2px 0 #c6b48f;
	}
	.button {
		position: absolute;
		left: -11px;
		top: -11px;
		transition: transform 0.6s cubic-bezier(0.3, 1.2, 0.5, 1);
	}
	.said {
		position: absolute;
	}
	.privacy {
		position: fixed;
		inset: 0;
		z-index: 55;
		pointer-events: none;
		opacity: 0;
		transition: opacity 0.2s;
		background: radial-gradient(
			circle 190px at var(--px) var(--py),
			transparent 40%,
			rgba(8, 3, 12, 0.72) 100%
		);
	}
	.privacy.on {
		opacity: 1;
	}
</style>
