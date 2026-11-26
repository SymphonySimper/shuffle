// The showdown's rows: everyone dealt into the hand, the hands still in best
// first, then whoever folded. A hand nobody had to show stays face down, except
// to its own player (`secret`), who may turn it up.
import { describeShowdown, rankShowdown, type Card, type PublicView } from '#lib/rules/client.ts';
import type { ShowdownRow } from './Showdown.svelte';

export function lineupOf(
	view: PublicView,
	meId: string | null,
	photos: Map<string, string | null>,
	myHole: Card[]
): ShowdownRow[] {
	const result = view.phase === 'between' ? view.lastHand : null;
	if (!result) return [];
	const won = new Map(result.winners.map((w) => [w.userId, w.amount]));
	const shown = new Map(result.revealed.map((r) => [r.userId, r.cards]));
	const dealt = view.players.filter((p) => p.inHand && (p.seat !== null || won.has(p.userId)));
	const ranked = dealt.filter((p) => !p.folded && p.shownBest);
	const bests = ranked.map((p) => p.shownBest!);
	const named = new Map(describeShowdown(bests).map((n, i) => [ranked[i]!.userId, n]));
	const places = new Map(rankShowdown(bests).map((n, i) => [ranked[i]!.userId, n]));
	return dealt
		.map((p) => {
			const me = p.userId === meId;
			const cards = shown.get(p.userId) ?? null;
			const secret = !cards && !p.folded && me && myHole.length === 2;
			const hand = p.folded
				? cards
					? `Folded · ${p.shownName}`
					: 'Folded'
				: (named.get(p.userId) ??
					(cards ? p.shownName : result.uncontested ? 'Everyone else folded' : null) ??
					'');
			return {
				userId: p.userId,
				name: me ? 'You' : p.name,
				photo: photos.get(p.userId) ?? null,
				cards: cards ?? (secret ? myHole : null),
				hand,
				won: won.get(p.userId) ?? 0,
				place: p.folded
					? null
					: (places.get(p.userId) ?? (won.has(p.userId) ? 1 : ranked.length + 1)),
				me,
				folded: p.folded,
				secret
			};
		})
		.sort((a, b) => +a.folded - +b.folded || (a.place ?? 0) - (b.place ?? 0) || b.won - a.won);
}
