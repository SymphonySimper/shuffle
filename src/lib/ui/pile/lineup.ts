// Pile-Up's round-end rows: the winner, then everyone still in by the fewest
// cards left (ties share a place), then whoever was knocked out.
import type { PileView } from '#lib/rules/client.ts';
import type { RoundEndRow } from '../table/RoundEnd.svelte';

const cardsLeft = (n: number) => `${n} card${n === 1 ? '' : 's'} left`;

export function pileLineup(
	view: PileView,
	meId: string | null,
	photos: Map<string, string | null>
): RoundEndRow[] {
	const result = view.phase === 'between' ? view.lastRound : null;
	if (!result) return [];
	const dealt = view.players.filter((p) => p.inRound || p.userId === result.winner);
	const rank = (p: (typeof dealt)[number]) =>
		p.userId === result.winner ? -1 : p.out ? Infinity : p.count;
	const sorted = [...dealt].sort((a, b) => rank(a) - rank(b));
	return sorted.map((p) => {
		const won = p.userId === result.winner;
		const me = p.userId === meId;
		return {
			userId: p.userId,
			name: me ? 'You' : p.name,
			photo: photos.get(p.userId) ?? null,
			place: p.out ? null : 1 + sorted.filter((q) => !q.out && rank(q) < rank(p)).length,
			won,
			takes: won ? `${p.wins} WIN${p.wins === 1 ? '' : 'S'}` : null,
			me,
			out: p.out,
			note: won
				? p.count === 0
					? 'Played their last card'
					: 'Last one standing'
				: p.out
					? `Knocked out at ${view.settings.outAt} cards`
					: cardsLeft(p.count)
		};
	});
}
