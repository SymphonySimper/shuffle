<!--
	Dev only: the real table, fed by the real rules engine, so layouts can be
	checked at any player count, as a player or a spectator, at any street.
	/dev/table?n=6&at=flop&bets&spec   (at: preflop | flop | turn | river | show | fold)
	  (fold: everyone folds to one player; &hidden: the host turned show all cards off)
	/dev/table?n=4&at=river&finish&debt  a second in, the hand plays out live (&finish=fold: by folds)
	  (&debt: everyone owes Telly 100, so the winner pays some back)
	/dev/table?n=6&allin=2               then the next 2 players to act go all in, a second apart
	  (allin=you: the others check or call until it's your turn, then you go all in)
	/dev/table?n=4&at=show&spec&ready=2  then 2 players vote for the next hand, a second apart
	  (SEE TABLE: Telly counts down and their seats get a tick)
	/dev/table?n=4&offer=you             you are broke before a hand: Telly's loan offer
	  (offer=other: the next player is the broke one, as everyone else sees it)
	/dev/table?n=6&live                 plays hands by itself, with every animation
	  (&pace=1400 ms between actions, &folds=0.2 chance a player folds)
-->
<script lang="ts">
	import { page } from '$app/state';
	import { untrack } from 'svelte';
	import type { Id } from '#convex/_generated/dataModel.js';
	import type { Commit } from '#lib/client/feed.svelte.ts';
	import { deriveDeck } from '#lib/rules/deck.ts';
	import {
		act,
		beforeHand,
		createGame,
		legalActions,
		startDealClock,
		startHand
	} from '#lib/rules/holdem/engine.ts';
	import { DEFAULT_SETTINGS } from '#lib/rules/holdem/settings.ts';
	import type { GameEvent, HoldemState, Intent } from '#lib/rules/holdem/types.ts';
	import { publicView, seatView } from '#lib/rules/holdem/views.ts';
	import Table from '#lib/ui/Table.svelte';

	const NAMES = ['You', 'Bilal', 'Chitra', 'Dev', 'Esha', 'Farah', 'Gopal', 'Hari'];
	const q = page.url.searchParams;
	const n = Math.min(8, Math.max(2, Number(q.get('n') ?? 5)));
	const spectator = q.has('spec');
	const at = q.get('at') ?? 'flop';
	const withBets = q.has('bets');
	const live = q.has('live');
	const pace = Number(q.get('pace') ?? 1400);
	const folds = Number(q.get('folds') ?? 0.2);
	const ids = NAMES.slice(0, n).map((_, i) => `p${i}`);
	const seed = (q.get('seed') ?? 'c0ffee').padEnd(64, '7');
	const meId = spectator ? 'watcher' : 'p0';
	/** the live table deals sooner than a real one, which waits for everyone's NEXT HAND */
	const BETWEEN_MS = 9000;

	function fresh(): HoldemState {
		const s = createGame(
			{
				...DEFAULT_SETTINGS,
				showAll: !q.has('hidden'),
				skipPreflop: at !== 'preflop' && DEFAULT_SETTINGS.skipPreflop
			},
			1,
			ids.map((userId, i) => ({ userId, name: NAMES[i]!, seat: i }))
		);
		if (q.has('debt')) for (const p of s.players) Object.assign(p, { debt: 100, borrowed: 100 });
		return s;
	}

	function staged(): HoldemState {
		let s = fresh();
		const r = startHand(s, deriveDeck(seed, 1, 1), 1000);
		if (!r.ok) throw new Error(r.code);
		s = r.value;
		const target = at === 'show' || at === 'fold' ? 'between' : at;
		let betsPlaced = 0;
		for (let guard = 0; guard < 200 && s.phase !== target && s.toAct; guard++) {
			const who = s.toAct;
			const l = legalActions(s, who)!;
			const intent: Intent =
				at === 'fold' ? { kind: 'fold' } : l.canCheck ? { kind: 'check' } : { kind: 'call' };
			const r2 = act(s, who, intent, 2000 + guard);
			if (!r2.ok) throw new Error(r2.code);
			s = r2.value;
		}
		if (withBets && s.toAct && s.phase === target) {
			for (let guard = 0; guard < n - 1 && s.toAct; guard++) {
				const who = s.toAct;
				const l = legalActions(s, who)!;
				const intent: Intent =
					betsPlaced === 0 && l.canBet
						? { kind: 'bet', amount: 10 }
						: betsPlaced === 0 && l.canRaise
							? { kind: 'raise', to: l.minTo }
							: { kind: 'call' };
				const r2 = act(s, who, intent, 9000 + guard);
				if (!r2.ok) break;
				s = r2.value;
				betsPlaced++;
			}
		}
		return s;
	}

	const offerTo = q.get('offer');
	function offered(): HoldemState {
		const s = fresh();
		const broke = s.players[offerTo === 'you' ? 0 : 1]!;
		broke.stack = broke.stack.map(() => 0) as typeof broke.stack;
		return beforeHand(s, Date.now()).value;
	}

	let game = $state.raw<HoldemState>(live ? fresh() : offerTo ? offered() : staged());
	let commits = $state.raw<Commit[]>([]);
	let commitNo = 0;
	const view = $derived(publicView(game));
	const seat = $derived(spectator ? null : seatView(game, meId));
	const avatars = new Map(ids.map((id) => [id, null]));

	function commit(next: HoldemState, events: GameEvent[]) {
		const mine = events.filter((e) => !e.only || e.only === meId);
		commits = [...commits, { no: ++commitNo, at: Date.now(), events: mine }].slice(-20);
		game = startDealClock(next, Date.now());
	}

	const allInArg = q.get('allin');
	const allIns = allInArg === 'you' ? 1 : Number(allInArg ?? 0);
	$effect(() => {
		if (live || !allIns) return;
		const timers = Array.from({ length: allIns }, (_, i) =>
			setTimeout(
				() => {
					while (allInArg === 'you' && game.toAct && game.toAct !== meId) {
						const l = legalActions(game, game.toAct)!;
						const r = act(game, game.toAct, { kind: l.canCheck ? 'check' : 'call' }, Date.now());
						if (!r.ok) return;
						commit(r.value, r.events);
					}
					const who = game.toAct;
					const r = who && act(game, who, { kind: 'allIn' }, Date.now());
					if (r && r.ok) commit(r.value, r.events);
				},
				1200 + i * 1000
			)
		);
		return () => timers.forEach(clearTimeout);
	});

	const finish = q.get('finish');
	$effect(() => {
		if (live || finish === null) return;
		const t = setTimeout(() => {
			while (game.toAct) {
				const l = legalActions(game, game.toAct)!;
				const kind = finish === 'fold' ? 'fold' : l.canCheck ? 'check' : 'call';
				const r = act(game, game.toAct, { kind }, Date.now());
				if (!r.ok) return;
				commit(r.value, r.events);
			}
		}, 1200);
		return () => clearTimeout(t);
	});

	const readyCount = Number(q.get('ready') ?? 0);
	$effect(() => {
		if (live || !readyCount) return;
		const voters = untrack(() => game.players)
			.filter((p) => p.userId !== meId)
			.slice(-readyCount);
		const timers = voters.map((p, i) =>
			setTimeout(
				() => {
					const r = act(game, p.userId, { kind: 'skip' }, Date.now());
					if (r.ok) commit(r.value, r.events);
				},
				1000 + i * 1000
			)
		);
		return () => timers.forEach(clearTimeout);
	});

	$effect(() => {
		if (!live) return;
		let handNo = 0;
		let t: ReturnType<typeof setTimeout>;
		let rnd = 7;
		const random = () => ((rnd = (rnd * 16807) % 2147483647) - 1) / 2147483646;
		const step = () => {
			const s = game;
			if (s.phase === 'between') {
				const r = startHand(s, deriveDeck(seed, 1, ++handNo), Date.now());
				if (!r.ok) return;
				commit(r.value, r.events);
				t = setTimeout(step, 6000);
				return;
			}
			const who = s.toAct;
			if (!who) return;
			const l = legalActions(s, who)!;
			const roll = random();
			const intent: Intent =
				!l.canCheck && roll < folds
					? { kind: 'fold' }
					: l.canCheck && roll > 0.85 && l.canBet
						? { kind: 'bet', amount: 10 }
						: l.canCheck
							? { kind: 'check' }
							: { kind: 'call' };
			const r = act(s, who, intent, Date.now());
			if (!r.ok) return;
			commit(r.value, r.events);
			t = setTimeout(step, r.value.phase === 'between' ? BETWEEN_MS : pace);
		};
		t = setTimeout(step, 600);
		return () => clearTimeout(t);
	});
</script>

<!-- a production build has them only when built with VITE_DEV_PAGES=1, to measure on a phone -->
{#if import.meta.env.DEV || import.meta.env.VITE_DEV_PAGES}
	<div class="lounge shell">
		<div class="bar"></div>
		<Table roomId={'dev' as Id<'rooms'>} gameId="dev" {view} {commits} {seat} {meId} {avatars} />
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
