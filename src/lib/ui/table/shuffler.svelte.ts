// Telly's shuffle before a deal, for every game: his beam lifts the deck
// (ShuffleDeck, drawn while `on`), shuffles it in the air and sets it down.
import { quality } from '#lib/client/quality.svelte.ts';
import { play } from '#lib/client/sound.svelte.ts';
import type { Beam, Dealer } from './dealer.svelte';
import type { Pt } from './geometry';
import { RISE_S, SETTLE_S, type ShuffleBeam } from './ShuffleDeck.svelte';

/** seconds of the shuffle's own moves */
export const SHUFFLE_MOVES = 1.3;
export const shuffleMs = () => (quality.low ? 300 : (RISE_S + SHUFFLE_MOVES + SETTLE_S) * 1000);

export class Shuffler {
	on = $state(false);
	#deck: ShuffleBeam | null = null;

	/** The ShuffleDeck in the air tells the beam what to follow. */
	ready(d: ShuffleBeam | null) {
		this.#deck = d;
	}

	/** Starts the shuffle; how long it takes. */
	start(): number {
		const ms = shuffleMs();
		this.on = true;
		play('shuffle', { volume: 0.8 });
		setTimeout(() => ((this.on = false), (this.#deck = null)), ms);
		return ms;
	}

	/** His beam on the deck at `at` (or `rest`, the deck's own cards) through the shuffle; release it once dealt. */
	hold(dealer: Dealer, at: Pt, rest: () => Iterable<Element>, ms: number): Beam | null {
		const beam = dealer.grab(() => this.#deck?.aim() ?? at, {
			halo: 16,
			hold: () => this.#deck?.cards() ?? rest(),
			cover: () => this.#deck?.cover() ?? []
		});
		dealer.look(at[0]);
		(['load1', 'load2', 'load3'] as const).forEach((f, i) =>
			setTimeout(() => dealer.show(f), (i / 3) * ms)
		);
		return beam;
	}
}
