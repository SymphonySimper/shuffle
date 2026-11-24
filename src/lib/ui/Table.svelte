<!--
	The poker table. A fixed 412 px stage (see table/geometry.ts) scaled to the
	screen: a tilted felt for things lying on the table, a flat overlay for
	avatars, labels and flights, and your dock underneath. Everything shown
	comes from the server's views; the browser only draws it.
-->
<script lang="ts">
	import { useQuery } from 'convex-svelte';
	import { untrack } from 'svelte';
	import { api } from '#convex/_generated/api.js';
	import type { Id } from '#convex/_generated/dataModel.js';
	import { call } from '#lib/client/call.svelte.ts';
	import { CommitFeed, type Commit } from '#lib/client/feed.svelte.ts';
	import { quality, sampleFrames } from '#lib/client/quality.svelte.ts';
	import { play } from '#lib/client/sound.svelte.ts';
	import {
		DENOMS,
		effectTier,
		SKIP_WAIT_MS,
		type Card,
		type Chips,
		type GameEvent,
		type Intent,
		type PublicView,
		type SeatView
	} from '#lib/rules/client.ts';
	import ChipPile from './table/ChipPile.svelte';
	import { chipList, CHIP_COLOR, looksLike, pilesAround, seeded } from './table/chips';
	import Dock from './table/Dock.svelte';
	import {
		BOARD,
		clampX,
		DECK,
		dealerButtonSpot,
		MY_BET,
		MY_CARDS,
		ORIGIN_X,
		ORIGIN_Y,
		PERSPECTIVE,
		POT_LABEL,
		POT_PILE,
		project,
		SLOTS,
		slotsFor,
		STAGE_AREA,
		STAGE_H,
		STAGE_W,
		TABLE_TOP,
		TH,
		TILT_DEG,
		TW,
		type Pt
	} from './table/geometry';
	import PCard from './table/PCard.svelte';
	import Fire from './table/Fire.svelte';
	import SeatTile from './table/SeatTile.svelte';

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
	const scale = $derived(Math.min(boxW / STAGE_W, boxH / STAGE_H));
	const offX = $derived((boxW - STAGE_W * scale) / 2);
	const offY = $derived(boxH - STAGE_H * scale);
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
		const [x, y] = project(...slotOfPlayer(userId).avatar);
		return [clampX(x), y];
	}
	const slotMap = $derived(
		slotsFor(
			view.players.filter((p) => p.seat !== null).map((p) => ({ userId: p.userId, seat: p.seat! })),
			mySeat
		)
	);
	const slotIndex = (userId: string) => slotMap.get(userId) ?? 0;
	const slotOfPlayer = (userId: string) => SLOTS[slotIndex(userId)]!;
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
	const middle = $derived(Math.max(0, view.potValue - streetBets));
	const potPiles = $derived(pilesAround(looksLike(middle), POT_PILE, view.handNo));
	const bets = $derived(
		view.players
			.filter((p) => p.streetBet > 0 && p.seat !== null)
			.map((p) => ({ userId: p.userId, amount: p.streetBet, at: betSpot(p.userId) }))
	);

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
	const ribbon = $derived.by(() => {
		if (!result || result.uncontested) return null;
		const w = view.players.find((p) => winners.has(p.userId) && p.shownName);
		return w ? { userId: w.userId, text: w.shownName! } : null;
	});

	// ---- your cards: hold to peek -----------------------------------------------------
	let peeking = $state(false);
	/** Screen position of your cards, for the dim's clear pool. */
	let peekAt = $state<Pt>([0, 0]);
	const [myX, myY] = project(...MY_CARDS);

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
			(30 / 46) * k * scale,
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
		const [x, y] = project(t.u, t.v);
		if (r) flyFlat(t.d, toScreen([x, y]), [r.left + r.width / 2, r.top + r.height / 2], 1);
	}
	let preview = $state<number | null>(null);

	// ---- flights (viewport space, so they can cross from the dock to the felt) -------
	interface Flight {
		id: number;
		kind: 'chip' | 'card';
		d: number;
		from: Pt;
		to: Pt;
		endScale: number;
		delay: number;
		/** Final rotation (cards land at the seat's angle). */
		rot?: number;
		done?: () => void;
	}
	let flights = $state<Flight[]>([]);
	const FLY_MS = quality.low ? 180 : 340;
	/** Flop cards turn over one after another, this far apart. */
	const FLIP_GAP = 140;
	/** The deck riffles for this long, then cards go out one at a time. */
	const SHUFFLE_MS = quality.low ? 300 : 950;
	const DEAL_GAP = quality.low ? 60 : 110;
	let shuffling = $state(false);
	/** While a deal is animating: how many cards have reached each player. */
	let dealing = $state<{ hand: number; landed: Record<string, number> } | null>(null);
	const cardsShown = (userId: string) =>
		dealing && dealing.hand === view.handNo ? (dealing.landed[userId] ?? 0) : 2;
	function flyFlat(d: number, from: Pt, to: Pt, endScale: number, done?: () => void, delay = 0) {
		flights.push({ id: nextId++, kind: 'chip', d, from, to, endScale, delay, done });
	}
	function flight(node: HTMLElement, f: Flight) {
		const dx = f.to[0] - f.from[0];
		const dy = f.to[1] - f.from[1];
		const spin = f.kind === 'chip' ? 360 : (f.rot ?? 0);
		const a = node.animate(
			[
				{ transform: 'translate(-50%,-50%) scale(1) rotate(0deg)' },
				{
					transform: `translate(calc(-50% + ${dx * 0.55}px), calc(-50% + ${dy * 0.55 - 40}px)) scale(${(1 + f.endScale) / 2}) rotate(${spin * 0.55}deg)`,
					offset: 0.6
				},
				{
					transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(${f.endScale}, ${f.endScale * 0.72}) rotate(${spin}deg)`
				}
			],
			{
				duration: FLY_MS,
				delay: f.delay,
				easing: 'cubic-bezier(.3,.7,.4,1)',
				fill: 'both'
			}
		);
		a.onfinish = () => {
			flights = flights.filter((x) => x.id !== f.id);
			f.done?.();
		};
	}
	/** Stage-space flight helper for server events. */
	function flyStage(kind: 'chip' | 'card', d: number, from: Pt, to: Pt, delay = 0, endScale = 0.7) {
		if (!stageEl || flights.length > 24) return;
		flights.push({
			id: nextId++,
			kind,
			d,
			from: toScreen(from),
			to: toScreen(to),
			endScale: endScale * scale,
			delay
		});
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

	const deckPt = (): Pt => {
		const [x, y] = project(...DECK);
		return [x, y];
	};
	function handle(e: GameEvent) {
		switch (e.t) {
			case 'hand': {
				// Riffle the deck, then deal one card at a time, twice round, in order.
				const hand = e.handNo;
				dealing = { hand, landed: {} };
				shuffling = true;
				play('shuffle', { volume: 0.8 });
				setTimeout(() => (shuffling = false), SHUFFLE_MS);
				if (!stageEl) break;
				const from = toScreen(deckPt());
				let n = 0;
				for (let r = 0; r < 2; r++)
					for (const id of e.dealt) {
						const delay = SHUFFLE_MS + n++ * DEAL_GAP;
						let target: Pt, rot: number, size: number;
						if (id === me?.userId) {
							// the centres of your two cards (see .c1 / .c2)
							const [x, y, k] = project(MY_CARDS[0] + (r ? 35 : -35), MY_CARDS[1]);
							target = [x, y];
							rot = r ? 6 : -7;
							size = (62 / 34) * k;
						} else if (slotMap.has(id)) {
							const sl = slotOfPlayer(id);
							const [x, y, k] = project(sl.cards[0] + (r ? 6 : -6), sl.cards[1] - (r ? 2 : 0));
							target = [x, y];
							rot = sl.rot + (r ? 6 : -6);
							size = k;
						} else continue;
						flights.push({
							id: nextId++,
							kind: 'card',
							d: 0,
							from,
							to: toScreen(target),
							endScale: size * scale,
							rot,
							delay,
							done: () => {
								if (dealing?.hand === hand) dealing.landed[id] = (dealing.landed[id] ?? 0) + 1;
							}
						});
						play('deal', { volume: 0.7, delay });
					}
				setTimeout(
					() => {
						if (dealing?.hand === hand) dealing = null;
					},
					SHUFFLE_MS + n * DEAL_GAP + FLY_MS + 150
				);
				break;
			}
			case 'chips': {
				// Chips sound when they land, at the end of their flight.
				if (e.reason === 'win') play('pot', { volume: 0.8, delay: 60 });
				else if (e.reason === 'change') play('throw', { volume: 0.55, delay: FLY_MS - 40 });
				else play(e.reason === 'ante' ? 'throw' : 'bet', { volume: 0.7, delay: FLY_MS - 40 });
				const fromSpot = e.from === 'pot' ? POT_PILE : e.from === 'dealer' ? DECK : null;
				const toSpot = e.to === 'pot' ? POT_PILE : e.to === 'dealer' ? DECK : null;
				// Your own chips: thrown chips slide forward from where they lay; otherwise
				// they come out of (or go back into) your tray, never from a corner.
				if (me && e.from === me.userId && toSpot && stageEl) {
					const dest = toScreen(
						project(...(e.reason === 'bet' ? betSpot(e.from) : toSpot)).slice(0, 2) as Pt
					);
					const thrown = committed && Date.now() - committed.at < 4000 ? committed.chips : null;
					committed = null;
					if (thrown) {
						thrown.forEach((t, i) => {
							const [x, y, k] = project(t.u, t.v);
							flights.push({
								id: nextId++,
								kind: 'chip',
								d: t.d,
								from: toScreen([x, y]),
								to: dest,
								endScale: (30 / 40) * k * scale,
								delay: i * 40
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
										endScale: 0.75 * scale,
										delay: i * 60
									});
							});
					}
					break;
				}
				if (me && e.to === me.userId && stageEl) {
					const src = fromSpot
						? toScreen(project(...fromSpot).slice(0, 2) as Pt)
						: toScreen(avatarAt(e.from));
					chipList(e.chips)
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
									endScale: 1,
									delay: i * 60
								});
						});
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
				for (let i = 0; i < n; i++) flyStage('chip', d, a, b, i * 60);
				break;
			}
			case 'act':
				if (e.allIn) {
					confetti(30);
					play('allIn', { volume: 0.8 });
					play('pot', { volume: 0.7, delay: 120 });
				} else if (e.kind === 'fold') play('fold', { volume: 0.75 });
				else if (e.kind === 'check') play('check', { volume: 0.8 });
				break;
			case 'board':
				e.cards.forEach((_, i) => play('flip', { volume: 0.75, delay: i * FLIP_GAP }));
				break;
			case 'win': {
				if (e.userId === me?.userId) play('win', { volume: 0.8, delay: 300 });
				const tier = effectTier(e);
				if (tier === 'takeover') confetti(180);
				else if (tier === 'moment') confetti(70);
				break;
			}
			case 'pocket':
				say(deckPt(), `the house pockets ${e.amount}`);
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
	const sceneStyle = `perspective:${PERSPECTIVE}px;perspective-origin:${ORIGIN_X}px ${ORIGIN_Y}px`;
	const tableStyle = `top:${TABLE_TOP}px;width:${TW}px;height:${TH}px;margin:${-TH / 2}px 0 0 ${-TW / 2}px;transform:rotateX(${TILT_DEG}deg)`;
</script>

<div class="wrap" class:low-effects={quality.low} style:view-transition-name="felt">
	<div class="box" bind:clientWidth={boxW} bind:clientHeight={boxH}>
		<div
			class="stage"
			bind:this={stageEl}
			style:transform="translate({offX}px, {offY}px) scale({scale})"
		>
			<div class="scene" style={sceneStyle}>
				<div class="table" style={tableStyle}>
					<div class="rail"></div>
					<div class="velvet"></div>
					<div class="plane">
						<!-- deck: riffles at the start of a hand -->
						{#if shuffling}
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
								<PCard card={null} w={40} u={DECK[0] + i * 2} v={DECK[1] - i * 3} rot={i * 3} />
							{/each}
						{/if}
						<!-- board -->
						{#each BOARD as [u, v], i (i)}
							{#if view.board[i] !== undefined}
								{@const c = view.board[i]!}
								<PCard
									card={c}
									{u}
									{v}
									enter={i < 3 ? i * FLIP_GAP : 0}
									win={cardState(c) === 'win'}
									lose={cardState(c) === 'lose'}
								/>
							{:else}
								<div class="slot" style:left="{u}px" style:top="{v}px"></div>
							{/if}
						{/each}
						<!-- pot -->
						{#if middle > 0}
							<div class="potnum" style:left="{POT_LABEL[0]}px" style:top="{POT_LABEL[1]}px">
								{middle}
							</div>
						{/if}
						{#each potPiles as p, i (i)}<ChipPile
								u={p.u}
								v={p.v}
								chips={p.chips}
								seed={i + 1}
							/>{/each}
						<!-- bets in front of each player -->
						{#each bets as b (b.userId)}
							<ChipPile
								u={b.at[0]}
								v={b.at[1]}
								chips={looksLike(b.amount).slice(0, 6)}
								seed={b.amount}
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
									size={0.62}
									seed={ci + 3}
									label={false}
								/>
							{/each}
						{/each}
						<!-- opponents' cards -->
						{#each others as p (p.userId)}
							{#if p.inHand && !p.folded}
								{@const s = slotOfPlayer(p.userId)}
								{#if p.shown}
									{#each p.shown as c, i (c)}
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
								{:else if handLive || view.phase === 'between'}
									{#if cardsShown(p.userId) > 0}
										<PCard card={null} w={34} u={s.cards[0] - 6} v={s.cards[1]} rot={s.rot - 6} />
									{/if}
									{#if cardsShown(p.userId) > 1}
										<PCard
											card={null}
											w={34}
											u={s.cards[0] + 6}
											v={s.cards[1] - 2}
											rot={s.rot + 6}
										/>
									{/if}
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
						<!-- your cards -->
						{#if me && seat && seat.hole.length === 2 && me.inHand && !me.folded}
							<div
								class="mine"
								class:peek={peeking}
								class:shown={!!myShown}
								style:left="{MY_CARDS[0]}px"
								style:top="{MY_CARDS[1]}px"
							>
								{#each seat.hole as c, i (c)}
									{#if cardsShown(me.userId) > i}
										<div class="c c{i + 1}">
											<div class="side back"><PCard card={null} w={62} /></div>
											<div class="side front">
												<PCard
													card={c}
													w={62}
													win={cardState(c) === 'win'}
													lose={cardState(c) === 'lose'}
												/>
											</div>
										</div>
									{/if}
								{/each}
							</div>
						{/if}
					</div>
				</div>
			</div>

			<!-- flat overlay -->
			<div class="overlay">
				{#each others as p (p.userId)}
					{#if p.stackValue > 0}
						{@const s = slotOfPlayer(p.userId)}
						{@const [x, y] = project(s.stack[0], s.stack[1] + 20)}
						<div class="stk" style:left="{x}px" style:top="{y}px">{p.stackValue}</div>
					{/if}
				{/each}
				{#each bets as b (b.userId)}
					{@const [x, y] = project(b.at[0], b.at[1] + 10)}
					<div class="amt" style:left="{x}px" style:top="{y}px">{b.amount}</div>
				{/each}
				{#if buttonHolder}
					{@const [x, y] = project(
						...(buttonHolder.userId === me?.userId
							? ([34, 488] as Pt)
							: dealerButtonSpot(slotIndex(buttonHolder.userId)))
					)}
					<div class="dealerbtn" style:left="{x}px" style:top="{y}px">D</div>
				{/if}
				<!-- fire sits on its own layer: it blends with the table behind it -->
				{#each others.filter((p) => p.allIn && handLive) as p (p.userId)}
					{@const [ax, ay] = avatarAt(p.userId)}
					<div class="firepos" style:left="{ax}px" style:top="{ay - 15}px"><Fire /></div>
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
						onclick={() => onseat?.(p.userId)}
					/>
				{/each}
				{#each bubbles as b (b.id)}
					{@const [x, y] =
						b.userId === me?.userId ? ([60, STAGE_H - 10] as Pt) : avatarAt(b.userId)}
					<div class="bubble" style:left="{x + 30}px" style:top="{y - 50}px">
						{EMOJI[b.emote] ?? ''}
					</div>
				{/each}
				{#if ribbon}
					{@const [x, y] = project(...POT_LABEL)}
					{@const who = view.players.find((p) => p.userId === ribbon.userId)}
					<div class="ribbon" style:left="{x}px" style:top="{y}px">
						<small>{ribbon.userId === me?.userId ? 'You win' : `${who?.name ?? ''} wins`}</small>
						{ribbon.text}
					</div>
				{/if}
				{#each labels as l (l.id)}
					<div class="label" style:left="{l.at[0]}px" style:top="{l.at[1] - 44}px">{l.text}</div>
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
						style:top="{myY - 60}px"
						onpointerdown={(e) => {
							(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
							peekAt = toScreen([myX - 20, myY - 40]);
							peeking = true;
							play('peek', { volume: 0.5 });
						}}
						onpointerup={() => (peeking = false)}
						onpointercancel={() => (peeking = false)}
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
	.table {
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
		width: 48px;
		height: 67px;
		border-radius: 7px;
		transform: translate(-50%, -50%);
		border: 2px dashed rgba(255, 230, 160, 0.28);
		background: rgba(0, 0, 0, 0.14);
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
	/* Peeking lifts the cards, then flips them; letting go flips them back while
	   still lifted, then lowers them, so they never swing through the felt. */
	.mine {
		position: absolute;
		transform-style: preserve-3d;
		transition: transform 0.2s ease-out 0.22s;
	}
	.mine .c {
		position: absolute;
		width: 62px;
		height: 87px;
		transform-style: preserve-3d;
		transition: transform 0.24s ease-in-out;
	}
	.mine.peek {
		transition: transform 0.18s ease-out;
	}
	.peek .c {
		transition-delay: 0.1s;
	}
	.mine .side {
		position: absolute;
		inset: 0;
		backface-visibility: hidden;
	}
	.mine .front {
		transform: rotateY(180deg);
	}
	.c1 {
		transform: translate(-66px, -44px) rotateZ(-7deg);
	}
	.c2 {
		transform: translate(4px, -42px) rotateZ(6deg);
	}
	.mine.peek {
		transform: translateZ(48px) rotateX(-30deg);
	}
	.peek .c1 {
		transform: translate(-62px, -50px) rotateZ(-5deg) rotateY(180deg);
	}
	.peek .c2 {
		transform: translate(2px, -48px) rotateZ(5deg) rotateY(180deg);
	}
	.peek .front {
		filter: brightness(0.9) sepia(0.12);
	}
	.shown .c1 {
		transform: translate(-66px, -44px) rotateZ(-7deg) rotateY(180deg);
	}
	.shown .c2 {
		transform: translate(4px, -42px) rotateZ(6deg) rotateY(180deg);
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
	.dealerbtn {
		position: absolute;
		width: 22px;
		height: 22px;
		border-radius: 50%;
		background: #fff;
		color: #1a0f14;
		font: 13px/22px var(--font-chunky);
		text-align: center;
		box-shadow: 0 3px 0 #b6a789;
		transform: translate(-50%, -50%);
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
		animation: pop 0.25s cubic-bezier(0.2, 1.4, 0.4, 1);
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
	.ribbon {
		position: absolute;
		transform: translate(-50%, -50%) rotate(-2deg);
		padding: 4px 16px 5px;
		font: 20px/1 var(--font-chunky);
		letter-spacing: 1px;
		text-transform: uppercase;
		color: #3a1d00;
		background: linear-gradient(#ffe066, #ffb21e);
		border-radius: 8px;
		box-shadow:
			0 4px 0 #a8650a,
			0 0 24px 6px rgba(255, 200, 60, 0.45);
		white-space: nowrap;
		text-align: center;
		animation: pop 0.35s cubic-bezier(0.2, 1.4, 0.4, 1);
		pointer-events: none !important;
	}
	.ribbon small {
		display: block;
		font: 800 11px/1.3 var(--font-body);
		letter-spacing: 0.5px;
		color: #7a4200;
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
		animation: pop 0.25s ease-out;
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
	@keyframes pop {
		from {
			scale: 0.4;
			opacity: 0;
		}
	}
</style>
