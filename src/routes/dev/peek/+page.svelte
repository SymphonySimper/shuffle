<!--
	Dev only: the Peek table, fed by the real rules engine in the page, so it
	can be played and checked without a backend. Your moves go to the engine;
	the others play by themselves.
	/dev/peek?n=5&at=turn     at: turn | drawn | taken | look | swap | knocked | between | offer
	/dev/peek?spec            watch instead of play
	/dev/peek?live&pace=900   the others play on (ms between their moves)
	/dev/peek?live&auto       everyone plays by themselves, you too
	/dev/peek?live&knock=0.3  how often a turn knocks instead of drawing
-->
<script lang="ts">
	import { page } from '$app/state';
	import type { Id } from '#convex/_generated/dataModel.js';
	import type { Commit } from '#lib/client/feed.svelte.ts';
	import { fullDeck, parseCard } from '#lib/rules/cards.ts';
	import { shuffleWith } from '#lib/rules/deck.ts';
	import {
		act,
		beforeRound,
		createGame,
		legalActions,
		startDealClock,
		startRound
	} from '#lib/rules/peek/engine.ts';
	import { PEEK_DEFAULTS } from '#lib/rules/peek/settings.ts';
	import type { PeekEvent, PeekIntent, PeekState } from '#lib/rules/peek/types.ts';
	import { peekSeatView, peekView } from '#lib/rules/peek/views.ts';
	import type { GameEvent } from '#lib/rules/client.ts';
	import PeekTable from '#lib/ui/peek/PeekTable.svelte';

	const NAMES = ['You', 'Bilal', 'Chitra', 'Dev', 'Esha', 'Farah', 'Gopal', 'Hari'];
	const q = page.url.searchParams;
	const n = Math.min(8, Math.max(2, Number(q.get('n') ?? 5)));
	const spectator = q.has('spec');
	const at = q.get('at') ?? 'turn';
	const live = q.has('live') || !q.has('at');
	const pace = Number(q.get('pace') ?? 1200);
	const auto = q.has('auto');
	const knockRate = Number(q.get('knock') ?? 0.08);
	const ids = NAMES.slice(0, n).map((_, i) => `p${i}`);
	const KEY = (q.get('seed') ?? 'c0ffee').padEnd(64, '7');
	const meId = spectator ? 'watcher' : 'p0';
	const T = Date.now();

	function must(r: ReturnType<typeof act>): PeekState {
		if (!r.ok) throw new Error(r.code);
		return r.value;
	}
	const cards = (names: string) => names.split(' ').map(parseCard);
	/** Put this card on top of the deck, taking it from wherever it is. */
	function onDeck(s: PeekState, name: string) {
		const c = parseCard(name);
		for (const p of s.players) p.cards = p.cards.map((x) => (x === c ? s.deck.pop()! : x));
		s.discard = s.discard.map((x) => (x === c ? s.deck.pop()! : x));
		s.deck = [c, ...s.deck.filter((x) => x !== c)];
	}

	function staged(): PeekState {
		let s = createGame(
			{ ...PEEK_DEFAULTS },
			1,
			ids.map((userId, i) => ({ userId, name: NAMES[i]!, seat: i })),
			KEY
		);
		s = must(startRound(s, shuffleWith(KEY, 'dev', fullDeck()), T - 60_000));
		for (const p of s.players) p.glimpses = [];
		const top = cards('9h')[0]!;
		onDeck(s, '9h');
		s.deck.shift();
		s.discard = [...cards('Qs'), top];
		s.deck = s.deck.filter((c) => !s.discard.includes(c));
		if (at === 'drawn' || at === 'look' || at === 'swap') {
			onDeck(s, at === 'look' ? '9d' : at === 'swap' ? 'Jc' : '2d');
			s = must(act(s, 'p0', { kind: 'draw' }, T));
			if (at !== 'drawn') s = must(act(s, 'p0', { kind: 'toss' }, T));
		}
		if (at === 'taken') s = must(act(s, 'p0', { kind: 'take' }, T));
		if (at === 'knocked') {
			s.toAct = 'p1';
			s = must(act(s, 'p1', { kind: 'knock' }, T));
		}
		if (at === 'between' || at === 'offer') {
			s.toAct = 'p1';
			s = must(act(s, 'p1', { kind: 'knock' }, T));
			while (s.phase === 'playing') {
				const who = s.toAct!;
				s = must(act(s, who, { kind: 'draw' }, T));
				s = must(act(s, who, { kind: 'place', slot: 1 }, T));
			}
			s.lastRound!.skipped = ['p2'];
		}
		if (at === 'offer') {
			const p = s.players[0]!;
			s.dealer.issued -= p.stack.reduce((a, c, i) => a + c * [5, 10, 25, 50][i]!, 0);
			p.stack = [0, 0, 0, 0];
			s = beforeRound(s, Date.now()).value;
		}
		return s;
	}

	let game = $state.raw<PeekState>(staged());
	let commits = $state.raw<Commit[]>([]);
	let commitNo = 0;
	const view = $derived(peekView(game));
	const seat = $derived(spectator ? null : peekSeatView(game, meId));
	const avatars = new Map(ids.map((id) => [id, null]));

	function commit(next: PeekState, events: PeekEvent[]) {
		commits = [
			...commits,
			{ no: ++commitNo, at: Date.now(), events: events as unknown as GameEvent[] }
		].slice(-20);
		game = startDealClock(next, Date.now());
	}
	async function send(intent: PeekIntent) {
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
		let over = 0;
		const step = () => {
			const s = game;
			if (s.phase === 'between') {
				// long enough for the round's end to come up first
				over ||= Date.now();
				if (Date.now() - over < 12_000) return void (t = setTimeout(step, pace));
				over = 0;
				const r = startRound(
					beforeRound(s, Date.now()).value,
					shuffleWith(KEY, `dev:${++round}`, fullDeck()),
					Date.now()
				);
				if (r.ok) commit(r.value, r.events);
				t = setTimeout(step, pace * 3);
				return;
			}
			const who = s.toAct;
			if (who && (who !== meId || auto)) {
				const l = legalActions(s, who)!;
				const pick = <T,>(xs: T[]) => xs[Math.floor(random() * xs.length)]!;
				const slot = Math.floor(random() * 4);
				let intent: PeekIntent;
				if (l.stage === 'draw')
					intent =
						l.knock && random() < knockRate
							? { kind: 'knock' }
							: l.take && random() < 0.3
								? { kind: 'take' }
								: { kind: 'draw' };
				else if (l.stage === 'drawn')
					intent = random() < 0.5 ? { kind: 'toss' } : { kind: 'place', slot };
				else if (l.stage === 'taken') intent = { kind: 'place', slot };
				else if (l.stage === 'trade')
					intent = { kind: 'trade', slot, target: l.looked!.owner, theirs: l.looked!.slot };
				else if (l.power === 'lookMine') intent = { kind: 'look', target: who, slot };
				else if (l.power === 'swap')
					intent = { kind: 'trade', slot, target: pick(l.targets), theirs: slot };
				else intent = { kind: 'look', target: pick(l.targets), slot };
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
		<PeekTable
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
