import type { Account, LoanOffer, MoneyEvent, SeatStatus } from '../bank';
import type { Card } from '../cards';
import type { NextDeal } from '../nextDeal';
import type { Chips } from '../chips';
import type { Category } from '../evaluator';

export interface Settings {
	startingChips: Chips;
	ante: number;
	blinds: { small: number; big: number } | null;
	/** the host's choice: every hand dealt is shown at the end, folded or not */
	showAll?: boolean;
	/** no betting before the flop: the hand opens with the flop dealt */
	skipPreflop?: boolean;
}

export type { ChipReason, GameResults, LoanOffer, PlayerResult, SeatStatus } from '../bank';

export interface Player extends Account {
	hole: Card[];
	inHand: boolean;
	folded: boolean;
	allIn: boolean;
	streetBet: number;
	contributed: number;
	needsAction: boolean;
	canRaise: boolean;
}

export type Phase = 'between' | 'preflop' | 'flop' | 'turn' | 'river' | 'ended';
export const BETTING_PHASES: Phase[] = ['preflop', 'flop', 'turn', 'river'];

export interface HandResult extends NextDeal {
	handNo: number;
	uncontested: boolean;
	winners: { userId: string; amount: number; category: Category | null; cards: Card[] }[];
	revealed: { userId: string; cards: Card[]; category: Category; best: Card[] }[];
	pocketed: number;
}

export interface HoldemState {
	settings: Settings;
	gameNo: number;
	handNo: number;
	phase: Phase;
	players: Player[];
	button: number | null;
	board: Card[];
	deck: Card[];
	pot: Chips;
	currentBet: number;
	minRaise: number;
	toAct: string | null;
	turnNo: number;
	turnStartedAt: number;
	dealer: { issued: number; lent: number; repaid: number; pocketed: number };
	lastHand: HandResult | null;
	/** Telly offering loans before hand `handNo + 1`: who, and until when (ms). */
	offer?: LoanOffer | null;
}

export type Intent =
	| { kind: 'fold' }
	| { kind: 'check' }
	| { kind: 'call' }
	| { kind: 'bet'; amount: number }
	| { kind: 'raise'; to: number }
	| { kind: 'allIn' }
	| { kind: 'borrow'; amount: number }
	| { kind: 'sitOut' }
	| { kind: 'return' }
	| { kind: 'show' }
	| { kind: 'skip' };

export type GameEvent = { only?: string } & (
	| {
			t: 'hand';
			handNo: number;
			button: number;
			/** in deal order, from the button's left */
			dealt: string[];
	  }
	| { t: 'hole'; cards: Card[] }
	| {
			t: 'act';
			userId: string;
			kind: string;
			amount?: number;
			allIn?: boolean;
			/** A fold when checking was free. */
			free?: boolean;
			/** A fold nobody chose: the turn timed out or the player left. */
			forced?: boolean;
	  }
	| { t: 'board'; street: Phase; cards: Card[] }
	| { t: 'reveal'; userId: string; cards: Card[]; category: Category; best: Card[] }
	| { t: 'win'; userId: string; amount: number; category: Category | null; uncontested: boolean }
	| MoneyEvent
	| { t: 'handEnd'; handNo: number }
	| { t: 'seat'; userId: string; status: SeatStatus; seat: number | null }
	| { t: 'gameEnd' }
);

export type Result<T> = { ok: true; value: T; events: GameEvent[] } | { ok: false; code: string };
