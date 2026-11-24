import type { Card } from '../cards';
import type { Chips } from '../chips';
import type { Category } from '../evaluator';

export interface Settings {
	/** Starting chips per player, as counts of 5, 10, 25, 50. */
	startingChips: Chips;
	/** Ante every dealt player posts each hand (0 for none). */
	ante: number;
	/** Blinds, or null for ante-only play. */
	blinds: { small: number; big: number } | null;
}

export type SeatStatus = 'active' | 'sitting_out' | 'left' | 'kicked';

export interface Player {
	userId: string;
	name: string;
	seat: number | null;
	status: SeatStatus;
	stack: Chips;
	/** Outstanding debt to the dealer, including interest already charged. */
	debt: number;
	/** Principal borrowed this game. */
	borrowed: number;
	interestCharged: number;
	/** Interest accrued but not yet charged, in hundredths of a chip. */
	interestAccrual: number;
	repaid: number;
	hole: Card[];
	inHand: boolean;
	folded: boolean;
	allIn: boolean;
	/** Chips committed on the current street. */
	streetBet: number;
	/** Chips committed this hand, antes included. */
	contributed: number;
	needsAction: boolean;
	canRaise: boolean;
}

export type Phase = 'between' | 'preflop' | 'flop' | 'turn' | 'river' | 'ended';
export const BETTING_PHASES: Phase[] = ['preflop', 'flop', 'turn', 'river'];

export interface HandResult {
	handNo: number;
	uncontested: boolean;
	winners: { userId: string; amount: number; category: Category | null; cards: Card[] }[];
	revealed: { userId: string; cards: Card[]; category: Category; best: Card[] }[];
	pocketed: number;
	/** Who has tapped to skip the wait before the next hand (once everyone has, it deals). */
	skipped?: string[];
}

export interface HoldemState {
	settings: Settings;
	gameNo: number;
	handNo: number;
	phase: Phase;
	players: Player[];
	/** Seat number holding the dealer button, or null before the first hand. */
	button: number | null;
	board: Card[];
	deck: Card[];
	/** Physical chips in the middle this hand. */
	pot: Chips;
	currentBet: number;
	/** Size of the last full bet or raise on this street. */
	minRaise: number;
	toAct: string | null;
	turnNo: number;
	turnStartedAt: number;
	dealer: { issued: number; lent: number; repaid: number; pocketed: number };
	lastHand: HandResult | null;
}

export type Intent =
	| { kind: 'fold' }
	| { kind: 'check' }
	| { kind: 'call'; chips?: Chips }
	| { kind: 'bet'; amount: number; chips?: Chips }
	| { kind: 'raise'; to: number; chips?: Chips }
	| { kind: 'allIn' }
	| { kind: 'borrow'; amount: number }
	| { kind: 'sitOut' }
	| { kind: 'return' }
	| { kind: 'show' }
	| { kind: 'skip' };

/**
 * Who sees an event: everyone, or `only` one user (hole cards). Not `to`: chip
 * events use `to` for where the chips go.
 */
export type GameEvent = { only?: string } & (
	| { t: 'hand'; handNo: number; button: number; dealt: string[] }
	| { t: 'hole'; cards: Card[] }
	| { t: 'chips'; from: string; to: string; chips: Chips; reason: ChipReason }
	| { t: 'act'; userId: string; kind: string; amount?: number; allIn?: boolean }
	| { t: 'board'; street: Phase; cards: Card[] }
	| { t: 'reveal'; userId: string; cards: Card[]; category: Category; best: Card[] }
	| { t: 'win'; userId: string; amount: number; category: Category | null; uncontested: boolean }
	| { t: 'repay'; userId: string; amount: number }
	| { t: 'pocket'; amount: number }
	| { t: 'loan'; userId: string; amount: number }
	| { t: 'interest'; userId: string; amount: number }
	| { t: 'bust'; userId: string }
	| { t: 'handEnd'; handNo: number }
	| { t: 'seat'; userId: string; status: SeatStatus; seat: number | null }
	| { t: 'gameEnd' }
);

export type ChipReason =
	'ante' | 'blind' | 'bet' | 'change' | 'win' | 'refund' | 'loan' | 'repay' | 'pocket' | 'issue';

export type Result<T> = { ok: true; value: T; events: GameEvent[] } | { ok: false; code: string };

export interface PlayerResult {
	userId: string;
	name: string;
	finalStack: number;
	debt: number;
	borrowed: number;
	interestCharged: number;
	net: number;
	/** Net divided by the starting stack. */
	netStacks: number;
}

export interface GameResults {
	players: PlayerResult[];
	dealer: { lent: number; repaid: number; pocketed: number; outstanding: number; net: number };
}
