<!--
	Dev only: the Pile-Up table, fed by the real rules engine in the page, so it
	can be played and checked without a backend. Your moves go to the engine;
	the others play by themselves.
	/dev/pile?n=5&at=turn     at: turn | pileup | pick | drawn | between | out | swap | wild | cards | named
	                          (cards: the coloured action cards, spread out;
	                          named: a wild on the pile, blue named)
	/dev/pile?spec            watch instead of play
	/dev/pile?live&pace=900   the others play on (ms between their moves)
	/dev/pile?live&auto       everyone plays by themselves, you too
-->
<script lang="ts">
	import { page } from '$app/state';
	import type { Id } from '#convex/_generated/dataModel.js';
	import type { Commit } from '#lib/client/feed.svelte.ts';
	import { shuffleWith } from '#lib/rules/deck.ts';
	import { allCards, COLORS, find } from '#lib/rules/pileup/cards.ts';
	import {
		act,
		createGame,
		legalActions,
		startDealClock,
		startRound
	} from '#lib/rules/pileup/engine.ts';
	import { PILE_DEFAULTS } from '#lib/rules/pileup/settings.ts';
	import type { PileEvent, PileIntent, PileState } from '#lib/rules/pileup/types.ts';
	import { pileSeatView, pileView } from '#lib/rules/pileup/views.ts';
	import type { GameEvent } from '#lib/rules/client.ts';
	import PileTable from '#lib/ui/pile/PileTable.svelte';

	const NAMES = ['You', 'Bilal', 'Chitra', 'Dev', 'Esha', 'Farah', 'Gopal', 'Hari'];
	const q = page.url.searchParams;
	const n = Math.min(8, Math.max(2, Number(q.get('n') ?? 5)));
	const spectator = q.has('spec');
	const at = q.get('at') ?? 'turn';
	const live = q.has('live') || !q.has('at');
	const pace = Number(q.get('pace') ?? 1200);
	const auto = q.has('auto');
	const ids = NAMES.slice(0, n).map((_, i) => `p${i}`);
	const KEY = (q.get('seed') ?? 'c0ffee').padEnd(64, '7');
	const meId = spectator ? 'watcher' : 'p0';
	const T = Date.now();

	function must(r: ReturnType<typeof act>): PileState {
		if (!r.ok) throw new Error(r.code);
		return r.value;
	}
	/** Give someone exactly these cards, taking them from wherever they are. */
	function give(s: PileState, userId: string, cards: number[]) {
		const p = s.players.find((x) => x.userId === userId)!;
		for (const c of cards) {
			for (const q of s.players) q.hand = q.hand.filter((x) => x !== c);
			s.draw = s.draw.filter((x) => x !== c);
		}
		s.draw.push(...p.hand);
		p.hand = [...cards];
	}
	const num = (c: (typeof COLORS)[number], v: number, k = 0) => find('number', c, v, k);
	/** Put these cards on the discard pile, taking them from wherever they are. */
	function pile(s: PileState, cards: number[]) {
		for (const c of cards) {
			for (const q of s.players) q.hand = q.hand.filter((x) => x !== c);
			s.draw = s.draw.filter((x) => x !== c);
		}
		s.draw.push(...s.discard.filter((c) => !cards.includes(c)));
		s.discard = [...cards];
	}

	function staged(): PileState {
		let s = createGame(
			{ ...PILE_DEFAULTS },
			1,
			ids.map((userId, i) => ({ userId, name: NAMES[i]!, seat: i })),
			KEY
		);
		s = must(startRound(s, shuffleWith(KEY, 'dev', allCards()), T));
		const mine = [
			num('blue', 2),
			num('red', 4),
			find('reverse', 'gold'),
			find('skipAll', 'red'),
			num('green', 7),
			find('draw', 'blue', 4),
			find('wild', null),
			num('gold', 9),
			num('green', 1)
		];
		give(s, 'p0', mine);
		pile(s, [num('red', 7, 1)]);
		s.color = 'red';
		s.toAct = 'p0';
		s.players.forEach((p, i) => {
			if (!i) return;
			const keep = [0, 16, 6, 11, 3, 1, 9, 5][i]!;
			s.draw.push(...p.hand.slice(keep));
			p.hand = p.hand.slice(0, keep);
		});
		if (at === 'cards')
			give(s, 'p0', [
				find('skip', 'red'),
				find('skipAll', 'blue'),
				find('dump', 'gold'),
				find('reverse', 'green')
			]);
		if (at === 'cards') {
			pile(s, [num('gold', 3)]);
			s.color = 'gold';
		}
		if (at === 'pileup') {
			give(s, 'p0', [
				num('blue', 2),
				find('skip', 'red'),
				find('draw', 'gold', 4),
				num('green', 5),
				find('wildDraw', null, 6),
				num('blue', 8),
				num('red', 0),
				find('draw', 'green', 2)
			]);
			pile(s, [
				find('draw', 'green', 2, 1),
				find('draw', 'blue', 4, 1),
				find('draw', 'gold', 4, 1)
			]);
			s.color = 'gold';
			s.pending = 14;
			s.lastDraw = 4;
		}
		if (at === 'named') {
			pile(s, [num('red', 7, 1), find('wild', null, 0, 1)]);
			s.color = 'blue';
		}
		if (at === 'pick') {
			pile(s, [num('red', 7, 1), find('spin', null)]);
			s.color = null;
			s.stage = 'pick';
		}
		if (at === 'drawn') {
			s.stage = 'drawn';
			s.drawn = mine[1]!;
		}
		if (at === 'between') {
			s.phase = 'between';
			s.toAct = null;
			// p2 won (the last seat at a smaller table), p1 the round before
			const winner = s.players[Math.min(2, n - 1)]!;
			winner.wins = 2;
			s.players[Math.min(1, n - 2)]!.wins = 1;
			s.lastRound = { roundNo: 1, winner: winner.userId, out: [] };
		}
		if (at === 'out') {
			const k = Math.min(3, n - 1);
			s.players[k]!.out = true;
			s.players[k]!.hand = [];
			s.toAct = s.players[(k + 1) % n]!.userId;
		}
		return s;
	}

	let game = $state.raw<PileState>(staged());
	let commits = $state.raw<Commit[]>([]);
	let commitNo = 0;
	const view = $derived(pileView(game));
	const seat = $derived(spectator ? null : pileSeatView(game, meId));
	const avatars = new Map(ids.map((id) => [id, null]));

	function commit(next: PileState, events: PileEvent[]) {
		commits = [
			...commits,
			{ no: ++commitNo, at: Date.now(), events: events as unknown as GameEvent[] }
		].slice(-20);
		game = startDealClock(next, Date.now());
	}
	async function send(intent: PileIntent) {
		const r = act(game, meId, intent, Date.now());
		if (!r.ok) throw new Error(r.code);
		commit(r.value, r.events);
	}

	/** The others: play something legal, a bit at random. */
	$effect(() => {
		if (!live) return;
		let t: ReturnType<typeof setTimeout>;
		let rnd = 11;
		const random = () => ((rnd = (rnd * 16807) % 2147483647) - 1) / 2147483646;
		let round = 1;
		const step = () => {
			const s = game;
			if (s.phase === 'between') {
				const r = startRound(s, shuffleWith(KEY, `dev:${++round}`, allCards()), Date.now());
				if (r.ok) commit(r.value, r.events);
				t = setTimeout(step, pace * 2);
				return;
			}
			const who = s.toAct;
			if (who && (who !== meId || auto)) {
				const l = legalActions(s, who)!;
				const pick = <T,>(xs: T[]) => xs[Math.floor(random() * xs.length)]!;
				let intent: PileIntent;
				if (l.pick) intent = { kind: 'pick', color: pick([...COLORS]) };
				else if (l.playable.length && random() < 0.8) {
					const card = pick(l.playable);
					const others = s.players.filter((p) => p.userId !== who && p.inRound && !p.out);
					intent = {
						kind: 'play',
						card,
						color: l.needsColor.includes(card) ? pick([...COLORS]) : undefined,
						target: l.needsTarget.includes(card) ? pick(others).userId : undefined
					};
				} else if (l.take) intent = { kind: 'take' };
				else if (l.keep) intent = { kind: 'keep' };
				else intent = { kind: 'draw' };
				const r = act(s, who, intent, Date.now());
				if (r.ok) commit(r.value, r.events);
			}
			t = setTimeout(step, pace);
		};
		t = setTimeout(step, pace);
		return () => clearTimeout(t);
	});
</script>

<!-- a production build has them only when built with VITE_DEV_PAGES=1, to measure on a phone -->
{#if import.meta.env.DEV || import.meta.env.VITE_DEV_PAGES}
	<div class="lounge shell">
		<div class="bar"></div>
		<PileTable
			roomId={'dev' as Id<'rooms'>}
			gameId="dev"
			{view}
			{commits}
			{seat}
			{meId}
			{avatars}
			onsend={send}
		/>
	</div>
{/if}

<style>
	.shell {
		height: 100dvh;
		display: flex;
		flex-direction: column;
	}
	.bar {
		height: 64px;
		flex: none;
	}
</style>
