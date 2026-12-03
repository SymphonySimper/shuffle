import type { Card } from '../cards';
import { legalActions, type PeekLegal } from './engine';
import type { Glimpse, PeekRound, PeekSettings, PeekState, Phase, Stage } from './types';
import type { SeatStatus } from '../bank';

export interface PeekPublicPlayer {
	userId: string;
	name: string;
	seat: number | null;
	status: SeatStatus;
	/** rounds won this game */
	wins: number;
	inRound: boolean;
	folded: boolean;
	/** cards in front of them (4 while in a round) */
	count: number;
}

export interface PeekView {
	game: 'peek';
	gameNo: number;
	/** the round, named like poker's hand so the table's seats can follow it */
	handNo: number;
	phase: Phase;
	settings: PeekSettings;
	players: PeekPublicPlayer[];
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
}

export interface PeekSeatView {
	userId: string;
	/** which of your four you've seen (not what they are: that's for you to remember) */
	known: boolean[];
	/** what you've just been shown, till your next turn starts */
	glimpses: Glimpse[];
	legal: PeekLegal | null;
}

export function peekView(s: PeekState): PeekView {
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
			wins: p.wins ?? 0,
			inRound: p.inRound,
			folded: p.folded,
			count: p.cards.length
		})),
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
		lastRound: s.lastRound
	};
}

export function peekSeatView(s: PeekState, userId: string): PeekSeatView | null {
	const p = s.players.find((q) => q.userId === userId);
	if (!p) return null;
	return {
		userId,
		known: [...p.known],
		glimpses: p.glimpses.map((g) => ({ ...g })),
		legal: legalActions(s, userId)
	};
}
