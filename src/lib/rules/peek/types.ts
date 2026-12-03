import type { SeatStatus } from '../bank';
import type { Card } from '../cards';
import type { NextDeal } from '../nextDeal';

export interface PeekSettings {
	game: 'peek';
}

/** What a card thrown away straight from the deck lets you do. */
export type Power = 'lookMine' | 'lookTheirs' | 'swap' | 'lookSwap';

/** One of the four cards in front of someone. */
export interface Spot {
	owner: string;
	slot: number;
}

/** A card you were shown (your opening two, or a look): yours to remember. */
export interface Glimpse extends Spot {
	card: Card;
}

export interface PeekPlayer {
	userId: string;
	name: string;
	seat: number | null;
	status: SeatStatus;
	/** rounds won this game */
	wins: number;
	/** four face down, in slots 0 to 3; empty when not dealt in */
	cards: Card[];
	/** which of their own four they have seen */
	known: boolean[];
	inRound: boolean;
	/** left the round (sat out, left, timed out): their cards are gone */
	folded: boolean;
	/** what they were last shown, till their next turn starts */
	glimpses: Glimpse[];
}

export type Phase = 'between' | 'playing' | 'ended';
/**
 * Where the turn is: drawing (or knocking), holding a card from the deck (put
 * it in or throw it away), holding the pile's top card (put it in), using the
 * power of the card just thrown away, or the black king's swap after its look.
 */
export type Stage = 'draw' | 'drawn' | 'taken' | 'power' | 'trade';

export interface PeekHand {
	userId: string;
	cards: Card[];
	total: number;
}

export interface PeekRound extends NextDeal {
	roundNo: number;
	knocker: string | null;
	/** everyone else left the round */
	uncontested: boolean;
	/** the lowest total, all of them on a tie: each wins the round */
	winners: string[];
	/** everyone still in, cards up */
	hands: PeekHand[];
}

export interface PeekState {
	settings: PeekSettings;
	/** shuffles the discards back into the deck when it runs out */
	key: string;
	gameNo: number;
	roundNo: number;
	phase: Phase;
	players: PeekPlayer[];
	/** the deck, top card first */
	deck: Card[];
	/** the discard pile, top card last */
	discard: Card[];
	toAct: string | null;
	turnNo: number;
	turnStartedAt: number;
	stage: Stage;
	/** the card in the hand of whoever is to act */
	held: Card | null;
	/** a black king's look, waiting for the swap */
	looked: Spot | null;
	knocker: string | null;
	/** after a knock: who still gets their last turn */
	lastTurns: string[];
	/** who went first last round: the next round starts with the seat after */
	starter: number | null;
	reshuffles: number;
	lastRound: PeekRound | null;
}

export type PeekIntent =
	| { kind: 'draw' }
	| { kind: 'take' }
	| { kind: 'knock' }
	| { kind: 'place'; slot: number }
	| { kind: 'toss' }
	| { kind: 'look'; target: string; slot: number }
	| { kind: 'trade'; slot: number; target: string; theirs: number }
	| { kind: 'pass' }
	| { kind: 'sitOut' }
	| { kind: 'return' }
	| { kind: 'skip' };

export type PeekEvent = { only?: string } & (
	| { t: 'round'; roundNo: number; dealt: string[]; top: Card }
	| { t: 'drew'; userId: string; from: 'deck' | 'pile' }
	/** the held card went into `slot`; the card that was there went face up on the pile */
	| { t: 'placed'; userId: string; slot: number; out: Card }
	| { t: 'tossed'; userId: string; card: Card; power: Power | null }
	| { t: 'looked'; userId: string; at: Spot }
	| { t: 'traded'; userId: string; a: Spot; b: Spot }
	| { t: 'passed'; userId: string }
	| { t: 'knock'; userId: string }
	| { t: 'fold'; userId: string }
	| { t: 'reshuffle'; count: number }
	| { t: 'reveal'; hands: PeekHand[] }
	| { t: 'win'; userId: string }
	| { t: 'roundEnd'; roundNo: number }
	| { t: 'seat'; userId: string; status: SeatStatus; seat: number | null }
	| { t: 'gameEnd' }
);

export type PeekResult<T> =
	{ ok: true; value: T; events: PeekEvent[] } | { ok: false; code: string };
