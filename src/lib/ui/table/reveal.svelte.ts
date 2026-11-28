// The end of a hand or round you watched, the same in every game: the table
// plays it out first (poker's last board cards, the hands turning up, the pot
// going to the winner), the lights on the winner, a moment to take it in, then
// Telly pulls the round-end screen up out of his own.
import { quality } from '#lib/client/quality.svelte.ts';

/** the winner's moment: poker's beam carries the pot over it */
const CARRY_MS = 1300;
/** a moment to see who won at the table */
const LOOK_MS = 2600;
/** with low effects nothing moves: just long enough to see the hands */
const LOOK_LOW_MS = 3000;
/** Telly presenting, before the screen grows out of his */
const PRESENT_MS = 1000;
/** for the deal and chip events of the last commit to queue their moves */
const SETTLE_MS = 300;

/** Where the game is: the hand or round that just ended, the one in play, and Telly's loan offer. */
export interface RevealAt {
	/** null while one is in play */
	ended: number | null;
	/** null between hands */
	playing: number | null;
	offer?: boolean;
}

export class Reveal {
	/** the hand whose winners the lights are on: from the pot leaving till the showdown */
	spot = $state(-1);
	/** the hand whose showdown Telly is pulling up */
	presenting = $state(-1);
	/** the hand whose showdown screen may show */
	shown = $state(-1);
	/** the hand Telly made his loan offer after: the deal is next, the showdown doesn't come back */
	offered = $state(-1);

	/** `busyUntil`: when the table is done playing the hand out (poker's beam) */
	constructor(at: () => RevealAt, busyUntil: () => number = () => 0) {
		let liveHand = -1;
		$effect(() => {
			const playing = at().playing;
			if (playing !== null) liveHand = playing;
		});
		const ended = $derived(at().ended);
		$effect(() => {
			if (ended !== null && at().offer) this.offered = ended;
		});
		$effect(() => {
			const h = ended;
			if (h === null || h === this.shown) return;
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
