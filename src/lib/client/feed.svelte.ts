/**
 * Replays the numbered commits the server keeps on each view. A phone that is
 * up to date animates each new commit in order; one that missed more than the
 * server keeps jumps straight to the current view. On first load only the last
 * few seconds are animated.
 */
import type { GameEvent } from '#lib/rules/client.ts';

export interface Commit {
	no: number;
	at: number;
	events: GameEvent[];
}

/** Commits newer than this when the table first appears are still animated. */
const JUST_NOW_MS = 4_000;

export class CommitFeed {
	#lastSeen = 0;
	#gameId: string | null = null;
	constructor(private play: (events: GameEvent[]) => void) {}

	ingest(gameId: string, commits: Commit[], now = Date.now()) {
		if (commits.length === 0) return;
		const newest = commits[commits.length - 1]!.no;
		if (gameId !== this.#gameId || this.#lastSeen === 0) {
			// First look at this game: still play what happened in the last few seconds
			// (the first deal lands as the table appears), but not older history.
			this.#gameId = gameId;
			this.#lastSeen = newest;
			for (const c of commits) if (now - c.at < JUST_NOW_MS) this.play(c.events);
			return;
		}
		const fresh = commits.filter((c) => c.no > this.#lastSeen);
		if (fresh.length === 0) return;
		if (fresh[0]!.no > this.#lastSeen + 1 && !commits.some((c) => c.no === this.#lastSeen)) {
			// Missed too much: skip the animations.
			this.#lastSeen = newest;
			return;
		}
		for (const c of fresh) this.play(c.events);
		this.#lastSeen = newest;
	}
}
