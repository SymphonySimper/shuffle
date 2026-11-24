<!--
	Dev only: the real table, fed by the real rules engine, so layouts can be
	checked at any player count, as a player or a spectator, at any street.
	/dev/table?n=6&at=flop&bets&spec   (at: preflop | flop | turn | river | show)
-->
<script lang="ts">
	import { page } from '$app/state';
	import type { Id } from '#convex/_generated/dataModel.js';
	import { deriveDeck } from '#lib/rules/deck.ts';
	import { act, createGame, legalActions, startHand } from '#lib/rules/holdem/engine.ts';
	import { DEFAULT_SETTINGS } from '#lib/rules/holdem/settings.ts';
	import type { HoldemState, Intent } from '#lib/rules/holdem/types.ts';
	import { publicView, seatView } from '#lib/rules/holdem/views.ts';
	import Table from '#lib/ui/Table.svelte';

	const NAMES = ['You', 'Bilal', 'Chitra', 'Dev', 'Esha', 'Farah', 'Gopal', 'Hari'];
	const q = page.url.searchParams;
	const n = Math.min(8, Math.max(2, Number(q.get('n') ?? 5)));
	const spectator = q.has('spec');
	const at = q.get('at') ?? 'flop';
	const withBets = q.has('bets');
	const ids = NAMES.slice(0, n).map((_, i) => `p${i}`);

	function play(): HoldemState {
		let s = createGame(
			DEFAULT_SETTINGS,
			1,
			ids.map((userId, i) => ({ userId, name: NAMES[i]!, seat: i }))
		);
		const seed = (q.get('seed') ?? 'c0ffee').padEnd(64, '7');
		const r = startHand(s, deriveDeck(seed, 1, 1), 1000);
		if (!r.ok) throw new Error(r.code);
		s = r.value;
		const target = at === 'show' ? 'between' : at;
		let betsPlaced = 0;
		for (let guard = 0; guard < 200 && s.phase !== target && s.toAct; guard++) {
			const who = s.toAct;
			const l = legalActions(s, who)!;
			const intent: Intent = l.canCheck ? { kind: 'check' } : { kind: 'call' };
			const r2 = act(s, who, intent, 2000 + guard);
			if (!r2.ok) throw new Error(r2.code);
			s = r2.value;
		}
		// leave some bets lying on the felt
		if (withBets && s.toAct && s.phase === target) {
			const order: string[] = [];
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
				order.push(who);
			}
		}
		return s;
	}
	const state = play();
	const view = publicView(state);
	const meId = spectator ? 'watcher' : 'p0';
	const seat = spectator ? null : seatView(state, meId);
	const avatars = new Map(ids.map((id) => [id, null]));
</script>

{#if import.meta.env.DEV}
	<div class="lounge shell">
		<div class="bar"></div>
		<Table roomId={'dev' as Id<'rooms'>} gameId="dev" {view} commits={[]} {seat} {meId} {avatars} />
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
