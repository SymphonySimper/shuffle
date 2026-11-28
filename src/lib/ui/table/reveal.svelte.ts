// The end of a hand you watched: the table plays it out first (Telly deals
// the last board cards, the hands turn up, the pot goes to the winner), a
// moment to take it in, then Telly pulls the showdown screen up out of his own.
import { quality } from '#lib/client/quality.svelte.ts';
import type { PublicView } from '#lib/rules/client.ts';

/** the beam carrying the pot to the winner */
const CARRY_MS = 1300;
/** a moment to see who won at the table */
const LOOK_MS = 2600;
/** with low effects nothing moves: just long enough to see the hands */
const LOOK_LOW_MS = 3000;
/** Telly presenting, before the screen grows out of his */
const PRESENT_MS = 1000;
/** for the deal and chip events of the last commit to queue their moves */
const SETTLE_MS = 300;

export class Reveal {
	/** when the last hand ended, as this screen saw it */
	endedAt = $state(0);
	/** the hand whose winners the lights are on: from the pot leaving till the showdown */
	spot = $state(-1);
	/** the hand whose showdown Telly is pulling up */
	presenting = $state(-1);
	/** the hand whose showdown screen may show */
	shown = $state(-1);
	/** the hand Telly made his loan offer after: the deal is next, the showdown doesn't come back */
	offered = $state(-1);

	/** `busyUntil`: when the beam is done with the board and the bets */
	constructor(view: () => PublicView, busyUntil: () => number) {
		let liveHand = -1;
		$effect(() => {
			if (view().phase !== 'between') liveHand = view().handNo;
		});
		const ended = $derived(view().phase === 'between' ? (view().lastHand?.handNo ?? null) : null);
		$effect(() => {
			if (ended !== null && view().offer) this.offered = ended;
		});
		$effect(() => {
			const h = ended;
			if (h === null || h === this.shown) return;
			this.endedAt = Date.now();
			// came in on it (a reload, joining late): nothing left to play out
			if (h !== liveHand) return void (this.shown = h);
			let spot: ReturnType<typeof setTimeout> | undefined;
			let t = setTimeout(() => {
				const busy = quality.low ? 0 : Math.max(0, busyUntil() - Date.now());
				spot = setTimeout(() => (this.spot = h), busy);
				const wait = quality.low ? LOOK_LOW_MS - SETTLE_MS : busy + CARRY_MS + LOOK_MS;
				t = setTimeout(() => {
					this.presenting = h;
					t = setTimeout(() => (this.shown = h), PRESENT_MS);
				}, wait);
			}, SETTLE_MS);
			return () => (clearTimeout(t), clearTimeout(spot));
		});
	}
}
