<script lang="ts">
	import { goto } from '$app/navigation';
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
		DEALER_NAME,
		describeShowdown,
		rankShowdown
	} from '#lib/rules/client.ts';
	import BeamLayer from './table/BeamLayer.svelte';
	import Bait from './table/Bait.svelte';
	import Carry from './table/Carry.svelte';
	import ChipPile from './table/ChipPile.svelte';
	import { chipList, CHIP_COLOR, looksLike, pilesAround, seeded, without } from './table/chips';
	import { Dealer, TAUNTS, TV_PIVOT, type Taunt } from './table/dealer.svelte';
	import Dock from './table/Dock.svelte';
	import { EMOJI } from './table/emotes';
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
	import Num from './kit/Num.svelte';
	import { driftOut, fadeIn, fadeOut, popIn, popOut } from './motion';
	import Pickup, { type Lying } from './table/Pickup.svelte';
	import ShuffleDeck, { RISE_S, SETTLE_S } from './table/ShuffleDeck.svelte';
	import SeatTile, { type Move } from './table/SeatTile.svelte';
	import Tv from './table/Tv.svelte';
	import Avatar from './table/Avatar.svelte';
	import Showdown, { type ShowdownAction } from './table/Showdown.svelte';
	import { countdown } from './table/faces';
	import Icon from './kit/Icon.svelte';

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
		width?: number;
	} = $props();

	const me = $derived(view.players.find((p) => p.userId === meId && p.seat !== null) ?? null);
	const mySeat = $derived(me?.seat ?? null);
	const others = $derived(view.players.filter((p) => p.seat !== null && p.userId !== me?.userId));
	const handLive = $derived(view.phase !== 'between' && view.phase !== 'ended');
	// all in: the felt turns red, the lights go down, everyone leans toward the player
	let shover = $state<string | null>(null);
	let jolted = $state(false);
	const allInIds = $derived(
		handLive
			? view.players.filter((p) => p.seat !== null && p.allIn && !p.folded).map((p) => p.userId)
			: []
	);
	const star = $derived(shover && allInIds.includes(shover) ? shover : (allInIds.at(-1) ?? null));

	let now = $state(Date.now());
	$effect(() => {
		const t = setInterval(() => (now = Date.now()), 1000);
		return () => clearInterval(t);
	});

	let boxW = $state(STAGE_W);
	let boxH = $state(STAGE_H);
	const stageH = $derived(me ? STAGE_H : STAGE_H + 64);
	const scale = $derived(Math.min(boxW / STAGE_W, boxH / stageH));
	const offX = $derived((boxW - STAGE_W * scale) / 2);
	const offY = $derived(boxH - stageH * scale);
	$effect(() => {
		width = STAGE_W * scale;
	});
	let stageEl = $state<HTMLElement>();
	function toScreen([x, y]: Pt): Pt {
		const r = stageEl!.getBoundingClientRect();
		return [r.left + x * scale, r.top + y * scale];
	}

	let myFace = $state<HTMLElement>();
	let myAvatar = $state<Pt>([36, STAGE_H + 60]);
	/** Where the dock starts, on the stage: anything said about you floats above it. */
	let dockTop = $state(STAGE_H);
	$effect(() => {
		void [boxW, boxH];
		const frame = requestAnimationFrame(() => {
			if (!myFace || !stageEl) return;
			const a = myFace.getBoundingClientRect();
			const r = stageEl.getBoundingClientRect();
			myAvatar = [(a.left + a.width / 2 - r.left) / scale, (a.top + a.height / 2 - r.top) / scale];
			const d = myFace.closest('.dock')?.getBoundingClientRect();
			if (d) dockTop = (d.top - r.top) / scale;
		});
		return () => cancelAnimationFrame(frame);
	});
	function avatarAt(userId: string): Pt {
		if (userId === me?.userId) return myAvatar;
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
	function leanOf(userId: string) {
		if (!star || userId === star) return null;
		const [ax, ay] = avatarAt(userId);
		const [tx, ty] = avatarAt(star);
		const d = Math.hypot(tx - ax, ty - ay) || 1;
		const ux = (tx - ax) / d;
		const r = Math.abs(ux) < 0.15 ? 0 : Math.sign(ux) * Math.max(5, 9 * Math.abs(ux));
		// never down: the tile would cover its own name
		return { x: ux * 8, y: Math.min(0, ((ty - ay) / d) * 7), r };
	}
	const even = (p: Pt) => 1 / project(...p)[2];
	function stackColumns(stack: Chips) {
		const cols = DENOMS.map((d, i) => ({ d, n: Math.min(stack[i]!, 8) })).filter((c) => c.n > 0);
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

	const streetBets = $derived(view.players.reduce((a, p) => a + p.streetBet, 0));
	const bets = $derived(
		view.players
			.filter((p) => p.streetBet > 0 && p.seat !== null)
			.map((p) => ({ userId: p.userId, amount: p.streetBet, at: betSpot(p.userId) }))
	);
	let held = $state<{ key: number; userId: string; amount: number; at: Pt }[]>([]);
	let inbound = $state(0);
	let potHold = $state<number | null>(null);
	const middle = $derived(Math.max(0, (potHold ?? view.potValue - streetBets) - inbound));
	const potChips = $derived(
		(potHold === null ? without(view.pot, view.potValue - middle) : null) ?? looksLike(middle)
	);
	const potPiles = $derived(pilesAround(potChips, POT_PILE, view.handNo));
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
	let landing = $state<Record<string, number>>({});
	const shownBets = $derived([
		...bets
			.map((b) => ({ ...b, amount: b.amount - (landing[b.userId] ?? 0) }))
			.filter((b) => b.amount > 0),
		...held.filter((h) => !bets.some((b) => b.userId === h.userId))
	]);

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
	const lineup = $derived.by(() => {
		if (!result || result.uncontested) return [];
		const won = new Map(result.winners.map((w) => [w.userId, w.amount]));
		const shown = result.revealed.map((r) => ({
			r,
			p: view.players.find((x) => x.userId === r.userId)
		}));
		const full = shown.filter(({ p }) => p?.shownBest);
		const bests = full.map(({ p }) => p!.shownBest!);
		const named = new Map(describeShowdown(bests).map((n, i) => [full[i]!.r.userId, n]));
		const places = new Map(rankShowdown(bests).map((n, i) => [full[i]!.r.userId, n]));
		return shown
			.map(({ r, p }) => ({
				userId: r.userId,
				name: r.userId === me?.userId ? 'You' : (p?.name ?? ''),
				photo: avatars.get(r.userId) ?? null,
				cards: r.cards,
				hand: named.get(r.userId) ?? p?.shownName ?? '',
				won: won.get(r.userId) ?? 0,
				place: places.get(r.userId) ?? full.length + 1,
				me: r.userId === me?.userId
			}))
			.sort((a, b) => a.place - b.place || b.won - a.won);
	});
	let hiddenHand = $state(-1);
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
	const showdownAction: ShowdownAction = $derived(canSkip ? (iSkipped ? 'ready' : 'next') : 'hide');
	function showdownGo() {
		if (!result) return;
		if (showdownAction === 'hide') hiddenHand = result.handNo;
		else skipWait();
	}
	/** Telly's loan offer before the next hand: the lights drop and he dangles chips at the broke. */
	const offer = $derived(view.phase === 'between' ? view.offer : null);
	const offeredMe = $derived(!!me && !!offer?.userIds.includes(me.userId));
	const tempted = $derived(offer ? (offeredMe ? me!.userId : offer.userIds[0]!) : null);
	async function leave() {
		await call(api.rooms.leaveRoom, { roomId });
		goto('/');
	}
	let resultAt = $state(0);
	let resultHand = -1;
	$effect(() => {
		const h = result?.handNo;
		if (h !== undefined && h !== resultHand) {
			resultHand = h;
			resultAt = Date.now();
		}
	});
	/** Back at the table after SEE TABLE: Telly counts down to the deal, ready seats get a tick. */
	const waiting = $derived(!!result && lineup.length > 0 && hiddenHand === result.handNo && !offer);
	$effect(() => {
		if (!waiting || !result) return;
		const total = nextHandDelay(result) - 400;
		const end = resultAt + total;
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

	let peeking = $state(false);
	let peekAt = $state<Pt>([0, 0]);
	const [myX, myY] = HAND;

	const FLICK_KEY = 'shuffle:flick-fold';
	let knowsFlick = $state(
		(() => {
			try {
				return localStorage.getItem(FLICK_KEY) === '1';
			} catch {
				return false;
			}
		})()
	);
	let fling: { y0: number; t0: number; peek: ReturnType<typeof setTimeout> } | null = null;
	let flingAt = $state<Pt>([0, 0]);
	let dragging = $state(false);
	let flung = $state(false);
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
			knowsFlick = true;
			try {
				localStorage.setItem(FLICK_KEY, '1');
			} catch {
				/* private mode: the hint just comes back */
			}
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

	interface Tossed {
		id: number;
		d: number;
		u: number;
		v: number;
	}
	let tossed = $state<Tossed[]>([]);
	let tossRound = 0;
	let flying = $state<Tossed[]>([]);
	const clearTossed = () => {
		tossed = [];
		flying = [];
		tossRound++;
	};
	let committed: { at: number; chips: Tossed[] } | null = null;
	let nextId = 1;
	$effect(() => {
		void view.turnNo;
		untrack(() => {
			if (tossed.length) committed = { at: Date.now(), chips: tossed };
			clearTossed();
		});
	});
	let landRnd = seeded(11);
	function landingSpot(): Pt {
		const { u0, u1, v0, v1 } = STAGE_AREA;
		for (let i = 0; i < 40; i++) {
			const u = u0 + landRnd() * (u1 - u0);
			const v = v0 + landRnd() * (v1 - v0);
			if ([...tossed, ...flying].every((t) => Math.hypot(t.u - u, (t.v - v) * 0.8) > 24))
				return [u, v];
		}
		return [u0 + landRnd() * (u1 - u0), v0 + landRnd() * (v1 - v0)];
	}
	function throwChip(d: number, from: DOMRect) {
		play('throw', { volume: 0.7, delayMs: FLY_MS - 40 });
		const [u, v] = landingSpot();
		const id = nextId++;
		const round = tossRound;
		const chip = { id, d, u, v };
		flying.push(chip);
		const [x, y, k] = project(u, v);
		const [sx, sy] = toScreen([x, y]);
		flyFlat(
			d,
			[from.left + from.width / 2, from.top + from.height / 2],
			[sx, sy + settling()],
			from.width / 40,
			0.75 * k * scale,
			() => {
				if (round !== tossRound) return;
				flying = flying.filter((f) => f.id !== id);
				tossed.push(chip);
			}
		);
	}
	function myStack(): Pt | null {
		const r = myFace?.getBoundingClientRect();
		return r ? [r.left + r.width / 2, r.top + r.height / 2] : null;
	}

	let lift = $state(0);
	let lifted = { by: 0, at: 0 };
	const settling = () => (performance.now() - lifted.at < 500 ? lifted.by : 0);
	function onsheet(sheet: HTMLElement | null) {
		if (!sheet || offeredMe) {
			if (lift) lifted = { by: lift, at: performance.now() };
			lift = 0;
			return;
		}
		const dock = sheet.closest('.dock')?.getBoundingClientRect();
		const cards = [...document.querySelectorAll<HTMLElement>('.mine .hold')].map((c) =>
			c.getBoundingClientRect()
		);
		if (!dock) return;
		const sheetTop = dock.bottom - sheet.offsetHeight;
		const want = cards.length
			? Math.min(...cards.map((c) => c.top)) +
				Math.max(...cards.map((c) => c.height)) * 0.5 -
				sheetTop
			: sheetTop < dock.top
				? dock.top - sheetTop
				: 0;
		const board = [...document.querySelectorAll<HTMLElement>('.wrap .slot, .wrap .card.placed')]
			.map((c) => c.getBoundingClientRect().top)
			.filter((t) => t > 0);
		const bar = document.querySelector('header.top')?.getBoundingClientRect().bottom ?? 0;
		const room = board.length ? Math.min(...board) - bar - 6 : 320;
		lift = Math.round(Math.max(0, Math.min(320, room, want)));
	}

	interface Flight {
		id: number;
		kind: 'chip' | 'card';
		d: number;
		from: Pt;
		to: Pt;
		startScale?: number;
		endScale: number;
		startSq?: number;
		endSq?: number;
		delay: number;
		rot?: number;
		slide?: boolean;
		done?: () => void;
	}
	let flights = $state<Flight[]>([]);
	const FLY_MS = quality.low ? 180 : 360;
	const DEAL_FLY_MS = quality.low ? 180 : 420;
	const MINE_K = 0.6;
	const BET_K = 0.7;
	const LIE = 0.72;
	const FLIP_GAP = 200;
	const BOARD_IN = 160;
	const SHUFFLE_MOVES = 1.3;
	const SHUFFLE_MS = quality.low ? 300 : (RISE_S + SHUFFLE_MOVES + SETTLE_S) * 1000;
	const DEAL_GAP = quality.low ? 60 : 110;
	let shuffling = $state(false);
	let shuffled: { aim: () => Pt; cards: () => Element[] } | null = null;
	const deckCards = () => stageEl?.querySelectorAll('[data-tag="deck"]') ?? [];
	const dealer = new Dealer(() => quality.low);
	const STALL_MS = 15_000;
	onMount(() => dealer.start());
	const BACKS = ['#2a3f9a', '#16225a', '#fff6e6', '#ffcf4a'];
	const stalled = $derived(!!view.toAct && handLive && now - view.turnStartedAt > STALL_MS);
	$effect(() => dealer.doze(stalled));
	onMount(() => () => dealer.doze(false));
	$effect(() => {
		const who = view.toAct;
		untrack(() => {
			if (dealer.busy) return;
			if (!who) dealer.rest();
			else dealer.look(who === me?.userId ? HAND[0] : avatarAt(who)[0]);
		});
	});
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
	let lastBets = new Map<string, { amount: number; at: Pt }>();
	let lastHand = -1;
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
				if (to === me?.userId) toMe(toScreen(dest), chips);
			}
		});
		return true;
	}
	let dealing = $state<{
		hand: number;
		landed: Record<string, number>;
		picked: Record<string, boolean>;
		held: Record<string, boolean>;
	} | null>(null);
	const dealingNow = $derived(dealing !== null && dealing.hand === view.handNo);
	const cardsShown = (userId: string) => (dealingNow ? (dealing!.landed[userId] ?? 0) : 2);
	const onFelt = (userId: string) => dealingNow && !dealing!.picked[userId];
	const holding = (userId: string) => !dealingNow || !!dealing!.held[userId];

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
	const sideOf = (userId: string): -1 | 1 => (avatarAt(userId)[0] < STAGE_W / 2 ? -1 : 1);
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
	function handOf(userId: string) {
		return userId === me?.userId
			? { anchor: HAND, to: HAND_FAN, w: HAND_W }
			: { anchor: avatarAt(userId), to: heldFan(sideOf(userId)), w: HELD_W };
	}
	function lying(userId: string, anchor: Pt, w: number): [Lying, Lying] {
		const [a, b] = feltPair(userId).map((c) => {
			const [x, y, k] = project(c.u, c.v);
			const sx = (c.w * k) / w;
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
	function toss(userId: string, then?: () => void) {
		if (!holding(userId) || (userId !== me?.userId && !slotMap.has(userId))) {
			if (then) gsap.delayedCall(0.4, then);
			return;
		}
		if (userId === me?.userId && flungHand === view.handNo) {
			muck(userId, then);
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
		muck(userId, then);
	}
	function muck(userId: string, then?: () => void) {
		if (quality.low) {
			if (then) gsap.delayedCall(0.4, then);
			return;
		}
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
					then?.();
				});
			});
		});
	}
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
			startSq: LIE,
			endSq: LIE,
			delay: 0,
			done
		});
	}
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
	function toMe(src: Pt, chips: Chips, startScale = 0.75 * scale) {
		const r = myStack();
		if (!r) return;
		chipList(chips)
			.slice(0, 5)
			.forEach((d, i) =>
				flights.push({
					id: nextId++,
					kind: 'chip',
					d,
					from: src,
					to: r,
					startScale,
					endScale: MINE_K,
					endSq: 1,
					delay: i * 60
				})
			);
	}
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
		setTimeout(done, 2500);
		return done;
	}

	let labels = $state<{ id: number; text: string; at: Pt }[]>([]);
	/** A label over a player; yours sits just above the dock, which would cover it. */
	function labelAt(userId: string): Pt {
		if (userId !== me?.userId) return avatarAt(userId);
		return [Math.max(myAvatar[0], 64), dockTop + 14];
	}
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

	let boardSeen = 0;
	const FACE_BITS = ['#fffdf6', '#f1e6d0', '#d81f36', '#1d1520'];
	$effect(() => {
		if (view.board.length) boardSeen = view.board.length;
	});
	const deckPt = (): Pt => {
		const [x, y] = project(...DECK);
		return [x, y];
	};
	let boardOut = $state(0);
	let boardStarted = false;
	$effect(() => {
		const n = view.board.length;
		const hand = view.handNo;
		untrack(() => {
			if (!boardStarted || n <= boardOut || quality.low || !stageEl) {
				if (boardStarted)
					for (let i = 0; i < n - boardOut; i++)
						play('flip', { volume: 0.75, delayMs: i * FLIP_GAP });
				boardStarted = true;
				boardOut = n;
				return;
			}
			const wait = Math.max(0, carryBusyUntil - Date.now() - 500);
			gsap.delayedCall(wait / 1000, () => {
				const from = boardOut;
				if (view.handNo !== hand || from >= n) return;
				boardOut = n;
				dealBoard(from, n);
			});
		});
	});
	function dealBoard(from: number, n: number) {
		const count = n - from;
		for (let i = 0; i < count; i++)
			play('flip', { volume: 0.75, delayMs: BOARD_IN + i * FLIP_GAP + 390 });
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

	let moves = $state<Record<string, Move>>({});
	let joltTimer: ReturnType<typeof setTimeout> | undefined;
	$effect(() => () => clearTimeout(joltTimer));
	$effect(() => {
		const x = star ? avatarAt(star)[0] : null;
		untrack(() => dealer.watch(x));
	});
	$effect(() => {
		const at = tempted ? avatarAt(tempted) : null;
		const close = offeredMe;
		untrack(() => dealer.tempt(at, close));
	});
	$effect(() => () => dealer.tempt(null));
	function handle(e: GameEvent) {
		switch (e.t) {
			case 'hand': {
				dealer.hush();
				moves = {};
				const hand = e.handNo;
				dealing = { hand, landed: {}, picked: {}, held: {} };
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
				const deckBeam = dealer.grab(() => shuffled?.aim() ?? deckPt(), {
					halo: 16,
					hold: () => shuffled?.cards() ?? deckCards()
				});
				dealer.look(deckPt()[0]);
				(['load1', 'load2', 'load3'] as const).forEach((f, i) =>
					gsap.delayedCall(((i / 3) * SHUFFLE_MS) / 1000, () => dealer.show(f))
				);
				const from = toScreen(deckPt());
				const deckK = (40 / 34) * project(...DECK)[2]! * scale;
				let n = 0;
				for (let r = 0; r < 2; r++)
					for (const id of e.dealt) {
						const delay = SHUFFLE_MS + n++ * DEAL_GAP;
						let target: Pt, rot: number, size: number;
						if (id === me?.userId) {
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
						play('deal', { volume: 0.7, delayMs: delay });
						const lookAt = target[0];
						setTimeout(() => {
							if (dealer.face.startsWith('load')) dealer.show('focus');
							dealer.look(lookAt);
						}, delay);
					}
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
				if (e.reason === 'win') play('pot', { volume: 0.8, delayMs: 60 });
				else if (e.reason === 'change') play('throw', { volume: 0.55, delayMs: FLY_MS - 40 });
				else play(e.reason === 'ante' ? 'throw' : 'bet', { volume: 0.7, delayMs: FLY_MS - 40 });
				const fromSpot = e.from === 'pot' ? POT_PILE : e.from === 'dealer' ? DECK : null;
				const toSpot = e.to === 'pot' ? POT_PILE : e.to === 'dealer' ? DECK : null;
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
						const r = myStack();
						if (r)
							chipList(e.chips)
								.slice(0, 5)
								.forEach((d, i) =>
									flights.push({
										id: nextId++,
										kind: 'chip',
										d,
										from: r,
										to: dest,
										startScale: MINE_K,
										startSq: 1,
										endScale: 0.75 * bk * scale,
										delay: i * 60
									})
								);
						if (flights.length > before) flights.at(-1)!.done = land;
					}
					if (flights.length === before) land();
					break;
				}
				if (me && e.to === me.userId && stageEl) {
					toMe(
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
					if (e.userId !== me?.userId || flungHand !== view.handNo) play('fold', { volume: 0.75 });
					const kind = tauntFor(e);
					const mine = e.userId === me?.userId;
					toss(
						e.userId,
						kind ? () => dealer.taunt(kind, mine ? myAvatar : avatarAt(e.userId), mine) : undefined
					);
				} else if (e.kind === 'check') play('check', { volume: 0.8 });
				break;
			case 'win': {
				dealer.show('happy', 1.8);
				if (e.userId === me?.userId) play('win', { volume: 0.8, delayMs: 300 });
				const tier = effectTier(e);
				if (tier === 'takeover') confetti(180);
				else if (tier === 'moment') confetti(70);
				break;
			}
			case 'pocket':
				say(deckPt(), `${DEALER_NAME} pockets ${e.amount}`);
				break;
			case 'loan':
				dealer.show('smug', 1.8);
				say(labelAt(e.userId), `+${e.amount} loan`);
				break;
			case 'bust':
				say(labelAt(e.userId), 'BUST!');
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

	const recent = useQuery(api.social.recentEmotes, () => ({ roomId }));
	const bubbles = $derived((recent.data ?? []).filter((e) => now - e.at < 4_000));
	const myBubble = $derived(bubbles.findLast((b) => b.userId === me?.userId) ?? null);
	let heardEmote = 0;
	$effect(() => {
		const latest = Math.max(0, ...(recent.data ?? []).map((e) => e.at));
		if (heardEmote && latest > heardEmote) play('emote', { volume: 0.7 });
		heardEmote = Math.max(heardEmote || latest || 1, latest);
	});
	let chimed = -1;
	$effect(() => {
		if (view.toAct === me?.userId && view.turnNo !== chimed) {
			chimed = view.turnNo;
			play('turn', { volume: 0.8 });
		}
	});

	async function send(intent: Intent) {
		await call(api.games.act, { roomId, turnNo: view.turnNo, intent: intent as never });
	}
	async function sendThrown(intent: Intent) {
		await call(
			api.games.act,
			{ roomId, turnNo: view.turnNo, intent: intent as never },
			{ onError: () => (clearTossed(), false) }
		);
	}
	const sceneStyle = `perspective:${PERSPECTIVE}px;perspective-origin:${ORIGIN_X}px ${ORIGIN_Y}px;transform-origin:${TABLE_CENTRE[0]}px ${TABLE_CENTRE[1]}px;transform:scale(${TABLE_SCALE})`;
	const tableStyle = `top:${TABLE_TOP}px;width:${TW}px;height:${TH}px;margin:${-TH / 2}px 0 0 ${-TW / 2}px;transform:rotateX(${TILT_DEG}deg)`;
</script>

<div
	class="wrap"
	class:low-effects={quality.low}
	style:view-transition-name="felt"
	data-hand={view.handNo}
	data-turn={view.turnNo}
	data-thrown={tossed.length + flying.length}
	data-allin={star ?? undefined}
>
	<div class="lights" class:down={!!star || !!offer} class:half={!!offer && !offeredMe}></div>
	<div
		class="box"
		bind:clientWidth={boxW}
		bind:clientHeight={boxH}
		style:transform={lift ? `translateY(${-lift}px)` : undefined}
	>
		<div
			class="stage"
			bind:this={stageEl}
			style:width="{STAGE_W}px"
			style:height="{stageH}px"
			style:transform="translate({offX}px, {offY}px) scale({scale})"
		>
			<div class="scene" style={sceneStyle}>
				<div class="tabletop" style={tableStyle}>
					<div class="rail"></div>
					<div class="velvet" class:red={!!star}>
						<div class="redfelt"></div>
						<div class="inlay"></div>
					</div>
					<div class="plane">
						{#if shuffling && quality.low}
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
						{:else if !shuffling}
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
						{#each shownBets as b (b.userId)}
							<ChipPile
								u={b.at[0]}
								v={b.at[1]}
								chips={looksLike(b.amount).slice(0, 6)}
								seed={b.amount}
								size={b.userId === me?.userId ? 1 : BET_K * even(b.at)}
							/>
						{/each}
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
									{#each feltPair(p.userId).slice(0, cardsShown(p.userId)) as c, i (i)}
										<PCard card={null} w={c.w} u={c.u} v={c.v} rot={c.rot} />
									{/each}
								{/if}
							{/if}
						{/each}
						{#each tossed as t (t.id)}<ChipPile u={t.u} v={t.v} chips={[t.d]} seed={t.id} />{/each}
						{#if me && me.inHand && !me.folded && onFelt(me.userId)}
							{#each feltPair(me.userId).slice(0, cardsShown(me.userId)) as c, i (i)}
								<PCard card={null} w={c.w} u={c.u} v={c.v} rot={c.rot} />
							{/each}
						{/if}
					</div>
				</div>
			</div>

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
				{#if tempted}
					{@const [tx, ty] = avatarAt(tempted)}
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
				{#each carries as c (c.id)}
					<Carry {dealer} {...c} ondone={() => (carries = carries.filter((x) => x.id !== c.id))} />
				{/each}
				{#each others as p (p.userId)}
					{#if p.stackValue > 0}
						{@const s = slotOfPlayer(p.userId)}
						{@const [x, y] = project(s.stack[0], s.stack[1] + 20)}
						<div
							class="stk"
							style:left="{x}px"
							style:top="{y}px"
							aria-label="{p.name} has {p.stackValue}"
						>
							<Num value={p.stackValue} />
						</div>
					{/if}
				{/each}
				{#each shownBets as b (b.userId)}
					{#if looksLike(b.amount).length > 1}
						{@const [x, y] = project(b.at[0], b.at[1] + 10)}
						<div class="amt" style:left="{x}px" style:top="{y}px"><Num value={b.amount} /></div>
					{/if}
				{/each}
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
				{#each others as p, i (p.userId)}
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
						lean={leanOf(p.userId)}
						hop={jolted && p.userId !== star}
						delay={0.35 + i * 0.07}
						winner={winners.has(p.userId)}
						ready={waiting && skippers.has(p.userId)}
						move={handLive ? (moves[p.userId] ?? null) : null}
						side={sideOf(p.userId)}
						onclick={() => onseat?.(p.userId)}
					/>
				{/each}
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
				{#if buttonHolder && buttonHolder.userId !== me?.userId}
					{@const [bx, by] = avatarAt(buttonHolder.userId)}
					<div
						class="dealerbtn"
						aria-label="Dealer button"
						style:transform="translate({bx - sideOf(buttonHolder.userId) * 30}px, {by - 36}px)"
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
				{#if offer}
					{#each offer.userIds.filter((id) => id !== me?.userId) as id (id)}
						{@const [x, y] = avatarAt(id)}
						{#key offer.until}
							<div
								class="offerclock"
								aria-label="{DEALER_NAME} is waiting on a loan"
								style:left="{x}px"
								style:top="{y - 48}px"
								style:--ms="{Math.max(0, offer.until - Date.now())}ms"
								in:fadeIn
								out:fadeOut
							>
								<i></i>
							</div>
						{/key}
					{/each}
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
				{#if me && seat?.legal && seat.hole.length === 2 && !knowsFlick && !lift}
					<div
						class="foldhint"
						style:left="{myX - 80}px"
						style:top="{myY - 36}px"
						in:fadeIn
						out:fadeOut
					>
						<svg
							viewBox="0 0 24 24"
							fill="none"
							stroke="#ff8a96"
							stroke-width="2.6"
							stroke-linecap="round"
							stroke-linejoin="round"
						>
							<path d="M12 19V5M6 11l6-6 6 6" />
						</svg>FLICK CARDS UP TO FOLD
					</div>
				{/if}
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
		{#if waiting}
			<button
				class="btn-ghost results"
				class:bare={!me}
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
			photo={avatars.get(me.userId) ?? null}
			onthrow={throwChip}
			{onsheet}
			send={sendThrown}
			onemote={(emote) => call(api.social.emote, { roomId, emote })}
			emote={myBubble ? { id: String(myBubble.id), char: EMOJI[myBubble.emote] ?? '' } : null}
			button={!!me && buttonHolder?.userId === me.userId}
			bind:face={myFace}
		/>
	{/if}
</div>

<div class="privacy" class:on={peeking} style:--px="{peekAt[0]}px" style:--py="{peekAt[1]}px"></div>

{#if result && lineup.length && hiddenHand !== result.handNo && !offer}
	<Showdown
		handNo={result.handNo}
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
		drainMs={nextHandDelay(result) - 400}
		drainKey={resultAt}
		bubbles={new Map(
			bubbles.map((b) => [b.userId, { id: String(b.id), char: EMOJI[b.emote] ?? '' }])
		)}
		onaction={showdownGo}
		onleave={leave}
		seated={!!me}
		onemote={me ? (emote) => call(api.social.emote, { roomId, emote }) : null}
	/>
{/if}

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
		min-width: 0;
		min-height: 0;
		/* seat hit areas reach past the edge; clip so nothing can scroll the lounge sideways */
		overflow-x: clip;
		transition: transform 0.32s cubic-bezier(0.3, 0.7, 0.2, 1);
	}
	.low-effects .box {
		transition: none;
	}
	.stage {
		position: absolute;
		left: 0;
		top: 0;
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
	}
	.velvet::after {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: inherit;
		box-shadow:
			inset 0 0 0 2px #0a2a1a,
			inset 0 0 36px rgba(0, 0, 0, 0.65);
	}
	/* all in: the felt goes casino red with one gold line */
	.redfelt,
	.inlay {
		position: absolute;
		opacity: 0;
		transition: opacity 0.6s ease;
	}
	.redfelt {
		inset: 0;
		border-radius: inherit;
		isolation: isolate;
		background: radial-gradient(ellipse 70% 60% at 50% 45%, #b3122a 0%, #8a0c20 45%, #5a0614 100%);
	}
	.redfelt::after {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: inherit;
		background: url(/art/felt.webp) center / 100% 100%;
		mix-blend-mode: luminosity;
		opacity: 0.55;
	}
	.inlay {
		inset: 22px;
		border-radius: 140px;
		border: 2px solid rgba(255, 210, 110, 0.85);
		box-shadow:
			0 0 0 5px rgba(255, 207, 74, 0.12),
			inset 0 0 0 5px rgba(255, 207, 74, 0.12);
	}
	.red .redfelt {
		opacity: 1;
		transition: opacity 1.2s ease 0.5s;
	}
	.red .inlay {
		opacity: 1;
		transition: opacity 0.8s ease 1.3s;
	}
	/* and the lights go down around the table */
	.lights {
		position: fixed;
		inset: 0;
		opacity: 0;
		pointer-events: none;
		background: radial-gradient(
			ellipse 66% 50% at 50% 47%,
			rgba(10, 0, 16, 0) 0%,
			rgba(10, 0, 16, 0.3) 58%,
			rgba(6, 0, 10, 0.85) 100%
		);
		transition: opacity 0.8s ease;
	}
	.lights.down {
		opacity: 1;
		transition: opacity 1.4s ease 0.6s;
	}
	.lights.down.half {
		opacity: 0.6;
	}
	:global(.lounge:has(.lights)::before) {
		transition: opacity 0.8s ease;
	}
	:global(.lounge:has(.lights.down)::before) {
		opacity: 0.05;
		transition: opacity 1.4s ease 0.6s;
	}
	.low-effects .redfelt,
	.low-effects .inlay,
	.low-effects .lights,
	:global(.lounge:has(.low-effects > .lights)::before) {
		transition: none;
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
	.mine {
		position: absolute;
		width: 0;
		height: 0;
		z-index: 3;
		pointer-events: none !important;
		transition:
			transform 0.14s ease-out 0.08s,
			opacity 0.3s,
			translate 0.3s cubic-bezier(0.3, 1.4, 0.5, 1);
	}
	.mine.dragging {
		transition: none;
	}
	.mine.flung {
		opacity: 0;
		transition:
			translate 0.28s cubic-bezier(0.3, 0.6, 0.5, 1),
			opacity 0.2s ease-in 0.12s;
	}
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
	.held {
		position: absolute;
		width: 0;
		height: 0;
		pointer-events: none !important;
		transition: transform 0.25s cubic-bezier(0.3, 1.4, 0.5, 1);
	}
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
	/* back to the showdown, in the corner while you wait at the table */
	.results {
		position: absolute;
		z-index: 5;
		right: 12px;
		bottom: 12px;
		width: 64px;
		padding: 0;
	}
	.results.bare {
		bottom: calc(14px + env(safe-area-inset-bottom));
	}
	.overlay > :global(*) {
		pointer-events: auto;
	}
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
	.offerclock {
		position: absolute;
		width: 48px;
		height: 6px;
		margin-left: -24px;
		border-radius: 3px;
		overflow: hidden;
		background: rgba(60, 6, 18, 0.85);
		box-shadow: 0 0 0 2px rgba(22, 8, 24, 0.9);
		pointer-events: none !important;
	}
	.offerclock i {
		position: absolute;
		inset: 0;
		background: #ff5a6e;
		transform-origin: left;
		animation: offer-drain var(--ms) linear forwards;
	}
	@keyframes offer-drain {
		to {
			transform: scaleX(0);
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
	.foldhint {
		position: absolute;
		transform: translate(-100%, -50%);
		display: flex;
		align-items: center;
		gap: 5px;
		padding: 6px 10px 6px 8px;
		border-radius: 12px;
		background: rgba(24, 8, 30, 0.88);
		font: 800 11px/1 var(--font-body);
		letter-spacing: 0.5px;
		color: rgba(255, 246, 230, 0.85);
		white-space: nowrap;
		pointer-events: none !important;
	}
	.foldhint svg {
		width: 14px;
		height: 14px;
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
		background: var(--chip-line), var(--c);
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
