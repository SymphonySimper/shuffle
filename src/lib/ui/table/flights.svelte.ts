// Cards and chips flying across the screen: dealt cards, bets, winnings.
// They fly over everything, in screen px, drawn by Flights.svelte.
import { quality } from '#lib/client/quality.svelte.ts';
import type { Pt } from './geometry';

export interface Flight {
	id: number;
	kind: 'chip' | 'card';
	/** a chip's denomination */
	d: number;
	/** a card's face, when it flies face up */
	card?: number | null;
	from: Pt;
	to: Pt;
	startScale?: number;
	endScale: number;
	/** how flat a chip lies (1: facing you), at the start and the end */
	startSq?: number;
	endSq?: number;
	/** ms before it leaves */
	delay: number;
	rot?: number;
	/** pushed along the felt rather than thrown */
	slide?: boolean;
	done?: () => void;
}

let ids = 0;
/** A fresh id for anything the table keeps in a keyed list. */
export const uid = () => ++ids;

/** how flat a chip lies on the felt */
export const LIE = 0.72;
export const flyMs = () => (quality.low ? 180 : 360);
export const dealFlyMs = () => (quality.low ? 180 : 420);

export class Flights {
	list = $state.raw<Flight[]>([]);

	add(...flights: Omit<Flight, 'id'>[]) {
		this.list = [...this.list, ...flights.map((f) => ({ ...f, id: uid() }))];
	}
	landed(id: number) {
		this.list = this.list.filter((f) => f.id !== id);
	}
}
