// Peek's round-end rows: everyone still in by their total, lowest first (ties
// share a place), then whoever left the round.
import type { Card, PeekView } from '#lib/rules/client.ts';
import type { RoundEndRow } from '../table/RoundEnd.svelte';

export interface PeekRow extends RoundEndRow {
	cards: Card[] | null;
	total: number | null;
}

export function peekLineup(
	view: PeekView,
	meId: string | null,
	photos: Map<string, string | null>
): PeekRow[] {
	const r = view.phase === 'between' ? view.lastRound : null;
	if (!r) return [];
	const hands = new Map(r.hands.map((h) => [h.userId, h]));
	const won = new Map(r.winners.map((w) => [w.userId, w.amount]));
	const dealt = view.players.filter((p) => p.inRound);
	const totalOf = (id: string) => hands.get(id)?.total ?? (won.has(id) ? -1 : Infinity);
	const sorted = [...dealt].sort(
		(a, b) => +a.folded - +b.folded || totalOf(a.userId) - totalOf(b.userId)
	);
	return sorted.map((p) => {
		const me = p.userId === meId;
		const hand = hands.get(p.userId) ?? null;
		const knocked = r.knocker === p.userId;
		const note = p.folded
			? 'Left the round'
			: won.has(p.userId)
				? r.uncontested
					? 'Everyone else left'
					: knocked
						? 'Knocked and won'
						: 'Lowest'
				: knocked
					? r.penalty
						? `Knocked · paid ${r.penalty} more`
						: 'Knocked, not lowest'
					: '';
		return {
			userId: p.userId,
			name: me ? 'You' : p.name,
			photo: photos.get(p.userId) ?? null,
			place: p.folded
				? null
				: 1 + sorted.filter((q) => !q.folded && totalOf(q.userId) < totalOf(p.userId)).length,
			won: won.has(p.userId),
			takes: won.has(p.userId) ? `+${won.get(p.userId)}` : null,
			me,
			out: p.folded,
			note,
			cards: hand?.cards ?? null,
			total: hand?.total ?? null
		};
	});
}
