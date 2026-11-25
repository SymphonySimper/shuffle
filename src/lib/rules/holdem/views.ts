import type { Card } from '../cards';
import { valueOf, type Chips } from '../chips';
import { describeHolding } from '../evaluator';
import { legalActions, pendingOffer, type LegalActions } from './engine';
import { loanCap, startingStack } from './settings';
import type { HandResult, HoldemState, Phase, SeatStatus, Settings } from './types';

export interface PublicPlayer {
	userId: string;
	name: string;
	seat: number | null;
	status: SeatStatus;
	stack: Chips;
	stackValue: number;
	debt: number;
	streetBet: number;
	inHand: boolean;
	folded: boolean;
	allIn: boolean;
	shown: Card[] | null;
	shownName: string | null;
	shownBest: Card[] | null;
}

export interface PublicView {
	gameNo: number;
	handNo: number;
	phase: Phase;
	button: number | null;
	board: Card[];
	pot: Chips;
	potValue: number;
	currentBet: number;
	minRaise: number;
	toAct: string | null;
	turnNo: number;
	turnStartedAt: number;
	players: PublicPlayer[];
	lastHand: HandResult | null;
	settings: Settings;
	startingStack: number;
	dealer: { lent: number; repaid: number; pocketed: number };
	/** Telly's loan offer before the next hand: the broke players he is still waiting on. */
	offer: { userIds: string[]; until: number } | null;
}

export interface SeatView {
	userId: string;
	hole: Card[];
	holding: string | null;
	legal: LegalActions | null;
	loan: {
		canBorrow: boolean;
		/** Telly is offering you a loan right now; the next deal waits for your answer. */
		offered: boolean;
		cap: number;
		debt: number;
		available: number;
	};
}

export function publicView(s: HoldemState): PublicView {
	const revealed = new Map(
		s.phase === 'between' ? (s.lastHand?.revealed ?? []).map((r) => [r.userId, r]) : []
	);
	return {
		gameNo: s.gameNo,
		handNo: s.handNo,
		phase: s.phase,
		button: s.button,
		board: [...s.board],
		pot: [...s.pot] as Chips,
		potValue: valueOf(s.pot),
		currentBet: s.currentBet,
		minRaise: s.minRaise,
		toAct: s.toAct,
		turnNo: s.turnNo,
		turnStartedAt: s.turnStartedAt,
		players: s.players.map((p) => ({
			userId: p.userId,
			name: p.name,
			seat: p.seat,
			status: p.status,
			stack: [...p.stack] as Chips,
			stackValue: valueOf(p.stack),
			debt: p.debt,
			streetBet: p.streetBet,
			inHand: p.inHand,
			folded: p.folded,
			allIn: p.allIn,
			shown: revealed.get(p.userId)?.cards ?? null,
			shownName: revealed.has(p.userId)
				? describeHolding(revealed.get(p.userId)!.cards, s.board)
				: null,
			shownBest: revealed.get(p.userId)?.best.length === 5 ? revealed.get(p.userId)!.best : null
		})),
		lastHand: s.lastHand,
		settings: s.settings,
		startingStack: startingStack(s.settings),
		dealer: { lent: s.dealer.lent, repaid: s.dealer.repaid, pocketed: s.dealer.pocketed },
		offer: (() => {
			const userIds = pendingOffer(s);
			return userIds.length ? { userIds, until: s.offer!.until } : null;
		})()
	};
}

export function seatView(s: HoldemState, userId: string): SeatView | null {
	const p = s.players.find((q) => q.userId === userId);
	if (!p) return null;
	const cap = loanCap(s.settings);
	const canBorrow =
		s.phase === 'between' && p.seat !== null && valueOf(p.stack) === 0 && p.debt < cap;
	return {
		userId,
		hole: [...p.hole],
		holding: p.inHand && !p.folded ? describeHolding(p.hole, s.board) : null,
		legal: legalActions(s, userId),
		loan: {
			canBorrow,
			offered: pendingOffer(s).includes(userId),
			cap,
			debt: p.debt,
			available: Math.max(0, cap - p.debt)
		}
	};
}
