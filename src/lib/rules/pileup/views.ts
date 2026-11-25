import type { Color } from './cards';
import { legalActions, type PileLegal } from './engine';
import type { Phase, PileSettings, PileState, RoundResult, SeatStatus, Stage } from './types';

export interface PilePublicPlayer {
	userId: string;
	name: string;
	seat: number | null;
	status: SeatStatus;
	/** cards in hand */
	count: number;
	inRound: boolean;
	out: boolean;
	wins: number;
}

export interface PileView {
	game: 'pileup';
	gameNo: number;
	roundNo: number;
	phase: Phase;
	settings: PileSettings;
	players: PilePublicPlayer[];
	/** the discard pile's top card, and the last few under it */
	top: number | null;
	under: number[];
	color: Color | null;
	direction: 1 | -1;
	drawCount: number;
	toAct: string | null;
	turnNo: number;
	turnStartedAt: number;
	stage: Stage;
	/** cards piled up for whoever is to act */
	pending: number;
	lastDraw: number;
	lastRound: RoundResult | null;
}

export interface PileSeatView {
	userId: string;
	hand: number[];
	legal: PileLegal | null;
}

export function pileView(s: PileState): PileView {
	return {
		game: 'pileup',
		gameNo: s.gameNo,
		roundNo: s.roundNo,
		phase: s.phase,
		settings: s.settings,
		players: s.players.map((p) => ({
			userId: p.userId,
			name: p.name,
			seat: p.seat,
			status: p.status,
			count: p.hand.length,
			inRound: p.inRound,
			out: p.out,
			wins: p.wins
		})),
		top: s.discard.at(-1) ?? null,
		under: s.discard.slice(-9, -1),
		color: s.color,
		direction: s.direction,
		drawCount: s.draw.length,
		toAct: s.toAct,
		turnNo: s.turnNo,
		turnStartedAt: s.turnStartedAt,
		stage: s.stage,
		pending: s.pending,
		lastDraw: s.lastDraw,
		lastRound: s.lastRound
	};
}

export function pileSeatView(s: PileState, userId: string): PileSeatView | null {
	const p = s.players.find((q) => q.userId === userId);
	if (!p) return null;
	return { userId, hand: [...p.hand], legal: legalActions(s, userId) };
}
