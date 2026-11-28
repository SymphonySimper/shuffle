// When the next hand or round is dealt, the same in every game: it waits for
// everyone's NEXT HAND (or NEXT ROUND), for as long as it takes. Once half the
// active players are ready the rest get DEAL_CLOCK_MS; everyone ready deals at once.

export const DEAL_CLOCK_MS = 60_000;

/** What every game keeps about its last hand or round, for the next deal. */
export interface NextDeal {
	/** who tapped NEXT HAND */
	skipped?: string[];
	/** when it is dealt anyway: set once half the table is ready (ms) */
	dealAt?: number;
}

interface Table {
	phase: string;
	players: { userId: string; status: string; seat: number | null }[];
}

const active = (t: Table) => t.players.filter((p) => p.status === 'active' && p.seat !== null);

export function everyoneReady(t: Table, last: NextDeal | null): boolean {
	const ready = last?.skipped ?? [];
	const players = active(t);
	return (
		t.phase === 'between' && players.length > 0 && players.every((p) => ready.includes(p.userId))
	);
}

/** `last` with the clock started if half the table is ready; the same object when nothing changes. */
export function withDealClock<T extends NextDeal>(t: Table, last: T | null, now: number): T | null {
	if (t.phase !== 'between' || !last || last.dealAt !== undefined) return last;
	const players = active(t);
	const ready = players.filter((p) => last.skipped?.includes(p.userId)).length;
	if (!players.length || ready * 2 < players.length) return last;
	return { ...last, dealAt: now + DEAL_CLOCK_MS };
}

/**
 * When the next deal is due (0: now), or null while the table waits for players.
 * `underway`: the deal has already begun (poker's loan offer goes first).
 */
export function dealDue(t: Table, last: NextDeal | null, underway = false): number | null {
	if (t.phase !== 'between') return null;
	if (!last || underway || everyoneReady(t, last)) return 0;
	return last.dealAt ?? null;
}
