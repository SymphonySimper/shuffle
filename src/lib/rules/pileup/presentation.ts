import type { Color, Kind } from './cards';
import { HAND_SIZE } from './settings';
import type { PileSettings } from './types';

export const COLOR_NAMES: Record<Color, string> = {
	red: 'red',
	gold: 'gold',
	green: 'green',
	blue: 'blue'
};

/** One row of the card guide: which cards, what they're called, what they do. */
export interface GuideRow {
	cards: { kind: Kind; color: Color | null; n: number }[];
	name: string;
	line: string;
}

export function cardGuide(s: PileSettings): { title: string; rows: GuideRow[] }[] {
	const cards: GuideRow[] = [
		{
			cards: [
				{ kind: 'skip', color: 'gold', n: 0 },
				{ kind: 'reverse', color: 'green', n: 0 },
				{ kind: 'skipAll', color: 'blue', n: 0 }
			],
			name: 'Skip, turn back, skip all',
			line: 'Skip all: everyone sits out and you go again.'
		},
		...(s.sevenZero
			? [
					{
						cards: [
							{ kind: 'number' as Kind, color: 'green' as Color, n: 7 },
							{ kind: 'number' as Kind, color: 'blue' as Color, n: 0 }
						],
						name: '7 swaps, 0 passes',
						line: '7: trade hands with anyone. 0: everyone passes their hand on.'
					}
				]
			: []),
		{
			cards: [{ kind: 'dump', color: 'gold', n: 0 }],
			name: 'Dump',
			line: 'Throw away every card you hold of that colour.'
		},
		{
			cards: [
				{ kind: 'draw', color: 'green', n: 2 },
				{ kind: 'draw', color: 'red', n: 4 },
				{ kind: 'wildDraw', color: null, n: 10 }
			],
			name: 'Draw 2, 4, 6, 10',
			line: s.pileUps
				? 'The next player draws, unless they pile on.'
				: 'The next player draws them and misses their turn.'
		},
		{
			cards: [
				{ kind: 'wild', color: null, n: 0 },
				{ kind: 'spin', color: null, n: 0 }
			],
			name: 'Wild, spin',
			line: s.spinVictimPicks
				? 'Spin: the next player names a colour, then flips till it shows and keeps the lot.'
				: 'Spin: you name a colour, the next player flips till it shows and keeps the lot.'
		}
	];
	const mercy: GuideRow[] = [
		...(s.pileUps
			? [
					{
						cards: [
							{ kind: 'draw' as Kind, color: 'blue' as Color, n: 4 },
							{ kind: 'draw' as Kind, color: 'gold' as Color, n: 4 },
							{ kind: 'wildDraw' as Kind, color: null, n: 6 }
						],
						name: 'Pile-ups',
						line: 'Play a draw card as big or bigger. Whoever can’t takes the lot.'
					}
				]
			: []),
		{
			cards: [],
			name: `${s.outAt} and you’re out`,
			line: `Can’t play? Draw till you can. Hold ${s.outAt} cards and you’re out of the round.`
		}
	];
	return [
		{ title: 'THE CARDS', rows: cards },
		{ title: 'NO MERCY', rows: mercy }
	];
}

export function pileSummary(s: PileSettings): string[] {
	return [
		`Everyone starts with ${HAND_SIZE} cards.`,
		'Match the colour or the number. Empty your hand first, or be the last one in.',
		s.pileUps ? 'Draw cards pile up.' : 'Draw cards don’t pile up.',
		`${s.outAt} cards and you’re out.`
	];
}
