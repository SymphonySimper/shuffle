import type { Account, LoanOffer, MoneyEvent, SeatStatus } from '../bank';
import type { Card } from '../cards';
import type { Chips } from '../chips';
import type { NextDeal } from '../nextDeal';

export interface PeekSettings {
	game: 'peek';
	startingChips: Chips;
	/** everyone dealt in pays it; a knock that doesn't win pays twice it more */
	ante: number;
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

export interface PeekPlayer extends Account {
	/** four face down, in slots 0 to 3; empty when not dealt in */
	cards: Card[];
	/** which of their own four they have seen */
	known: boolean[];
	inRound: boolean;
	/** left the round (sat out, left, timed out): their cards and ante are gone */
	folded: boolean;
	/** chips put in the pot this round */
	contributed: number;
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
	winners: { userId: string; amount: number }[];
	/** everyone still in, cards up */
	hands: PeekHand[];
	/** what a knock that didn't win paid in */
	penalty: number;
	pocketed: number;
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
	pot: Chips;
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
	dealer: { issued: number; lent: number; repaid: number; pocketed: number };
	offer?: LoanOffer | null;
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
	| { kind: 'borrow'; amount: number }
	| { kind: 'sitOut' }
	| { kind: 'return' }
	| { kind: 'skip' };

export type PeekEvent = { only?: string } & (
	| MoneyEvent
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
	| { t: 'win'; userId: string; amount: number }
	| { t: 'roundEnd'; roundNo: number }
	| { t: 'seat'; userId: string; status: SeatStatus; seat: number | null }
	| { t: 'gameEnd' }
);

export type PeekResult<T> =
	{ ok: true; value: T; events: PeekEvent[] } | { ok: false; code: string };
