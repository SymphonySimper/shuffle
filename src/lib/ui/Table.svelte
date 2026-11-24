<!--
	The poker table. A fixed 412 px stage (see table/geometry.ts) scaled to the
	screen: a tilted felt for things lying on the table, a flat overlay for
	avatars, labels and flights, and your dock underneath. Everything shown
	comes from the server's views; the browser only draws it.
-->
<script lang="ts">
	import { useQuery } from 'convex-svelte';
	import { gsap } from 'gsap';
	import { onMount, untrack } from 'svelte';
	import { api } from '#convex/_generated/api.js';
	import type { Id } from '#convex/_generated/dataModel.js';
	import { call } from '#lib/client/call.svelte.ts';
	import { CommitFeed, type Commit } from '#lib/client/feed.svelte.ts';
	import { quality, sampleFrames } from '#lib/client/quality.svelte.ts';
	import { play } from '#lib/client/sound.svelte.ts';
	import {
		DENOMS,
		effectTier,
		nextHandDelay,
		SKIP_WAIT_MS,
		type Card,
		type Chips,
		type GameEvent,
		type Intent,
		type PublicView,
		type SeatView,
		DEALER_NAME
	} from '#lib/rules/client.ts';
	import BeamLayer from './table/BeamLayer.svelte';
	import Carry from './table/Carry.svelte';
	import ChipPile from './table/ChipPile.svelte';
	import { chipList, CHIP_COLOR, looksLike, pilesAround, seeded, without } from './table/chips';
	import { Dealer, TV_PIVOT } from './table/dealer.svelte';
	import Dock from './table/Dock.svelte';
	import {
		BOARD,
		BOARD_W,
		clampX,
		DECK,
		HAND,
		HAND_FAN,
		HAND_W,
		HELD_W,
		heldFan,
		MY_BET,
		MY_CARDS,
		ORIGIN_X,
		ORIGIN_Y,
		PERSPECTIVE,
		POT_LABEL,
		POT_PILE,
		project,
		ME_SLOT,
		slotsFor,
		STAGE_AREA,
		STAGE_H,
		TABLE_CENTRE,
		TABLE_SCALE,
		STAGE_W,
		TABLE_TOP,
		TH,
		TILT_DEG,
		TW,
		type HeldCard,
		type Pt
	} from './table/geometry';
	import PCard from './table/PCard.svelte';
	import Fire from './table/Fire.svelte';
	import Num from './kit/Num.svelte';
	import { driftOut, fadeIn, fadeOut, popIn, popOut } from './motion';
	import Pickup, { type Lying } from './table/Pickup.svelte';
	import ShuffleDeck, { RISE_S, SETTLE_S } from './table/ShuffleDeck.svelte';
	import SeatTile, { type Move } from './table/SeatTile.svelte';
	import Tv from './table/Tv.svelte';
	import Avatar from './table/Avatar.svelte';

	let {
		roomId,
		gameId,
		view,
		commits,
		seat,
		meId,
		avatars,
		onseat
	}: {
		roomId: Id<'rooms'>;
		gameId: string;
		view: PublicView;
		commits: Commit[];
		seat: SeatView | null;
		meId: string;
		avatars: Map<string, string | null>;
		/** Tap on an opponent (opens their vote options). */
		onseat?: (userId: string) => void;
	} = $props();

	const me = $derived(view.players.find((p) => p.userId === meId && p.seat !== null) ?? null);
	const mySeat = $derived(me?.seat ?? null);
	const others = $derived(view.players.filter((p) => p.seat !== null && p.userId !== me?.userId));
	const handLive = $derived(view.phase !== 'between' && view.phase !== 'ended');

	let now = $state(Date.now());
	$effect(() => {
		const t = setInterval(() => (now = Date.now()), 1000);
		return () => clearInterval(t);
	});

	// ---- stage scaling -----------------------------------------------------------
	let boxW = $state(STAGE_W);
	let boxH = $state(STAGE_H);
	// Spectators have no dock: leave room under the table for the seats at the bottom.
	const stageH = $derived(me ? STAGE_H : STAGE_H + 64);
	const scale = $derived(Math.min(boxW / STAGE_W, boxH / stageH));
	const offX = $derived((boxW - STAGE_W * scale) / 2);
	const offY = $derived(boxH - stageH * scale);
	let stageEl = $state<HTMLElement>();
	/** Stage coordinates -> viewport coordinates. */
	function toScreen([x, y]: Pt): Pt {
		const r = stageEl!.getBoundingClientRect();
		return [r.left + x * scale, r.top + y * scale];
	}

	// ---- where things are ----------------------------------------------------------
	const ME_AVATAR: Pt = [36, STAGE_H + 60];
	function avatarAt(userId: string): Pt {
		if (userId === me?.userId) return ME_AVATAR;
		if (!slotMap.has(userId)) return [STAGE_W / 2, 40];
		const [x, y] = slotOfPlayer(userId).seat;
		return [clampX(x, 42), y];
	}
	const slotMap = $derived(
		slotsFor(
			view.players.filter((p) => p.seat !== null).map((p) => ({ userId: p.userId, seat: p.seat! })),
			mySeat
		)
	);
	const slotOfPlayer = (userId: string) => slotMap.get(userId) ?? ME_SLOT;
	/**
	 * The near end of the table is drawn bigger than the far end. Seats' cards and
	 * chips are scaled by this so everyone's look the same size wherever they sit.
	 */
	const even = (p: Pt) => 1 / project(...p)[2];
	/**
	 * A player's chips as up to four short columns side by side (5s, 10s, 25s,
	 * 50s), capped in height so a big stack stays tidy.
	 */
	function stackColumns(stack: Chips) {
		const cols = DENOMS.map((d, i) => ({ d, n: Math.min(stack[i]!, 8) })).filter((c) => c.n > 0);
		// a 2 x 2 block: small denominations at the back, big ones in front
		return cols.map((c, i) => ({
			d: c.d,
			chips: Array(c.n).fill(c.d) as number[],
			du: cols.length === 1 ? 0 : i % 2 ? 9 : -9,
			dv: cols.length <= 2 ? 0 : i < 2 ? -9 : 9
		}));
	}
	const buttonHolder = $derived(
		view.players.find((p) => p.seat !== null && p.seat === view.button) ?? null
	);
	const betSpot = (userId: string): Pt => {
		if (userId === me?.userId) return MY_BET;
		return slotMap.has(userId) ? slotOfPlayer(userId).bet : POT_PILE;
	};

	// ---- pot and bets (display only) ------------------------------------------------
	const streetBets = $derived(view.players.reduce((a, p) => a + p.streetBet, 0));
	const bets = $derived(
		view.players
			.filter((p) => p.streetBet > 0 && p.seat !== null)
			.map((p) => ({ userId: p.userId, amount: p.streetBet, at: betSpot(p.userId) }))
	);
	// The dealer's beam carries chips about, so what's on the felt lags the server a
	// little: bets stay put until the beam picks them up, and the pot only grows as
	// each lot lands (or shrinks as winnings are carried off).
	let held = $state<{ key: number; userId: string; amount: number; at: Pt }[]>([]);
	let inbound = $state(0);
	/** Winnings waiting in the pot for the beam to carry them off (null: none). */
	let potHold = $state<number | null>(null);
	const middle = $derived(Math.max(0, (potHold ?? view.potValue - streetBets) - inbound));
	// the chips players actually put in (not swapped for fewer, bigger ones), less
	// the bets still on their way; winnings being carried off are just an amount
	const potChips = $derived(
		(potHold === null ? without(view.pot, view.potValue - middle) : null) ?? looksLike(middle)
	);
	const potPiles = $derived(pilesAround(potChips, POT_PILE, view.handNo));
	// the pot's number gives a little bounce as chips land in it
	let potEl = $state<HTMLElement>();
	let potWas = 0;
	$effect(() => {
		const m = middle;
		untrack(() => {
			if (m > potWas && potWas > 0 && potEl && !quality.low)
				gsap.fromTo(
					potEl,
					{ scale: 1.16 },
					{ scale: 1, duration: 0.6, ease: 'elastic.out(1,.45)' }
				);
			potWas = m;
		});
	});
	/** Chips still flying onto each player's bet: their pile waits for them, so they're never drawn twice. */
	let landing = $state<Record<string, number>>({});
	const shownBets = $derived([
		...bets
			.map((b) => ({ ...b, amount: b.amount - (landing[b.userId] ?? 0) }))
			.filter((b) => b.amount > 0),
		...held.filter((h) => !bets.some((b) => b.userId === h.userId))
	]);

	// ---- showdown ---------------------------------------------------------------------
	const result = $derived(view.phase === 'between' ? view.lastHand : null);
	const winners = $derived(new Set(result?.winners.map((w) => w.userId) ?? []));
	const best = $derived(
		new Set<Card>(
			view.players.filter((p) => winners.has(p.userId)).flatMap((p) => p.shownBest ?? [])
		)
	);
	const showdown = $derived(!!result && !result.uncontested && best.size > 0);
	const cardState = (c: Card) => (showdown ? (best.has(c) ? 'win' : 'lose') : null);
	const myShown = $derived(me?.shown ?? null);
	// At a showdown the dealer lines the shown hands up under the board, winners first.
	const lineup = $derived.by(() => {
		if (!result || result.uncontested) return [];
		const won = new Map(result.winners.map((w) => [w.userId, w.amount]));
		return result.revealed
			.map((r) => {
				const p = view.players.find((x) => x.userId === r.userId);
				return {
					userId: r.userId,
					name: r.userId === me?.userId ? 'You' : (p?.name ?? ''),
					cards: r.cards,
					hand: p?.shownName ?? '',
					won: won.get(r.userId) ?? 0
				};
			})
			.sort((a, b) => b.won - a.won);
	});
	// After a showdown, a tap is a vote to skip the wait: the panel stays up with
	// everyone's tick, and once everyone still playing has skipped, the next hand
	// is dealt. Spectators have no say; a tap just hides the panel for them.
	/** The hand whose showdown panel was tapped away (spectators). */
	let hiddenHand = $state(-1);
	/** The hand you tapped to skip (shown at once, before the server confirms). */
	let skippedHand = $state(-1);
	const skippers = $derived(new Set(result?.skipped ?? []));
	const voters = $derived(view.players.filter((p) => p.seat !== null && p.status === 'active'));
	const canSkip = $derived(!!me && voters.some((p) => p.userId === me!.userId));
	const iSkipped = $derived(
		!!me && (skippers.has(me.userId) || (skippedHand === result?.handNo && !!result))
	);
	function skipWait() {
		if (!result) return;
		if (!canSkip) {
			hiddenHand = result.handNo;
			return;
		}
		if (iSkipped) return;
		skippedHand = result.handNo;
		play('tap', { volume: 0.5 });
		call(api.games.act, { roomId, intent: { kind: 'skip' } });
	}
	/** When this hand's results appeared here, for the next-hand countdown. */
	let resultAt = $state(0);
	let resultHand = -1;
	$effect(() => {
		const h = result?.handNo;
		if (h !== undefined && h !== resultHand) {
			resultHand = h;
			resultAt = Date.now();
		}
	});

	// ---- your cards: hold to peek -----------------------------------------------------
	let peeking = $state(false);
	/** Screen position of your cards, for the dim's clear pool. */
	let peekAt = $state<Pt>([0, 0]);
	const [myX, myY] = HAND;

	// ---- flick your cards onto the felt to fold --------------------------------------
	// Holding still peeks (after a beat, so a flick doesn't flash them); dragging up
	// lifts the cards with your finger; let go fast or far enough and they're thrown
	// onto the felt, which folds (on your turn; otherwise they spring back).
	let fling: { y0: number; t0: number; peek: ReturnType<typeof setTimeout> } | null = null;
	/** How far your cards are dragged or thrown (stage px). */
	let flingAt = $state<Pt>([0, 0]);
	let dragging = $state(false);
	let flung = $state(false);
	/** The hand whose cards you flicked away (they're already gone; the fold needn't throw them). */
	let flungHand = -1;
	function cardsDown(e: PointerEvent) {
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		peekAt = toScreen([myX, myY - 40]);
		const peek = setTimeout(() => {
			peeking = true;
			play('peek', { volume: 0.3 });
		}, 90);
		fling = { y0: e.clientY, t0: performance.now(), peek };
	}
	function cardsMove(e: PointerEvent) {
		if (!fling) return;
		const dy = e.clientY - fling.y0;
		if (dy > -8) return;
		clearTimeout(fling.peek);
		peeking = false;
		dragging = true;
		flingAt = [0, dy / scale];
	}
	function cardsUp(e: PointerEvent) {
		if (!fling) return;
		clearTimeout(fling.peek);
		const dy = e.clientY - fling.y0;
		const speed = dy / Math.max(1, performance.now() - fling.t0);
		fling = null;
		peeking = false;
		dragging = false;
		const flick = dy < -70 * scale || (dy < -24 && speed < -0.45);
		if (flick && seat?.legal) {
			// onto the felt where the dealt pair lay, then fold
			const [fx, fy] = project(...MY_CARDS);
			flingAt = [fx - myX, fy - (myY - 50)];
			flung = true;
			flungHand = view.handNo;
			play('fold', { volume: 0.75 });
			send({ kind: 'fold' }).catch(() => {
				flung = false;
				flingAt = [0, 0];
			});
		} else flingAt = [0, 0];
	}
	$effect(() => {
		void view.handNo;
		untrack(() => {
			flung = false;
			flingAt = [0, 0];
		});
	});

	// ---- chips you throw onto the felt ------------------------------------------------
	interface Tossed {
		id: number;
		d: number;
		u: number;
		v: number;
	}
	let tossed = $state<Tossed[]>([]);
	/** Chips that were on the felt when your turn ended, for the bet animation. */
	let committed: { at: number; chips: Tossed[] } | null = null;
	let nextId = 1;
	const staged = $derived(
		DENOMS.map((d) => tossed.filter((t) => t.d === d).length) as unknown as Chips
	);
	$effect(() => {
		void view.turnNo;
		// Keep where the thrown chips lay: the bet event that follows slides them in.
		// Read and clear without tracking `tossed`, or this effect would re-run itself.
		untrack(() => {
			if (tossed.length) committed = { at: Date.now(), chips: tossed };
			tossed = [];
		});
	});
	let landRnd = seeded(11);
	function landingSpot(): Pt {
		const { u0, u1, v0, v1 } = STAGE_AREA;
		for (let i = 0; i < 40; i++) {
			const u = u0 + landRnd() * (u1 - u0);
			const v = v0 + landRnd() * (v1 - v0);
			if (tossed.every((t) => Math.hypot(t.u - u, (t.v - v) * 0.8) > 24)) return [u, v];
		}
		return [u0 + landRnd() * (u1 - u0), v0 + landRnd() * (v1 - v0)];
	}
	function throwChip(d: number, from: DOMRect) {
		play('throw', { volume: 0.7, delay: FLY_MS - 40 });
		const [u, v] = landingSpot();
		const id = nextId++;
		const [x, y, k] = project(u, v);
		flyFlat(
			d,
			[from.left + from.width / 2, from.top + from.height / 2],
			toScreen([x, y]),
			TRAY_K,
			0.75 * k * scale,
			() => tossed.push({ id, d, u, v })
		);
	}
	/** Screen centre of the tray chip of one denomination (in the dock). */
	function trayChip(d: number): Pt | null {
		const el = document.querySelector<HTMLElement>(`.tray .chip[aria-label="Throw a ${d}"]`);
		const r = el?.getBoundingClientRect();
		return r ? [r.left + r.width / 2, r.top + r.height / 2] : null;
	}
	function takeBack(t: Tossed) {
		play('throw', { volume: 0.5, delay: FLY_MS - 40 });
		tossed = tossed.filter((x) => x !== t);
		const chip = document.querySelector<HTMLElement>(`.tray .chip[aria-label="Throw a ${t.d}"]`);
		const r = chip?.getBoundingClientRect();
		const [x, y, k] = project(t.u, t.v);
		if (r)
			flyFlat(
				t.d,
				toScreen([x, y]),
				[r.left + r.width / 2, r.top + r.height / 2],
				0.75 * k * scale,
				TRAY_K
			);
	}
	let preview = $state<number | null>(null);

	// ---- flights (viewport space, so they can cross from the dock to the felt) -------
	interface Flight {
		id: number;
		kind: 'chip' | 'card';
		d: number;
		from: Pt;
		to: Pt;
		/** Size at the start and end (1 = 40 px chip, 34 px card). */
		startScale?: number;
		endScale: number;
		/** Height over width at the start and end: LIE when lying on the felt, 1 face-on. */
		startSq?: number;
		endSq?: number;
		delay: number;
		/** Final rotation (cards land at the seat's angle). */
		rot?: number;
		/** Pushed along the felt rather than thrown. */
		slide?: boolean;
		done?: () => void;
	}
	let flights = $state<Flight[]>([]);
	/** Chips land this long after they're thrown (sounds are timed to it). */
	const FLY_MS = quality.low ? 180 : 360;
	const DEAL_FLY_MS = quality.low ? 180 : 420;
	/** A flying chip is 40 px; the tray's are 46. */
	const TRAY_K = 46 / 40;
	/** Opponents' bets are drawn this much smaller than yours, beside their small stacks. */
	const BET_K = 0.7;
	/** How squashed things lying on the tilted felt look. */
	const LIE = 0.72;
	/** Flop cards come out one after another, this far apart... */
	const FLIP_GAP = 200;
	/** ...the first this long after it shows up in the view (while the beam reaches the deck). */
	const BOARD_IN = 160;
	/** The beam lifts the deck, shuffles it (one of the moves in shuffles.ts) and sets it down... */
	const SHUFFLE_MOVES = 1.3;
	/** ...taking this long (low effects: a quick riffle on the felt); then cards go out one at a time. */
	const SHUFFLE_MS = quality.low ? 300 : (RISE_S + SHUFFLE_MOVES + SETTLE_S) * 1000;
	const DEAL_GAP = quality.low ? 60 : 110;
	let shuffling = $state(false);
	/** The deck being shuffled in the air: where the beam holds it, and its cards. */
	let shuffled: { aim: () => Pt; cards: () => Element[] } | null = null;
	/** The deck's cards lying on the felt (they glow while the beam holds the deck). */
	const deckCards = () => stageEl?.querySelectorAll('[data-tag="deck"]') ?? [];
	// ---- the dealer: a floating TV that does everything with a beam ----
	const dealer = new Dealer(() => quality.low);
	/** How long a turn goes before the dealer starts to look at the clock. */
	const STALL_MS = 15_000;
	onMount(() => dealer.start());
	/** Card backs, for things crumbling into the dealer's screen. */
	const BACKS = ['#2a3f9a', '#16225a', '#fff6e6', '#ffcf4a'];
	// Someone taking a long time over their move: the dealer's screen turns into a
	// ticking clock and it yawns now and then.
	const stalled = $derived(!!view.toAct && handLive && now - view.turnStartedAt > STALL_MS);
	$effect(() => dealer.doze(stalled));
	onMount(() => () => dealer.doze(false));
	// Between jobs it turns to whoever is acting.
	$effect(() => {
		const who = view.toAct;
		untrack(() => {
			if (dealer.busy) return;
			if (!who) dealer.rest();
			else dealer.look(who === me?.userId ? HAND[0] : avatarAt(who)[0]);
		});
	});
	// ---- chips carried by the beam ----
	interface CarryJob {
		id: number;
		pick: Pt;
		drop: Pt;
		chip: number;
		delay: number;
		onpick?: () => void;
		ondrop?: () => void;
	}
	let carries = $state<CarryJob[]>([]);
	let carryBusyUntil = 0;
	const topChip = (amount: number) => looksLike(amount).at(-1) ?? 5;
	const flat = (u: number, v: number): Pt => project(u, v).slice(0, 2) as Pt;
	// When a street ends every bet vanishes from the view at once: the beam sweeps each in.
	let lastBets = new Map<string, { amount: number; at: Pt }>();
	let lastHand = -1;
	// before the DOM updates, so the pot never shows those bets before they land in it
	$effect.pre(() => {
		const now = bets;
		const hand = view.handNo;
		const cleared = streetBets === 0;
		untrack(() => {
			const was = lastBets;
			const same = hand === lastHand;
			lastBets = new Map(now.map((b) => [b.userId, { amount: b.amount, at: b.at }]));
			lastHand = hand;
			if (!same || !cleared || quality.low || !stageEl) return;
			let i = 0;
			for (const [userId, b] of was) {
				if (now.some((x) => x.userId === userId)) continue;
				const key = nextId++;
				held.push({ key, userId, amount: b.amount, at: b.at });
				inbound += b.amount;
				const delay = i * 220;
				carries.push({
					id: nextId++,
					pick: flat(...b.at),
					drop: flat(POT_PILE[0] + ((i % 3) - 1) * 14, POT_PILE[1] + 6),
					chip: topChip(b.amount),
					delay,
					onpick: () => (held = held.filter((h) => h.key !== key)),
					ondrop: () => {
						inbound -= b.amount;
						play('bet', { volume: 0.35 });
					}
				});
				carryBusyUntil = Date.now() + delay + 1400;
				i++;
			}
		});
	});
	/** Winnings: the beam carries them from the pot to the winner (to your tray, for you). */
	function deliver(to: string, chips: Chips) {
		const amount = chips.reduce((s, n, i) => s + n * DENOMS[i]!, 0);
		const dest: Pt | null =
			to === me?.userId
				? flat(...MY_BET)
				: slotMap.has(to)
					? flat(...slotOfPlayer(to).stack)
					: null;
		if (!dest || !amount) return false;
		potHold = (potHold ?? 0) + amount;
		carries.push({
			id: nextId++,
			pick: flat(...POT_PILE),
			drop: dest,
			chip: topChip(amount),
			delay: Math.max(200, carryBusyUntil - Date.now()),
			onpick: () => {
				potHold = potHold !== null && potHold > amount ? potHold - amount : null;
				dealer.show('happy', 1.8);
			},
			ondrop: () => {
				play('pot', { volume: 0.8 });
				if (to === me?.userId) toTray(toScreen(dest), chips);
			}
		});
		return true;
	}
	/**
	 * While a deal is animating: how many cards have landed in front of each
	 * player, whose pair is being picked up, and who holds theirs already.
	 */
	let dealing = $state<{
		hand: number;
		landed: Record<string, number>;
		picked: Record<string, boolean>;
		held: Record<string, boolean>;
	} | null>(null);
	const dealingNow = $derived(dealing !== null && dealing.hand === view.handNo);
	const cardsShown = (userId: string) => (dealingNow ? (dealing!.landed[userId] ?? 0) : 2);
	/** Dealt cards still lying on the felt in front of this player. */
	const onFelt = (userId: string) => dealingNow && !dealing!.picked[userId];
	/** This player has their cards in hand. */
	const holding = (userId: string) => !dealingNow || !!dealing!.held[userId];

	// ---- picking cards up (and throwing them away) --------------------------------------
	interface PickJob {
		id: number;
		userId: string;
		anchor: Pt;
		from: [Lying, Lying];
		to: [HeldCard, HeldCard];
		w: number;
		delay: number;
		duration: number;
		toss: boolean;
	}
	let pickups = $state<PickJob[]>([]);
	const PICK_MS = quality.low ? 420 : 950;
	const PICK_GAP = quality.low ? 40 : 110;
	/** Which way an opponent's pair leans: outwards, towards the nearer screen edge. */
	const sideOf = (userId: string): -1 | 1 => (avatarAt(userId)[0] < STAGE_W / 2 ? -1 : 1);
	/** Where a player's dealt pair lies on the felt: centre, turn and width (table plane). */
	function feltPair(userId: string): { u: number; v: number; rot: number; w: number }[] {
		if (userId === me?.userId)
			return [
				{ u: MY_CARDS[0] - 35, v: MY_CARDS[1], rot: -7, w: 62 },
				{ u: MY_CARDS[0] + 35, v: MY_CARDS[1] + 2, rot: 6, w: 62 }
			];
		const s = slotOfPlayer(userId);
		const w = 34 * even(s.cards);
		return [
			{ u: s.cards[0] - 6, v: s.cards[1], rot: s.rot - 6, w },
			{ u: s.cards[0] + 6, v: s.cards[1] - 2, rot: s.rot + 6, w }
		];
	}
	/** A player's pair in hand: where it is held (stage px) and how. */
	function handOf(userId: string) {
		return userId === me?.userId
			? { anchor: HAND, to: HAND_FAN, w: HAND_W }
			: { anchor: avatarAt(userId), to: heldFan(sideOf(userId)), w: HELD_W };
	}
	/** The felt pair as seen on screen, from `anchor`, for cards `w` wide in hand. */
	function lying(userId: string, anchor: Pt, w: number): [Lying, Lying] {
		const [a, b] = feltPair(userId).map((c) => {
			const [x, y, k] = project(c.u, c.v);
			const sx = (c.w * k) / w;
			// the tilt squashes cards on the felt to about this much of their height
			const sy = sx * 0.7;
			const t = (c.rot * Math.PI) / 180;
			const half = 0.7 * w * sy;
			return {
				x: x - Math.sin(t) * half - anchor[0],
				y: y + Math.cos(t) * half - anchor[1],
				rot: c.rot,
				sx,
				sy
			};
		});
		return [a!, b!];
	}
	function pickUp(hand: number, userIds: string[]) {
		if (!dealing || dealing.hand !== hand) return;
		if (!userIds.length) {
			dealing = null;
			return;
		}
		userIds.forEach((userId, i) => {
			const h = handOf(userId);
			dealing!.picked[userId] = true;
			const job: PickJob = {
				id: nextId++,
				userId,
				anchor: h.anchor,
				from: lying(userId, h.anchor, h.w),
				to: h.to,
				w: h.w,
				delay: i * PICK_GAP,
				duration: PICK_MS,
				toss: false
			};
			pickups.push(job);
		});
		gsap.delayedCall((userIds.length * PICK_GAP + PICK_MS) / 1000, () => dealer.rest());
	}
	function pickedUp(job: PickJob) {
		pickups = pickups.filter((j) => j.id !== job.id);
		if (job.toss || !dealing) return;
		dealing.held[job.userId] = true;
		if (Object.keys(dealing.picked).every((id) => dealing!.held[id])) dealing = null;
	}
	/** A folded hand is thrown back onto the felt. */
	function toss(userId: string) {
		if (!holding(userId) || (userId !== me?.userId && !slotMap.has(userId))) return;
		// flicked away already: they only need taking back
		if (userId === me?.userId && flungHand === view.handNo) {
			muck(userId);
			return;
		}
		const h = handOf(userId);
		pickups.push({
			id: nextId++,
			userId,
			anchor: h.anchor,
			from: lying(userId, h.anchor, h.w),
			to: h.to,
			w: h.w,
			delay: 0,
			duration: 450,
			toss: true
		});
		muck(userId);
	}
	/** As a thrown-away pair lands, the beam takes it: it crumbles into the screen. */
	function muck(userId: string) {
		if (quality.low) return;
		const pair = feltPair(userId);
		const [x, y, k] = project((pair[0]!.u + pair[1]!.u) / 2, (pair[0]!.v + pair[1]!.v) / 2);
		const w = pair[0]!.w * k;
		gsap.delayedCall(0.2, () => {
			dealer.show('focus', 1.4);
			dealer.look(x);
			const beam = dealer.grab([x, y], { flow: -1, halo: w * 0.8 });
			gsap.delayedCall(0.22, () => {
				dealer.release(beam);
				dealer.dissolve([x, y], w * 1.5, w * 0.9, BACKS, 18).then(() => {
					if (!dealer.busy) dealer.rest();
				});
			});
		});
	}
	function flyFlat(
		d: number,
		from: Pt,
		to: Pt,
		startScale: number,
		endScale: number,
		done?: () => void
	) {
		flights.push({
			id: nextId++,
			kind: 'chip',
			d,
			from,
			to,
			startScale,
			endScale,
			startSq: startScale === TRAY_K ? 1 : LIE,
			endSq: endScale === TRAY_K ? 1 : LIE,
			delay: 0,
			done
		});
	}
	/**
	 * Something thrown across the screen. Cards are dealt low and glide to a stop;
	 * chips are tossed in an arc, spinning, and hop once where they land. Each
	 * starts and ends the size (and squash, lying on the tilted felt) of what it
	 * replaces, and stays hidden until its turn comes.
	 */
	function flight(node: HTMLElement, f: Flight) {
		const dx = f.to[0] - f.from[0];
		const dy = f.to[1] - f.from[1];
		const card = f.kind === 'card';
		const calm = quality.low;
		const dist = Math.hypot(dx, dy);
		const lift =
			calm || f.slide ? 0 : card ? Math.min(26, dist * 0.1) : Math.min(80, 26 + dist * 0.2);
		const spin = card
			? (f.rot ?? 0)
			: calm || f.slide
				? 0
				: (dx >= 0 ? 1 : -1) * (300 + dist * 0.4);
		const s0 = f.startScale ?? 1;
		const s1 = f.endScale;
		const q0 = f.startSq ?? LIE;
		const q1 = f.endSq ?? LIE;
		const along = gsap.parseEase(card ? 'power3.out' : 'power1.out');
		const turn = gsap.parseEase(card ? 'back.out(1.6)' : 'power2.out');
		const st = { t: 0, hop: 0 };
		const render = () => {
			const e = along(st.t);
			const air = 4 * st.t * (1 - st.t);
			const s = (s0 + (s1 - s0) * e) * (1 + (card ? 0.06 : 0.22) * air);
			// in the air a card turns a little towards you; a chip shows its face
			const sq = q0 + (q1 - q0) * e + (card ? 0.16 : 0.12) * air;
			const y =
				dy * e - lift * (card ? air : 4 * e * (1 - e)) - 5 * s1 * Math.sin(Math.PI * st.hop);
			node.style.transform = `translate(-50%,-50%) translate(${(dx * e).toFixed(2)}px,${y.toFixed(2)}px) scale(${s.toFixed(4)},${(s * sq).toFixed(4)}) rotate(${(spin * turn(st.t)).toFixed(2)}deg)`;
		};
		node.style.visibility = 'hidden';
		render();
		const tl = gsap.timeline({
			delay: f.delay / 1000,
			onStart: () => void (node.style.visibility = ''),
			onUpdate: render,
			onComplete: () => {
				flights = flights.filter((x) => x.id !== f.id);
				f.done?.();
			}
		});
		tl.to(st, { t: 1, duration: (card ? DEAL_FLY_MS : FLY_MS) / 1000, ease: 'none' });
		if (!card && !calm && !f.slide) tl.to(st, { hop: 1, duration: 0.16, ease: 'sine.out' });
		return { destroy: () => void tl.kill() };
	}
	/** Chips flying into your tray from a point on screen. */
	function toTray(src: Pt, chips: Chips, startScale = 0.75 * scale) {
		chipList(chips)
			.slice(0, 5)
			.forEach((d, i) => {
				const r = trayChip(d);
				if (r)
					flights.push({
						id: nextId++,
						kind: 'chip',
						d,
						from: src,
						to: r,
						startScale,
						endScale: TRAY_K,
						endSq: 1,
						delay: i * 60
					});
			});
	}
	/** Stage-space flight helper for server events (chips the size of an opponent's). */
	function flyStage(
		kind: 'chip' | 'card',
		d: number,
		from: Pt,
		to: Pt,
		delay = 0,
		done?: () => void
	): boolean {
		if (!stageEl || flights.length > 24) return false;
		flights.push({
			done,
			id: nextId++,
			kind,
			d,
			from: toScreen(from),
			to: toScreen(to),
			startScale: 0.75 * BET_K * scale,
			endScale: 0.75 * BET_K * scale,
			delay
		});
		return true;
	}
	/**
	 * Chips on their way into the middle: until they land, a bet's pile (or the pot)
	 * leaves them out. Returns the call for when the last one lands.
	 */
	function arriving(e: Extract<GameEvent, { t: 'chips' }>): () => void {
		const v = e.chips.reduce((s, n, i) => s + n * DENOMS[i]!, 0);
		if (e.to !== 'pot' || !v) return () => {};
		const bet = e.reason === 'bet';
		if (bet) landing[e.from] = (landing[e.from] ?? 0) + v;
		else inbound += v;
		let landed = false;
		const done = () => {
			if (landed) return;
			landed = true;
			if (bet) landing[e.from] = Math.max(0, (landing[e.from] ?? 0) - v);
			else inbound = Math.max(0, inbound - v);
		};
		setTimeout(done, 2500); // whatever happens to the flights
		return done;
	}

	// ---- floating labels for rare events (loans, busts, the dealer's pocket) ----------
	let labels = $state<{ id: number; text: string; at: Pt }[]>([]);
	function say(at: Pt, text: string) {
		const id = nextId++;
		labels.push({ id, text, at });
		setTimeout(() => (labels = labels.filter((l) => l.id !== id)), 2200);
	}
	async function confetti(power: number) {
		if (quality.low) return;
		const { default: c } = await import('canvas-confetti');
		c({ particleCount: power, spread: 70, origin: { y: 0.6 }, disableForReducedMotion: true });
		sampleFrames();
	}

	/** How many board cards were out, so the next hand can sweep them up. */
	let boardSeen = 0;
	const FACE_BITS = ['#fffdf6', '#f1e6d0', '#d81f36', '#1d1520'];
	$effect(() => {
		if (view.board.length) boardSeen = view.board.length;
	});
	const deckPt = (): Pt => {
		const [x, y] = project(...DECK);
		return [x, y];
	};
	// ---- the board ---------------------------------------------------------------------
	/**
	 * How many board cards are on the felt. New ones wait in the deck until the
	 * beam has swept the last street's bets into the pot, then come out.
	 */
	let boardOut = $state(0);
	let boardStarted = false;
	$effect(() => {
		const n = view.board.length;
		const hand = view.handNo;
		untrack(() => {
			if (!boardStarted || n <= boardOut || quality.low || !stageEl) {
				if (boardStarted)
					for (let i = 0; i < n - boardOut; i++)
						play('flip', { volume: 0.75, delay: i * FLIP_GAP });
				boardStarted = true;
				boardOut = n;
				return;
			}
			const wait = Math.max(0, carryBusyUntil - Date.now() - 500);
			gsap.delayedCall(wait / 1000, () => {
				// cards may have come out meanwhile (the turn arriving while the flop waited)
				const from = boardOut;
				if (view.handNo !== hand || from >= n) return;
				boardOut = n;
				dealBoard(from, n);
			});
		});
	});
	/**
	 * Board cards from..n-1 come out: the burn card crumbles, and a tendril of the
	 * beam flicks each card out of the deck and holds it while it turns over
	 * (the slide and flip are PCard's enter).
	 */
	function dealBoard(from: number, n: number) {
		const count = n - from;
		for (let i = 0; i < count; i++)
			play('flip', { volume: 0.75, delay: BOARD_IN + i * FLIP_GAP + 390 });
		const [dx, dy] = deckPt();
		dealer.show('focus', (BOARD_IN + count * FLIP_GAP + 900) / 1000);
		dealer.dissolve([dx + 18, dy - 14], 16, 20, BACKS, 10);
		const slide = gsap.parseEase('power3.out');
		for (let i = 0; i < count; i++) {
			const [u, v] = BOARD[Math.min(4, from + i)]!;
			const at = { k: 0 };
			const pos = (): Pt => {
				const k = slide(at.k);
				const [x, y] = project(DECK[0] + (u - DECK[0]) * k, DECK[1] + (v - DECK[1]) * k);
				return [x, y];
			};
			gsap
				.timeline({ delay: (i * FLIP_GAP) / 1000 })
				.call(() => {
					dealer.look(project(u, v)[0]);
					const tag = `[data-tag="board${from + i}"]`;
					const beam = dealer.grab(pos, {
						halo: 15,
						power: 0.75,
						hold: () => stageEl?.querySelectorAll(tag) ?? []
					});
					gsap.delayedCall(BOARD_IN / 1000 + 0.62, () => dealer.release(beam));
				})
				.to(at, { k: 1, duration: 0.26, ease: 'none' }, BOARD_IN / 1000);
		}
		gsap.delayedCall((BOARD_IN + count * FLIP_GAP + 1100) / 1000, () => {
			if (!dealer.busy) dealer.rest();
		});
	}

	/**
	 * Everyone's last move this street (a badge on their tile). A new street wipes
	 * them, except folds, which last the hand. Kept in event order, so the move that
	 * closes a street still shows until that street's cards come.
	 */
	let moves = $state<Record<string, Move>>({});
	function handle(e: GameEvent) {
		switch (e.t) {
			case 'hand': {
				moves = {};
				// Riffle the deck, then deal one card at a time, twice round, in order.
				const hand = e.handNo;
				dealing = { hand, landed: {}, picked: {}, held: {} };
				// last hand's board crumbles back into the dealer first
				if (boardSeen && !quality.low)
					BOARD.slice(0, boardSeen).forEach(([u, v], i) => {
						const [x, y, k] = project(u, v);
						gsap.delayedCall(i * 0.07, () =>
							dealer.dissolve([x, y], BOARD_W * k, BOARD_W * k, FACE_BITS, 14)
						);
					});
				boardSeen = 0;
				shuffling = true;
				play('shuffle', { volume: 0.8 });
				setTimeout(() => ((shuffling = false), (shuffled = null)), SHUFFLE_MS);
				if (!stageEl) {
					dealing = null;
					break;
				}
				// the beam holds the deck while it riffles and deals; the screen shows it working
				const deckBeam = dealer.grab(() => shuffled?.aim() ?? deckPt(), {
					halo: 16,
					hold: () => shuffled?.cards() ?? deckCards()
				});
				dealer.look(deckPt()[0]);
				(['load1', 'load2', 'load3'] as const).forEach((f, i) =>
					gsap.delayedCall(((i / 3) * SHUFFLE_MS) / 1000, () => dealer.show(f))
				);
				const from = toScreen(deckPt());
				// the top card of the deck, as big as it looks lying there
				const deckK = (40 / 34) * project(...DECK)[2]! * scale;
				let n = 0;
				for (let r = 0; r < 2; r++)
					for (const id of e.dealt) {
						const delay = SHUFFLE_MS + n++ * DEAL_GAP;
						let target: Pt, rot: number, size: number;
						if (id === me?.userId) {
							// the centres of your two cards (see feltPair)
							const [x, y, k] = project(MY_CARDS[0] + (r ? 35 : -35), MY_CARDS[1]);
							target = [x, y];
							rot = r ? 6 : -7;
							size = (62 / 34) * k;
						} else if (slotMap.has(id)) {
							const sl = slotOfPlayer(id);
							const [x, y, k] = project(sl.cards[0] + (r ? 6 : -6), sl.cards[1] - (r ? 2 : 0));
							target = [x, y];
							rot = sl.rot + (r ? 6 : -6);
							size = k * even(sl.cards);
						} else continue;
						flights.push({
							id: nextId++,
							kind: 'card',
							d: 0,
							from,
							to: toScreen(target),
							startScale: deckK,
							endScale: size * scale,
							rot,
							delay,
							done: () => {
								if (dealing?.hand === hand) dealing.landed[id] = (dealing.landed[id] ?? 0) + 1;
							}
						});
						play('deal', { volume: 0.7, delay });
						const lookAt = target[0];
						setTimeout(() => {
							if (dealer.face.startsWith('load')) dealer.show('focus');
							dealer.look(lookAt);
						}, delay);
					}
				// Once everyone has both cards, they pick them up, in the order they were dealt.
				const pickers = e.dealt.filter((id) => id === me?.userId || slotMap.has(id));
				setTimeout(
					() => {
						dealer.release(deckBeam);
						dealer.show('idle');
					},
					SHUFFLE_MS + n * DEAL_GAP + FLY_MS
				);
				setTimeout(() => pickUp(hand, pickers), SHUFFLE_MS + n * DEAL_GAP + FLY_MS + 250);
				break;
			}
			case 'chips': {
				if (
					e.reason === 'win' &&
					e.from === 'pot' &&
					!quality.low &&
					stageEl &&
					deliver(e.to, e.chips)
				)
					break;
				if (e.reason === 'change') dealer.show('cash', 1.3);
				// Chips sound when they land, at the end of their flight.
				if (e.reason === 'win') play('pot', { volume: 0.8, delay: 60 });
				else if (e.reason === 'change') play('throw', { volume: 0.55, delay: FLY_MS - 40 });
				else play(e.reason === 'ante' ? 'throw' : 'bet', { volume: 0.7, delay: FLY_MS - 40 });
				const fromSpot = e.from === 'pot' ? POT_PILE : e.from === 'dealer' ? DECK : null;
				const toSpot = e.to === 'pot' ? POT_PILE : e.to === 'dealer' ? DECK : null;
				// Your own chips: thrown chips slide forward from where they lay; otherwise
				// they come out of (or go back into) your tray, never from a corner.
				if (me && e.from === me.userId && toSpot && stageEl) {
					const [bx, by, bk] = project(...(e.reason === 'bet' ? betSpot(e.from) : toSpot));
					const dest = toScreen([bx, by]);
					const thrown = committed && Date.now() - committed.at < 4000 ? committed.chips : null;
					committed = null;
					const land = arriving(e);
					const before = flights.length;
					if (thrown) {
						thrown.forEach((t, i) => {
							const [x, y, k] = project(t.u, t.v);
							flights.push({
								id: nextId++,
								kind: 'chip',
								d: t.d,
								from: toScreen([x, y]),
								to: dest,
								startScale: 0.75 * k * scale,
								endScale: 0.75 * bk * scale,
								slide: true,
								delay: i * 40,
								done: i === thrown.length - 1 ? land : undefined
							});
						});
					} else {
						chipList(e.chips)
							.slice(0, 5)
							.forEach((d, i) => {
								const r = trayChip(d);
								if (r)
									flights.push({
										id: nextId++,
										kind: 'chip',
										d,
										from: r,
										to: dest,
										startScale: TRAY_K,
										startSq: 1,
										endScale: 0.75 * bk * scale,
										delay: i * 60
									});
							});
						if (flights.length > before) flights.at(-1)!.done = land;
					}
					if (flights.length === before) land();
					break;
				}
				if (me && e.to === me.userId && stageEl) {
					toTray(
						fromSpot
							? toScreen(project(...fromSpot).slice(0, 2) as Pt)
							: toScreen(avatarAt(e.from)),
						e.chips
					);
					break;
				}
				const d =
					DENOMS[
						Math.max(
							0,
							e.chips.findLastIndex((n) => n > 0)
						)
					]!;
				const a: Pt = fromSpot ? (project(...fromSpot).slice(0, 2) as Pt) : avatarAt(e.from);
				const b: Pt = toSpot
					? (project(...(e.reason === 'bet' ? betSpot(e.from) : toSpot)).slice(0, 2) as Pt)
					: avatarAt(e.to);
				const n = Math.min(
					5,
					Math.max(
						1,
						e.chips.reduce((s, x) => s + x, 0)
					)
				);
				// change between the dealer and an opponent: the beam carries it
				if (e.reason === 'change' && !quality.low && stageEl) {
					const drop = slotMap.has(e.to) ? flat(...slotOfPlayer(e.to).stack) : b;
					carries.push({ id: nextId++, pick: a, drop, chip: d, delay: 0 });
					break;
				}
				const land = arriving(e);
				let flew = false;
				for (let i = 0; i < n; i++)
					flew = flyStage('chip', d, a, b, i * 60, i === n - 1 ? land : undefined) || flew;
				if (!flew) land();
				break;
			}
			case 'board':
				moves = Object.fromEntries(Object.entries(moves).filter(([, m]) => m.kind === 'fold'));
				break;
			case 'act':
				moves[e.userId] = {
					kind: e.allIn ? 'allIn' : (e.kind as Move['kind']),
					amount: e.amount ?? 0
				};
				if (e.allIn) {
					dealer.show('cash', 1.5);
					confetti(30);
					play('allIn', { volume: 0.8 });
					play('pot', { volume: 0.7, delay: 120 });
				} else if (e.kind === 'fold') {
					// (your flicked cards already made their sound)
					if (e.userId !== me?.userId || flungHand !== view.handNo) play('fold', { volume: 0.75 });
					toss(e.userId);
				} else if (e.kind === 'check') play('check', { volume: 0.8 });
				break;
			case 'win': {
				dealer.show('happy', 1.8);
				if (e.userId === me?.userId) play('win', { volume: 0.8, delay: 300 });
				const tier = effectTier(e);
				if (tier === 'takeover') confetti(180);
				else if (tier === 'moment') confetti(70);
				break;
			}
			case 'pocket':
				say(deckPt(), `${DEALER_NAME} pockets ${e.amount}`);
				break;
			case 'loan':
				say(avatarAt(e.userId), `+${e.amount} loan`);
				break;
			case 'bust':
				say(avatarAt(e.userId), 'BUST!');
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

	// ---- emotes -------------------------------------------------------------------------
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
	const recent = useQuery(api.social.recentEmotes, () => ({ roomId }));
	const bubbles = $derived((recent.data ?? []).filter((e) => now - e.at < 4_000));
	const myBubble = $derived(bubbles.findLast((b) => b.userId === me?.userId) ?? null);
	let heardEmote = 0;
	$effect(() => {
		const latest = Math.max(0, ...(recent.data ?? []).map((e) => e.at));
		if (heardEmote && latest > heardEmote) play('emote', { volume: 0.7 });
		heardEmote = Math.max(heardEmote || latest || 1, latest);
	});
	// A chime when it becomes your turn (once per turn).
	let chimed = -1;
	$effect(() => {
		if (view.toAct === me?.userId && view.turnNo !== chimed) {
			chimed = view.turnNo;
			play('turn', { volume: 0.8 });
		}
	});

	async function send(intent: Intent) {
		// Thrown chips stay on the felt until the server's bet event slides them in.
		await call(api.games.act, { roomId, turnNo: view.turnNo, intent: intent as never });
	}
	const sceneStyle = `perspective:${PERSPECTIVE}px;perspective-origin:${ORIGIN_X}px ${ORIGIN_Y}px;transform-origin:${TABLE_CENTRE[0]}px ${TABLE_CENTRE[1]}px;transform:scale(${TABLE_SCALE})`;
	const tableStyle = `top:${TABLE_TOP}px;width:${TW}px;height:${TH}px;margin:${-TH / 2}px 0 0 ${-TW / 2}px;transform:rotateX(${TILT_DEG}deg)`;
</script>

<div class="wrap" class:low-effects={quality.low} style:view-transition-name="felt">
	<div class="box" bind:clientWidth={boxW} bind:clientHeight={boxH}>
		<div
			class="stage"
			bind:this={stageEl}
			style:height="{stageH}px"
			style:transform="translate({offX}px, {offY}px) scale({scale})"
		>
			<div class="scene" style={sceneStyle}>
				<div class="tabletop" style={tableStyle}>
					<div class="rail"></div>
					<div class="velvet"></div>
					<div class="plane">
						<!-- deck: shuffled at the start of a hand (in the air, on the overlay; low effects: a riffle here) -->
						{#if shuffling && !quality.low}
							<!-- up in the beam -->
						{:else if shuffling}
							{#each [0, 1, 2] as i (i)}
								<div
									class="riffle l"
									style:left="{DECK[0]}px"
									style:top="{DECK[1]}px"
									style:--i={i}
								>
									<PCard card={null} w={40} />
								</div>
								<div
									class="riffle r"
									style:left="{DECK[0]}px"
									style:top="{DECK[1]}px"
									style:--i={i}
								>
									<PCard card={null} w={40} />
								</div>
							{/each}
						{:else}
							{#each [0, 1, 2] as i (i)}
								<PCard
									card={null}
									w={40}
									u={DECK[0] + i * 2}
									v={DECK[1] - i * 3}
									rot={i * 3}
									tag="deck"
								/>
							{/each}
						{/if}
						<!-- board -->
						{#each BOARD as [u, v], i (i)}
							{#if view.board[i] !== undefined && i < boardOut}
								{@const c = view.board[i]!}
								<PCard
									card={c}
									w={BOARD_W}
									{u}
									{v}
									enter={BOARD_IN + (i < 3 ? i * FLIP_GAP : 0)}
									from={[DECK[0] - u, DECK[1] - v]}
									win={cardState(c) === 'win'}
									lose={cardState(c) === 'lose'}
								/>
							{:else}
								<div class="slot" style:left="{u}px" style:top="{v}px"></div>
							{/if}
						{/each}
						<!-- pot -->
						{#if middle > 0 && !lineup.length}
							<div class="potnum" style:left="{POT_LABEL[0]}px" style:top="{POT_LABEL[1]}px">
								<span class="potval" bind:this={potEl}><Num value={middle} /></span>
							</div>
						{/if}
						{#each potPiles as p, i (i)}<ChipPile
								u={p.u}
								v={p.v}
								chips={p.chips}
								seed={i + 1}
							/>{/each}
						<!-- bets in front of each player -->
						{#each shownBets as b (b.userId)}
							<ChipPile
								u={b.at[0]}
								v={b.at[1]}
								chips={looksLike(b.amount).slice(0, 6)}
								seed={b.amount}
								size={b.userId === me?.userId ? 1 : BET_K * even(b.at)}
							/>
						{/each}
						<!-- each opponent's own chips, one column per denomination -->
						{#each others as p (p.userId)}
							{@const s = slotOfPlayer(p.userId)}
							{#each stackColumns(p.stack) as col, ci (col.d)}
								<ChipPile
									u={s.stack[0] + col.du}
									v={s.stack[1] + col.dv}
									chips={col.chips}
									size={0.54 * even(s.stack)}
									seed={ci + 3}
								/>
							{/each}
						{/each}
						<!-- opponents' cards -->
						{#each others as p (p.userId)}
							{#if p.inHand && !p.folded}
								{@const s = slotOfPlayer(p.userId)}
								{#if p.shown}
									{#each lineup.length ? [] : p.shown as c, i (c)}
										<PCard
											card={c}
											w={40}
											u={s.cards[0] + (i ? 14 : -14)}
											v={s.cards[1]}
											rot={s.rot / 3 + (i ? 6 : -6)}
											win={cardState(c) === 'win'}
											lose={cardState(c) === 'lose'}
										/>
									{/each}
								{:else if onFelt(p.userId)}
									<!-- just dealt: lying in front of them until they pick them up -->
									{#each feltPair(p.userId).slice(0, cardsShown(p.userId)) as c, i (i)}
										<PCard card={null} w={c.w} u={c.u} v={c.v} rot={c.rot} />
									{/each}
								{/if}
							{/if}
						{/each}
						<!-- chips you threw, and the raise preview -->
						{#each tossed as t (t.id)}<ChipPile u={t.u} v={t.v} chips={[t.d]} seed={t.id} />{/each}
						{#if preview}
							<ChipPile
								u={(STAGE_AREA.u0 + STAGE_AREA.u1) / 2}
								v={STAGE_AREA.v0 + 24}
								chips={looksLike(preview).slice(0, 8)}
								seed={7}
							/>
						{/if}
						<!-- your cards, just dealt (once picked up they're in your hand, below) -->
						{#if me && me.inHand && !me.folded && onFelt(me.userId)}
							{#each feltPair(me.userId).slice(0, cardsShown(me.userId)) as c, i (i)}
								<PCard card={null} w={c.w} u={c.u} v={c.v} rot={c.rot} />
							{/each}
						{/if}
					</div>
				</div>
			</div>

			<!-- flat overlay -->
			<div class="overlay">
				{#if shuffling && !quality.low}
					{@const [dx, dy, dk] = project(...DECK)}
					<ShuffleDeck
						at={[dx, dy]}
						size={40 * dk}
						lie={LIE}
						hover={[dx, dy + 46]}
						zoom={1.7}
						seconds={SHUFFLE_MOVES}
						count={6}
						onready={(d) => (shuffled = d)}
						onlook={(x) => dealer.look(dx + (x - dx) * 3)}
						ondone={() => (shuffled = null)}
					/>
				{/if}
				<BeamLayer {dealer} height={stageH} {scale} />
				<Tv {dealer} />
				<button
					class="poke"
					aria-label="Poke {DEALER_NAME}"
					style:left="{TV_PIVOT[0]}px"
					style:top="{TV_PIVOT[1] - 6}px"
					onclick={() => dealer.poke()}
				></button>
				{#each carries as c (c.id)}
					<Carry {dealer} {...c} ondone={() => (carries = carries.filter((x) => x.id !== c.id))} />
				{/each}
				{#each others as p (p.userId)}
					{#if p.stackValue > 0}
						{@const s = slotOfPlayer(p.userId)}
						{@const [x, y] = project(s.stack[0], s.stack[1] + 20)}
						<div class="stk" style:left="{x}px" style:top="{y}px"><Num value={p.stackValue} /></div>
					{/if}
				{/each}
				{#each shownBets as b (b.userId)}
					<!-- a single chip shows its own value -->
					{#if looksLike(b.amount).length > 1}
						{@const [x, y] = project(b.at[0], b.at[1] + 10)}
						<div class="amt" style:left="{x}px" style:top="{y}px"><Num value={b.amount} /></div>
					{/if}
				{/each}
				<!-- fire sits on its own layer: it blends with the table behind it -->
				{#each others.filter((p) => p.allIn && handLive) as p (p.userId)}
					{@const [ax, ay] = avatarAt(p.userId)}
					<div
						class="firepos"
						style:left="{ax}px"
						style:top="{ay - 15}px"
						in:fadeIn={{ duration: 400 }}
						out:fadeOut={{ duration: 400 }}
					>
						<Fire />
					</div>
				{/each}
				<!-- everyone else's cards, held behind their tile -->
				{#each others as p (p.userId)}
					{#if p.inHand && !p.folded && !p.shown && (handLive || view.phase === 'between') && holding(p.userId)}
						{@const [ax, ay] = avatarAt(p.userId)}
						<div
							class="held"
							class:act={view.toAct === p.userId}
							style:left="{ax}px"
							style:top="{ay}px"
						>
							{#each heldFan(sideOf(p.userId)) as c, i (i)}
								<div
									class="hc"
									style:width="{HELD_W}px"
									style:height="{HELD_W * 1.4}px"
									style:margin="{-HELD_W * 1.4}px 0 0 {-HELD_W / 2}px"
									style:transform="translate({c.x}px, {c.y}px) rotate({c.rot}deg)"
								>
									<PCard card={null} w={HELD_W} />
								</div>
							{/each}
						</div>
					{/if}
				{/each}
				{#each pickups as j (j.id)}
					<Pickup {...j} dealer={j.toss ? undefined : dealer} ondone={() => pickedUp(j)} />
				{/each}
				{#each others as p (p.userId)}
					{@const [ax, ay] = avatarAt(p.userId)}
					<SeatTile
						x={ax}
						y={ay}
						name={p.name}
						userId={p.userId}
						photo={avatars.get(p.userId) ?? null}
						stack={null}
						acting={view.toAct === p.userId}
						idle={view.toAct === p.userId && now - view.turnStartedAt > SKIP_WAIT_MS}
						folded={p.inHand && p.folded && handLive}
						away={p.status === 'sitting_out'}
						allIn={p.allIn && handLive}
						winner={winners.has(p.userId)}
						move={handLive ? (moves[p.userId] ?? null) : null}
						side={sideOf(p.userId)}
						onclick={() => onseat?.(p.userId)}
					/>
				{/each}
				<!-- your cards, in your hand: hold to peek -->
				{#if me && seat && seat.hole.length === 2 && me.inHand && !me.folded && holding(me.userId)}
					<div
						class="mine"
						class:peek={peeking}
						class:shown={!!myShown}
						class:lined={lineup.some((h) => h.userId === me?.userId)}
						class:dragging
						class:flung
						style:translate="{flingAt[0]}px {flingAt[1]}px"
						style:left="{HAND[0]}px"
						style:top="{HAND[1]}px"
					>
						{#each seat.hole as c, i (c)}
							{@const f = HAND_FAN[i]!}
							<div
								class="hold"
								style:width="{HAND_W}px"
								style:height="{HAND_W * 1.4}px"
								style:margin="{-HAND_W * 1.4}px 0 0 {-HAND_W / 2}px"
								style:transform="translate({f.x}px, {f.y}px) rotate({f.rot}deg)"
							>
								<div class="c">
									<div class="side back"><PCard card={null} w={HAND_W} /></div>
									<div class="side front">
										<PCard
											card={c}
											w={HAND_W}
											win={cardState(c) === 'win'}
											lose={cardState(c) === 'lose'}
										/>
									</div>
								</div>
							</div>
						{/each}
					</div>
				{/if}
				{#if buttonHolder}
					{@const mine = buttonHolder.userId === me?.userId}
					{@const [bx, by] = mine ? HAND : avatarAt(buttonHolder.userId)}
					<!-- on the button holder's tile, on the side towards the table (left of your hand) -->
					<div
						class="dealerbtn"
						style:transform="translate({mine ? bx - 94 : bx - sideOf(buttonHolder.userId) * 30}px, {mine
							? by - 26
							: by - 36}px)"
					>
						D
					</div>
				{/if}
				{#each bubbles.filter((b) => b.userId !== me?.userId) as b (b.id)}
					{@const [x, y] = avatarAt(b.userId)}
					<div class="bubble" style:left="{x + 30}px" style:top="{y - 50}px" in:popIn out:driftOut>
						{EMOJI[b.emote] ?? ''}
					</div>
				{/each}
				{#if lineup.length && hiddenHand !== result?.handNo}
					<!-- showdown: the table dims and the result sits on its own panel; a tap anywhere votes to skip -->
					<button
						class="hush"
						aria-label={canSkip ? 'Skip to the next hand' : 'Hide the showdown'}
						onclick={skipWait}
						in:fadeIn
						out:fadeOut
					></button>
					<div
						class="lineup"
						class:roomy={lineup.length <= 6}
						style:left="{TABLE_CENTRE[0]}px"
						style:top="{TABLE_CENTRE[1]}px"
						in:popIn={{ start: 0.7 }}
						out:popOut
					>
						<div class="sdboard">
							{#each view.board as c (c)}
								<PCard
									card={c}
									w={lineup.length <= 6 ? 50 : 44}
									win={best.has(c)}
									lose={!best.has(c)}
								/>
							{/each}
						</div>
						<div class="hands">
							{#each lineup as h, i (h.userId)}
								<div class="hand" class:won={h.won > 0} style:--i={i}>
									<div class="pair">
										{#each h.cards as c (c)}
											<PCard card={c} w={42} win={best.has(c) && h.won > 0} />
										{/each}
									</div>
									<b class="who">{h.name}</b>
									<small class="what">{h.hand}</small>
									{#if h.won > 0}<span class="takes">+{h.won}</span>{/if}
								</div>
							{/each}
						</div>
						{#key resultAt}
							<div
								class="next"
								style:--ms="{nextHandDelay(result) - 400}ms"
								aria-label="Next hand soon"
							></div>
						{/key}
						{#if canSkip}
							<div class="skips">
								<span class="votes" aria-label="Who has skipped">
									{#each voters as p (p.userId)}
										{@const done = skippers.has(p.userId) || (p.userId === me?.userId && iSkipped)}
										<span class="voter" class:done>
											<Avatar
												name={p.name}
												userId={p.userId}
												photo={avatars.get(p.userId) ?? null}
												size={30}
											/>
											{#if done}<i in:popIn>✓</i>{/if}
										</span>
									{/each}
								</span>
								<small>{iSkipped ? 'Waiting for the others' : 'Tap to skip'}</small>
							</div>
						{/if}
					</div>
				{/if}
				{#each labels as l (l.id)}
					<div
						class="label"
						style:left="{l.at[0]}px"
						style:top="{l.at[1] - 44}px"
						in:popIn
						out:driftOut
					>
						{l.text}
					</div>
				{/each}
				<!-- hit areas: chips you threw (tap to take back) and your cards (hold to peek) -->
				{#each tossed as t (t.id)}
					{@const [x, y] = project(t.u, t.v)}
					<button
						class="hit"
						aria-label="Take back a {t.d}"
						style:left="{x - 22}px"
						style:top="{y - 22}px"
						onclick={() => takeBack(t)}
					></button>
				{/each}
				{#if me && seat?.hole.length === 2 && me.inHand && !me.folded}
					<div
						class="peekzone"
						role="button"
						tabindex="-1"
						aria-label="Hold to see your cards"
						style:left="{myX - 72}px"
						style:top="{myY - 86}px"
						onpointerdown={cardsDown}
						onpointermove={cardsMove}
						onpointerup={cardsUp}
						onpointercancel={cardsUp}
						oncontextmenu={(e) => e.preventDefault()}
					></div>
				{/if}
			</div>
		</div>
	</div>

	{#if me}
		<Dock
			{view}
			{seat}
			{me}
			photo={avatars.get(me.userId) ?? null}
			{staged}
			{peeking}
			onthrow={throwChip}
			onclear={() => (tossed = [])}
			onpreview={(a) => (preview = a && a > 0 ? a : null)}
			{send}
			onemote={(emote) => call(api.social.emote, { roomId, emote })}
			emote={myBubble ? { id: String(myBubble.id), char: EMOJI[myBubble.emote] ?? '' } : null}
		/>
	{/if}
</div>

<div class="privacy" class:on={peeking} style:--px="{peekAt[0]}px" style:--py="{peekAt[1]}px"></div>

<div class="flights">
	{#each flights as f (f.id)}
		<div class="fly" style:left="{f.from[0]}px" style:top="{f.from[1]}px" use:flight={f}>
			{#if f.kind === 'card'}<PCard card={null} w={34} />{:else}<span
					class="flychip"
					style:--c={CHIP_COLOR[f.d]}
				>
					{f.d}
				</span>{/if}
		</div>
	{/each}
</div>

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
		min-height: 0;
	}
	.stage {
		position: absolute;
		left: 0;
		top: 0;
		width: 412px;
		height: 650px;
		transform-origin: 0 0;
	}
	.scene {
		position: absolute;
		inset: 0;
	}
	.tabletop {
		position: absolute;
		left: 50%;
		transform-style: preserve-3d;
	}
	.rail {
		position: absolute;
		inset: -24px;
		border-radius: 184px;
		background:
			linear-gradient(
				180deg,
				rgba(255, 226, 180, 0.22),
				rgba(255, 226, 180, 0) 22%,
				rgba(0, 0, 0, 0) 70%,
				rgba(0, 0, 0, 0.35)
			),
			url(/art/wood.webp) center / 300px 300px;
		box-shadow:
			0 40px 70px rgba(0, 0, 0, 0.75),
			0 0 0 2px #12040a,
			inset 0 3px 0 rgba(255, 217, 138, 0.55),
			inset 0 -10px 18px rgba(0, 0, 0, 0.5);
	}
	.rail::before {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: 184px;
		box-shadow:
			inset 0 0 0 1.5px rgba(255, 220, 170, 0.35),
			inset 0 0 0 23.5px rgba(20, 8, 0, 0.5);
	}
	.velvet {
		position: absolute;
		inset: 0;
		border-radius: 160px;
		background: url(/art/felt.webp) center / 100% 100%;
		box-shadow:
			inset 0 0 0 2px #0a2a1a,
			inset 0 0 36px rgba(0, 0, 0, 0.65);
	}
	.plane {
		position: absolute;
		inset: 0;
		transform-style: preserve-3d;
	}
	.riffle {
		position: absolute;
		width: 40px;
		margin: -28px 0 0 -20px;
		animation: riffle-l 0.475s ease-in-out 2;
		animation-delay: calc(var(--i) * 30ms);
	}
	.riffle.r {
		animation-name: riffle-r;
	}
	@keyframes riffle-l {
		0% {
			transform: translate(0, calc(var(--i) * -3px));
		}
		35%,
		55% {
			transform: translate(-26px, calc(var(--i) * -2px + 4px)) rotate(-12deg);
		}
		100% {
			transform: translate(0, calc(var(--i) * -3px));
		}
	}
	@keyframes riffle-r {
		0% {
			transform: translate(0, calc(var(--i) * -3px - 1px));
		}
		35%,
		55% {
			transform: translate(26px, calc(var(--i) * -2px + 4px)) rotate(12deg);
		}
		100% {
			transform: translate(0, calc(var(--i) * -3px - 1px));
		}
	}
	.slot {
		position: absolute;
		width: 50px;
		height: 70px;
		border-radius: 7px;
		transform: translate(-50%, -50%);
		border: 2px dashed rgba(255, 230, 160, 0.28);
		background: rgba(0, 0, 0, 0.14);
	}
	.potval {
		display: inline-block;
	}
	.potnum {
		position: absolute;
		transform: translate(-50%, -50%);
		color: #ffd76a;
		font: 60px/1 var(--font-chunky);
		letter-spacing: 2px;
		white-space: nowrap;
		text-shadow:
			0 0 10px rgba(255, 200, 80, 0.75),
			0 0 26px rgba(255, 170, 40, 0.45),
			0 3px 0 rgba(90, 50, 0, 0.5);
	}
	/* Your hand. Peeking lifts the cards, then flips them; letting go flips
	   them back, then lowers them. */
	.mine {
		position: absolute;
		width: 0;
		height: 0;
		z-index: 3;
		/* the peek zone below takes the touches */
		pointer-events: none !important;
		/* letting go: the cards turn face down at once, then settle */
		transition:
			transform 0.14s ease-out 0.08s,
			opacity 0.3s,
			translate 0.3s cubic-bezier(0.3, 1.4, 0.5, 1);
	}
	/* dragged up by your finger, or thrown onto the felt to fold */
	.mine.dragging {
		transition: none;
	}
	.mine.flung {
		opacity: 0;
		transition:
			translate 0.28s cubic-bezier(0.3, 0.6, 0.5, 1),
			opacity 0.2s ease-in 0.12s;
	}
	/* your hand is in the showdown lineup; don't show it twice */
	.mine.lined {
		opacity: 0;
	}
	.mine.peek {
		transform: translateY(-30px);
		transition: transform 0.12s ease-out;
	}
	.hold {
		position: absolute;
		left: 0;
		top: 0;
		transform-origin: 50% 100%;
		perspective: 500px;
		filter: drop-shadow(0 6px 8px rgba(0, 0, 0, 0.5));
	}
	.mine .c {
		position: absolute;
		inset: 0;
		transform-style: preserve-3d;
		/* quick both ways, so a neighbour can't read the cards mid-turn */
		transition: transform 0.12s cubic-bezier(0.4, 0, 0.6, 1);
	}
	.peek .c {
		transition-duration: 0.16s;
		transition-delay: 0.03s;
	}
	.mine .side {
		position: absolute;
		inset: 0;
		backface-visibility: hidden;
	}
	.mine .front {
		transform: rotateY(180deg);
	}
	.peek .c,
	.shown .c {
		transform: rotateY(180deg);
	}
	.peek .front {
		filter: brightness(0.9) sepia(0.12);
	}
	/* an opponent's pair, peeking over the top of their tile */
	.held {
		position: absolute;
		width: 0;
		height: 0;
		pointer-events: none !important;
		transition: transform 0.25s cubic-bezier(0.3, 1.4, 0.5, 1);
	}
	/* the acting player's tile grows upwards; their cards rise with it */
	.held.act {
		transform: translateY(-12px);
	}
	.hc {
		position: absolute;
		left: 0;
		top: 0;
		transform-origin: 50% 100%;
		filter: drop-shadow(0 3px 3px rgba(0, 0, 0, 0.45));
	}
	/* covers the whole screen, with a clear pool around your cards */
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
	/* a tap on the TV makes it react */
	.poke {
		position: absolute;
		width: 96px;
		height: 86px;
		margin: -43px 0 0 -48px;
		border: 0;
		padding: 0;
		background: none;
		border-radius: 22px;
		cursor: pointer;
	}
	.overlay {
		position: absolute;
		inset: 0;
		pointer-events: none;
	}
	.overlay > :global(*) {
		pointer-events: auto;
	}
	/* a player's chip count, at the base of their stack */
	.stk {
		position: absolute;
		transform: translate(-50%, 0);
		padding: 0 6px;
		border-radius: 7px;
		background: rgba(22, 8, 24, 0.82);
		color: #ffcf4a;
		font: 12px/16px var(--font-chunky);
		pointer-events: none !important;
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
		pointer-events: none !important;
	}
	/* moves round the table by sliding from seat to seat */
	.dealerbtn {
		position: absolute;
		left: -11px;
		top: -11px;
		transition: transform 0.6s cubic-bezier(0.3, 1.2, 0.5, 1);
		width: 22px;
		height: 22px;
		border-radius: 50%;
		background: #fff;
		color: #1a0f14;
		font: 13px/22px var(--font-chunky);
		text-align: center;
		box-shadow: 0 3px 0 #b6a789;
		pointer-events: none !important;
	}
	.bubble {
		position: absolute;
		padding: 4px 8px;
		border-radius: 14px;
		background: #fff;
		font-size: 24px;
		line-height: 1;
		box-shadow: 0 3px 0 rgba(0, 0, 0, 0.3);
		transform: rotate(-5deg);
		pointer-events: none !important;
	}
	.bubble::after {
		content: '';
		position: absolute;
		left: 10px;
		bottom: -7px;
		border: 7px solid transparent;
		border-top-color: #fff;
		border-bottom: 0;
	}
	/* showdown: the shown hands laid out under the board */
	/* far bigger than the stage, so it reaches every edge of a wide screen */
	.hush {
		position: absolute;
		inset: -2000px;
		border: 0;
		background: radial-gradient(
			ellipse 300px 360px at 50% calc(50% + 10px),
			rgba(14, 5, 20, 0.55),
			rgba(14, 5, 20, 0.8)
		);
	}
	.skips {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 6px;
		margin-top: -2px;
	}
	.votes {
		display: flex;
		gap: 7px;
	}
	.voter {
		position: relative;
		opacity: 0.45;
		transition: opacity 0.2s;
	}
	.voter.done {
		opacity: 1;
	}
	.voter i {
		position: absolute;
		right: -5px;
		bottom: -5px;
		width: 17px;
		height: 17px;
		border-radius: 50%;
		background: #3ddc84;
		color: #062012;
		font: 900 11px/17px var(--font-body);
		font-style: normal;
		text-align: center;
	}
	.skips small {
		font: 800 12px/1 var(--font-body);
		color: rgba(255, 255, 255, 0.6);
		letter-spacing: 0.3px;
	}
	.lineup {
		position: absolute;
		width: 348px;
		transform: translate(-50%, -50%);
		padding: 16px 12px 14px;
		border-radius: 26px;
		background: rgba(26, 10, 32, 0.94);
		box-shadow: 0 14px 40px rgba(0, 0, 0, 0.55);
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 12px;
		pointer-events: none !important;
	}
	.sdboard {
		display: flex;
		gap: 6px;
	}
	.hands {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 8px;
	}
	.hand {
		position: relative;
		width: 102px;
		padding: 9px 5px 8px;
		border-radius: 16px;
		display: flex;
		flex-direction: column;
		align-items: center;
		background: rgba(255, 255, 255, 0.06);
		animation: deal-in 0.4s cubic-bezier(0.2, 1.3, 0.4, 1) calc(var(--i) * 0.12s) backwards;
	}
	/* up to six hands there's room to spare: spread out */
	.lineup.roomy {
		padding: 22px 14px 18px;
		gap: 22px;
	}
	.roomy .sdboard {
		gap: 7px;
	}
	.roomy .hands {
		gap: 14px 10px;
	}
	.roomy .hand {
		padding: 13px 5px 11px;
	}
	.roomy .pair {
		margin-bottom: 8px;
	}
	.roomy .who {
		font-size: 17px;
	}
	.roomy .what {
		font-size: 13px;
		margin-top: 2px;
	}
	.roomy .skips {
		gap: 9px;
	}
	.hand.won {
		background: linear-gradient(rgba(120, 80, 0, 0.92), rgba(70, 40, 0, 0.92));
		box-shadow:
			0 0 0 2px #ffcf4a,
			0 0 22px 4px rgba(255, 200, 60, 0.4);
	}
	.pair {
		display: flex;
		margin-bottom: 4px;
	}
	.pair :global(.card + .card) {
		margin-left: -10px;
		transform: rotate(6deg) translateY(1px);
	}
	.pair :global(.card:first-child) {
		transform: rotate(-4deg);
	}
	.who {
		max-width: 96px;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font: 16px/1.15 var(--font-chunky);
		letter-spacing: 0.3px;
		color: #fff;
	}
	.what {
		max-width: 98px;
		text-align: center;
		font: 800 12px/1.2 var(--font-body);
		color: rgba(255, 255, 255, 0.7);
	}
	.won .what {
		color: #ffe39a;
	}
	.takes {
		position: absolute;
		top: -9px;
		right: -6px;
		padding: 2px 8px;
		border-radius: 999px;
		font: 16px/1.15 var(--font-chunky);
		color: #3a1d00;
		background: linear-gradient(#ffe066, #ffb21e);
		box-shadow: 0 2px 0 #a8650a;
		transform: rotate(6deg);
	}
	/* time left until the next deal */
	.next {
		width: 160px;
		height: 4px;
		border-radius: 2px;
		background: rgba(255, 255, 255, 0.5);
		transform-origin: left;
		animation: drain var(--ms) linear forwards;
		opacity: 0.6;
	}
	@keyframes drain {
		to {
			transform: scaleX(0);
		}
	}
	@keyframes deal-in {
		from {
			opacity: 0;
			transform: translateY(-14px) scale(0.85);
		}
	}
	.label {
		position: absolute;
		transform: translate(-50%, 0);
		padding: 3px 10px;
		border-radius: 999px;
		background: rgba(22, 8, 24, 0.9);
		color: #ffcf4a;
		font: 14px var(--font-chunky);
		white-space: nowrap;
		pointer-events: none !important;
	}
	.firepos {
		position: absolute;
		width: 0;
		height: 0;
		pointer-events: none !important;
	}
	.hit {
		position: absolute;
		width: 44px;
		height: 40px;
		background: none;
		border: 0;
		padding: 0;
	}
	.peekzone {
		position: absolute;
		outline: none;
		-webkit-tap-highlight-color: transparent;
		width: 132px;
		height: 120px;
		touch-action: none;
		-webkit-touch-callout: none;
		user-select: none;
	}
	.flights {
		position: fixed;
		inset: 0;
		pointer-events: none;
		z-index: 60;
	}
	.fly {
		position: absolute;
	}
	.flychip {
		display: grid;
		place-items: center;
		width: 40px;
		height: 40px;
		border-radius: 50%;
		background: var(--c);
		color: #fff;
		font: 13px var(--font-chunky);
		box-shadow: 0 3px 0 rgba(0, 0, 0, 0.45);
		position: relative;
	}
	.flychip::before {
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
</style>
