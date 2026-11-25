// The showdown's rows: every hand that was shown, best first.
import { describeShowdown, rankShowdown, type PublicView } from '#lib/rules/client.ts';
import type { ShowdownRow } from './Showdown.svelte';

export function lineupOf(
	view: PublicView,
	meId: string | null,
	photos: Map<string, string | null>
): ShowdownRow[] {
	const result = view.phase === 'between' ? view.lastHand : null;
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
			name: r.userId === meId ? 'You' : (p?.name ?? ''),
			photo: photos.get(r.userId) ?? null,
			cards: r.cards,
			hand: named.get(r.userId) ?? p?.shownName ?? '',
			won: won.get(r.userId) ?? 0,
			place: places.get(r.userId) ?? full.length + 1,
			me: r.userId === meId
		}))
		.sort((a, b) => a.place - b.place || b.won - a.won);
}
