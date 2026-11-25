import type { Color } from './cards';

export interface PileSettings {
	game: 'pileup';
	/** a draw card can go on a draw card, and whoever can't add to it takes the lot */
	pileUps: boolean;
	/** a 7 swaps hands with someone, a 0 passes every hand along */
	sevenZero: boolean;
	/** the player a spin hits names the colour (off: whoever plays it does) */
	spinVictimPicks: boolean;
	/** holding this many cards knocks you out of the round */
	outAt: number;
}

export type SeatStatus = 'active' | 'sitting_out' | 'left' | 'kicked';

export interface PilePlayer {
	userId: string;
	name: string;
	seat: number | null;
	status: SeatStatus;
	/** card ids, in the order they came */
	hand: number[];
	/** dealt into this round */
	inRound: boolean;
	/** knocked out of this round for holding too many cards */
	out: boolean;
	/** rounds won this game */
	wins: number;
}

export type Phase = 'between' | 'playing' | 'ended';
/**
 * Where the turn is: playing a card (or drawing), deciding on the card you just
 * drew, or naming the colour a spin makes you flip for.
 */
export type Stage = 'play' | 'drawn' | 'pick';

export interface RoundResult {
	roundNo: number;
	winner: string | null;
	out: string[];
	/** who has asked to deal the next round now */
	skipped?: string[];
}

export interface PileState {
	settings: PileSettings;
	/** shuffles the discards back into the draw pile when it runs out */
	key: string;
	gameNo: number;
	roundNo: number;
	phase: Phase;
	players: PilePlayer[];
	/** the draw pile, top card first */
	draw: number[];
	/** the discard pile, top card last */
	discard: number[];
	/** the colour to match; a wild sets it */
	color: Color | null;
	direction: 1 | -1;
	toAct: string | null;
	turnNo: number;
	turnStartedAt: number;
	stage: Stage;
	/** the card just drawn that may be played straight away */
	drawn: number | null;
	/** cards piled up for the next player to take, and the smallest draw card that adds to it */
	pending: number;
	lastDraw: number;
	/** who started the last round: the next one starts with the seat after */
	starter: number | null;
	reshuffles: number;
	lastRound: RoundResult | null;
}

export type PileIntent =
	| { kind: 'play'; card: number; color?: Color; target?: string }
	| { kind: 'draw' }
	| { kind: 'take' }
	| { kind: 'keep' }
	| { kind: 'pick'; color: Color }
	| { kind: 'sitOut' }
	| { kind: 'return' }
	| { kind: 'skip' };

export type PileEvent = { only?: string } & (
	| { t: 'round'; roundNo: number; dealt: string[]; top: number }
	| { t: 'play'; userId: string; card: number; color: Color | null }
	/** cards from the draw pile into a hand; `cards` only on that player's own copy */
	| {
			t: 'drew';
			userId: string;
			count: number;
			reason: 'draw' | 'take' | 'spin' | 'hit';
			cards?: number[];
	  }
	| { t: 'pileUp'; total: number }
	| { t: 'skipped'; userId: string }
	| { t: 'reverse'; direction: 1 | -1 }
	| { t: 'skipAll'; userId: string }
	| { t: 'swap'; userId: string; with: string }
	| { t: 'passHands'; direction: 1 | -1 }
	| { t: 'dump'; userId: string; cards: number[] }
	| { t: 'spin'; userId: string; color: Color; flipped: number[] }
	| { t: 'keep'; userId: string }
	| { t: 'out'; userId: string; count: number }
	| { t: 'reshuffle'; count: number }
	| { t: 'roundEnd'; roundNo: number; winner: string | null }
	| { t: 'seat'; userId: string; status: SeatStatus; seat: number | null }
	| { t: 'gameEnd' }
);

export type PileResult<T> =
	{ ok: true; value: T; events: PileEvent[] } | { ok: false; code: string };
