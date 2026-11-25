import type { PileSettings } from './types';

export const HAND_SIZE = 7;
export const OUT_MIN = 15;
export const OUT_MAX = 40;
/** The wait between rounds, so everyone sees who went out. */
export const NEXT_ROUND_DELAY_MS = 8_000;

export const PILE_DEFAULTS: PileSettings = {
	game: 'pileup',
	pileUps: true,
	sevenZero: true,
	spinVictimPicks: true,
	outAt: 25
};

export function validatePileSettings(s: PileSettings): string | null {
	if (s.game !== 'pileup') return 'BAD_GAME';
	if (!Number.isInteger(s.outAt) || s.outAt < OUT_MIN || s.outAt > OUT_MAX) return 'BAD_OUT_AT';
	return null;
}
