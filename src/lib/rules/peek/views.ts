import { loanLimit, startingValue } from '../bank';
import type { Card } from '../cards';
import { valueOf, type Chips } from '../chips';
import { legalActions, pendingOffer, type PeekLegal } from './engine';
import type { Glimpse, PeekRound, PeekSettings, PeekState, Phase, Stage } from './types';
import type { SeatStatus } from '../bank';

export interface PeekPublicPlayer {
	userId: string;
	name: string;
	seat: number | null;
	status: SeatStatus;
	stack: Chips;
	stackValue: number;
	debt: number;
	/** always 0: Peek has no betting, but the table's chip moves read it */
	streetBet: number;
	inRound: boolean;
	folded: boolean;
	/** cards in front of them (4 while in a round) */
	count: number;
}

export interface PeekView {
	game: 'peek';
	gameNo: number;
	/** the round, named like poker's hand so the table's chip moves can follow it */
	handNo: number;
	phase: Phase;
	settings: PeekSettings;
	players: PeekPublicPlayer[];
	pot: Chips;
	potValue: number;
	/** the pile's top card, and the few under it */
	top: Card | null;
	under: Card[];
	deckCount: number;
	toAct: string | null;
	turnNo: number;
	turnStartedAt: number;
	stage: Stage;
	/** the player to act holds a card: face up only if it came off the pile */
	holding: boolean;
	taken: Card | null;
	knocker: string | null;
	lastRound: PeekRound | null;
	startingStack: number;
	/** Telly's loan offer before the next round: the broke players he is still waiting on */
	offer: { userIds: string[]; until: number } | null;
}

export interface PeekSeatView {
	userId: string;
	/** which of your four you've seen (not what they are: that's for you to remember) */
	known: boolean[];
	/** what you've just been shown, till your next turn starts */
	glimpses: Glimpse[];
	legal: PeekLegal | null;
	loan: { offered: boolean; cap: number; debt: number; available: number };
}

export function peekView(s: PeekState): PeekView {
	const offered = pendingOffer(s);
	return {
		game: 'peek',
		gameNo: s.gameNo,
		handNo: s.roundNo,
		phase: s.phase,
		settings: s.settings,
		players: s.players.map((p) => ({
			userId: p.userId,
			name: p.name,
			seat: p.seat,
			status: p.status,
			stack: [...p.stack] as Chips,
			stackValue: valueOf(p.stack),
			debt: p.debt,
			streetBet: 0,
			inRound: p.inRound,
			folded: p.folded,
			count: p.cards.length
		})),
		pot: [...s.pot] as Chips,
		potValue: valueOf(s.pot),
		top: s.discard.at(-1) ?? null,
		under: s.discard.slice(-5, -1),
		deckCount: s.deck.length,
		toAct: s.toAct,
		turnNo: s.turnNo,
		turnStartedAt: s.turnStartedAt,
		stage: s.stage,
		holding: s.held !== null,
		taken: s.stage === 'taken' ? s.held : null,
		knocker: s.knocker,
		lastRound: s.lastRound,
		startingStack: startingValue(s.settings),
		offer: offered.length ? { userIds: offered, until: s.offer!.until } : null
	};
}

export function peekSeatView(s: PeekState, userId: string): PeekSeatView | null {
	const p = s.players.find((q) => q.userId === userId);
	if (!p) return null;
	const cap = loanLimit(s.settings);
	return {
		userId,
		known: [...p.known],
		glimpses: p.glimpses.map((g) => ({ ...g })),
		legal: legalActions(s, userId),
		loan: { offered: pendingOffer(s).includes(userId), cap, debt: p.debt, available: cap }
	};
}
