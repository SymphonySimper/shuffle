// What the server needs from a game, the same for every game: the backend
// (src/convex) talks to the rules only through `rulesFor`. Each game keeps its
// own state, intents, events and views; this module only routes to them.
import { fullDeck } from './cards';
import { deriveDeck, shuffleWith } from './deck';
import * as holdem from './holdem/engine';
import { validateSettings } from './holdem/settings';
import type { GameEvent, HoldemState, Intent, Settings } from './holdem/types';
import { publicView, seatView } from './holdem/views';
import { allCards } from './pileup/cards';
import * as pile from './pileup/engine';
import { validatePileSettings } from './pileup/settings';
import type { PileEvent, PileIntent, PileSettings, PileState } from './pileup/types';
import { pileSeatView, pileView } from './pileup/views';
import * as peek from './peek/engine';
import { validatePeekSettings } from './peek/settings';
import type { PeekEvent, PeekIntent, PeekSettings, PeekState } from './peek/types';
import { peekSeatView, peekView } from './peek/views';

export type GameKind = 'holdem' | 'pileup' | 'peek';
export type RoomSettings = Settings | PileSettings | PeekSettings;
export type AnyState = HoldemState | PileState | PeekState;
export type AnyEvent = GameEvent | PileEvent | PeekEvent;
export type AnyIntent = Intent | PileIntent | PeekIntent;
export type Outcome =
	{ ok: true; value: AnyState; events: AnyEvent[] } | { ok: false; code: string };

/** Poker rooms made before there was a choice have no `game`. */
export const gameOf = (s: RoomSettings): GameKind => {
	const game = (s as { game?: string }).game;
	return game === 'pileup' || game === 'peek' ? game : 'holdem';
};

export interface Rules {
	kind: GameKind;
	validate(settings: RoomSettings): string | null;
	/** `key` is derived from the room's seed for this game; a game may keep it to shuffle with */
	create(
		settings: RoomSettings,
		gameNo: number,
		seated: { userId: string; name: string; seat: number }[],
		key: string
	): AnyState;
	canStart(s: AnyState): boolean;
	/** deal the next hand or round, shuffled from the room's seed */
	start(s: AnyState, seed: string, now: number): Outcome;
	act(s: AnyState, userId: string, intent: AnyIntent, now: number): Outcome;
	/** intents that need the turn they were made for (`turnNo`) */
	isTurnIntent(kind: string): boolean;
	publicView(s: AnyState): unknown;
	seatView(s: AnyState, userId: string): unknown;
	sitDown(s: AnyState, userId: string, name: string, seat: number): Outcome;
	leaveSeat(s: AnyState, userId: string, now: number, kicked: boolean): Outcome;
	forcedSkip(s: AnyState, userId: string, turnNo: number, now: number): Outcome;
	endGame(s: AnyState, now: number): Outcome;
	/** the number of the last hand or round dealt */
	handNo(s: AnyState): number;
	between(s: AnyState): boolean;
	/** when the next deal is due between hands (0: now), or null while it waits for players (`nextDeal`) */
	dealDue(s: AnyState): number | null;
	/** any change between hands may start the deal clock: every write goes through this */
	settle(s: AnyState, now: number): AnyState;
	/** anything due before the next deal (poker's loan offer), and how long it waits */
	beforeNext(
		s: AnyState,
		now: number
	): { value: AnyState; events: AnyEvent[]; wait: number | null };
	/** who the next deal is still waiting on */
	pendingOffer(s: AnyState): string[];
}

const HOLDEM_TURN = new Set(['fold', 'check', 'call', 'bet', 'raise', 'allIn']);
const PILE_TURN = new Set(['play', 'draw', 'take', 'keep', 'pick']);

const holdemRules: Rules = {
	kind: 'holdem',
	validate: (s) => validateSettings(s as Settings),
	create: (settings, gameNo, seated) => holdem.createGame(settings as Settings, gameNo, seated),
	canStart: (s) => holdem.canStartHand(s as HoldemState),
	start: (s, seed, now) => {
		const h = s as HoldemState;
		return holdem.startHand(h, deriveDeck(seed, h.gameNo, h.handNo + 1), now);
	},
	act: (s, userId, intent, now) => holdem.act(s as HoldemState, userId, intent as Intent, now),
	isTurnIntent: (kind) => HOLDEM_TURN.has(kind),
	publicView: (s) => publicView(s as HoldemState),
	seatView: (s, userId) => seatView(s as HoldemState, userId),
	sitDown: (s, userId, name, seat) => holdem.sitDown(s as HoldemState, userId, name, seat),
	leaveSeat: (s, userId, now, kicked) => holdem.leaveSeat(s as HoldemState, userId, now, kicked),
	forcedSkip: (s, userId, turnNo, now) => holdem.forcedSkip(s as HoldemState, userId, turnNo, now),
	endGame: (s, now) => holdem.endGame(s as HoldemState, now),
	handNo: (s) => (s as HoldemState).handNo,
	between: (s) => s.phase === 'between',
	dealDue: (s) => holdem.dealDue(s as HoldemState),
	settle: (s, now) => holdem.startDealClock(s as HoldemState, now),
	beforeNext: (s, now) => holdem.beforeHand(s as HoldemState, now),
	pendingOffer: (s) => holdem.pendingOffer(s as HoldemState)
};

const pileRules: Rules = {
	kind: 'pileup',
	validate: (s) => validatePileSettings(s as PileSettings),
	create: (settings, gameNo, seated, key) =>
		pile.createGame(settings as PileSettings, gameNo, seated, key),
	canStart: (s) => pile.canStartRound(s as PileState),
	start: (s, seed, now) => {
		const p = s as PileState;
		return pile.startRound(
			p,
			shuffleWith(seed, `pile:${p.gameNo}:${p.roundNo + 1}`, allCards()),
			now
		);
	},
	act: (s, userId, intent, now) => pile.act(s as PileState, userId, intent as PileIntent, now),
	isTurnIntent: (kind) => PILE_TURN.has(kind),
	publicView: (s) => pileView(s as PileState),
	seatView: (s, userId) => pileSeatView(s as PileState, userId),
	sitDown: (s, userId, name, seat) => pile.sitDown(s as PileState, userId, name, seat),
	leaveSeat: (s, userId, now, kicked) => pile.leaveSeat(s as PileState, userId, now, kicked),
	forcedSkip: (s, userId, turnNo, now) => pile.forcedSkip(s as PileState, userId, turnNo, now),
	endGame: (s, now) => pile.endGame(s as PileState, now),
	handNo: (s) => (s as PileState).roundNo,
	between: (s) => s.phase === 'between',
	dealDue: (s) => pile.dealDue(s as PileState),
	settle: (s, now) => pile.startDealClock(s as PileState, now),
	beforeNext: (s) => ({ value: s, events: [], wait: null }),
	pendingOffer: () => []
};

const PEEK_TURN = new Set(['draw', 'take', 'knock', 'place', 'toss', 'look', 'trade', 'pass']);

const peekRules: Rules = {
	kind: 'peek',
	validate: (s) => validatePeekSettings(s as PeekSettings),
	create: (settings, gameNo, seated, key) =>
		peek.createGame(settings as PeekSettings, gameNo, seated, key),
	canStart: (s) => peek.canStartRound(s as PeekState),
	start: (s, seed, now) => {
		const p = s as PeekState;
		return peek.startRound(
			p,
			shuffleWith(seed, `peek:${p.gameNo}:${p.roundNo + 1}`, fullDeck()),
			now
		);
	},
	act: (s, userId, intent, now) => peek.act(s as PeekState, userId, intent as PeekIntent, now),
	isTurnIntent: (kind) => PEEK_TURN.has(kind),
	publicView: (s) => peekView(s as PeekState),
	seatView: (s, userId) => peekSeatView(s as PeekState, userId),
	sitDown: (s, userId, name, seat) => peek.sitDown(s as PeekState, userId, name, seat),
	leaveSeat: (s, userId, now, kicked) => peek.leaveSeat(s as PeekState, userId, now, kicked),
	forcedSkip: (s, userId, turnNo, now) => peek.forcedSkip(s as PeekState, userId, turnNo, now),
	endGame: (s, now) => peek.endGame(s as PeekState, now),
	handNo: (s) => (s as PeekState).roundNo,
	between: (s) => s.phase === 'between',
	dealDue: (s) => peek.dealDue(s as PeekState),
	settle: (s, now) => peek.startDealClock(s as PeekState, now),
	beforeNext: (s, now) => peek.beforeRound(s as PeekState, now),
	pendingOffer: (s) => peek.pendingOffer(s as PeekState)
};

const RULES: Record<GameKind, Rules> = { holdem: holdemRules, pileup: pileRules, peek: peekRules };
export const rulesFor = (settings: RoomSettings): Rules => RULES[gameOf(settings)];
