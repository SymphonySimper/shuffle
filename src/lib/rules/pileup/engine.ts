// Pile-Up's rules: a pure reducer over PileState. A game is a run of rounds; a
// round ends when someone plays their last card or only one player is left in.
import { dealDue as nextDealDue, everyoneReady, withDealClock } from '../nextDeal';
import { shuffleWith } from '../deck';
import { MAX_SEATS, MIN_PLAYERS } from '../holdem/settings';
import { cardOf, COLORS, DECK_SIZE, drawValue, sameFace, type Color } from './cards';
import { HAND_SIZE } from './settings';
import type {
	PileEvent,
	PileIntent,
	PilePlayer,
	PileResult,
	PileSettings,
	PileState
} from './types';

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const fail = <T>(code: string): PileResult<T> => ({ ok: false, code });
const ok = <T>(value: T, events: PileEvent[]): PileResult<T> => ({ ok: true, value, events });

export function createGame(
	settings: PileSettings,
	gameNo: number,
	seated: { userId: string; name: string; seat: number }[],
	key: string
): PileState {
	return {
		settings: clone(settings),
		key,
		gameNo,
		roundNo: 0,
		phase: 'between',
		players: seated.map((p) => newPlayer(p.userId, p.name, p.seat)),
		draw: [],
		discard: [],
		color: null,
		direction: 1,
		toAct: null,
		turnNo: 0,
		turnStartedAt: 0,
		stage: 'play',
		drawn: null,
		pending: 0,
		lastDraw: 0,
		starter: null,
		reshuffles: 0,
		lastRound: null
	};
}

const newPlayer = (userId: string, name: string, seat: number): PilePlayer => ({
	userId,
	name,
	seat,
	status: 'active',
	hand: [],
	inRound: false,
	out: false,
	wins: 0
});

const findPlayer = (s: PileState, userId: string) => s.players.find((p) => p.userId === userId);
/** still in this round: dealt in, not knocked out, still at the table */
const alive = (p: PilePlayer) => p.inRound && !p.out && p.seat !== null;
const takesTurns = (p: PilePlayer) => alive(p) && p.status === 'active';
const canBeDealt = (p: PilePlayer) => p.seat !== null && p.status === 'active';

/** The player `steps` turns on from a seat, going the way play goes. */
function stepFrom(s: PileState, fromSeat: number, steps: number): PilePlayer | null {
	const ring = s.players.filter(takesTurns).sort((a, b) => (a.seat! - b.seat!) * s.direction);
	if (!ring.length) return null;
	const after = ring.findIndex((p) => (p.seat! - fromSeat) * s.direction > 0);
	return ring[((after < 0 ? 0 : after) + steps - 1) % ring.length]!;
}

function setTurn(s: PileState, userId: string | null, now: number) {
	s.toAct = userId;
	s.turnNo += 1;
	s.turnStartedAt = now;
	s.stage = 'play';
	s.drawn = null;
}

const advance = (s: PileState, fromSeat: number, steps: number, now: number) =>
	setTurn(s, stepFrom(s, fromSeat, steps)?.userId ?? null, now);

function reshuffle(s: PileState, events: PileEvent[]) {
	if (s.discard.length <= 1) return;
	const top = s.discard.pop()!;
	s.reshuffles += 1;
	const back = shuffleWith(s.key, `pile:${s.gameNo}:${s.roundNo}:${s.reshuffles}`, s.discard);
	s.discard = [top];
	s.draw.push(...back);
	events.push({ t: 'reshuffle', count: back.length });
}

function drawOne(s: PileState, events: PileEvent[]): number | null {
	if (!s.draw.length) reshuffle(s, events);
	return s.draw.shift() ?? null;
}

/** Hold too many cards and you're out: your hand goes under the draw pile. */
function checkOut(s: PileState, p: PilePlayer, events: PileEvent[]): boolean {
	if (!alive(p) || p.hand.length < s.settings.outAt) return false;
	const count = p.hand.length;
	p.out = true;
	s.draw.push(...p.hand);
	p.hand = [];
	events.push({ t: 'out', userId: p.userId, count });
	return true;
}

function give(s: PileState, p: PilePlayer, n: number, reason: 'take' | 'hit', events: PileEvent[]) {
	let count = 0;
	for (let i = 0; i < n; i++) {
		const c = drawOne(s, events);
		if (c === null) break;
		p.hand.push(c);
		count += 1;
	}
	events.push({ t: 'drew', userId: p.userId, count, reason });
	checkOut(s, p, events);
}

function endRound(s: PileState, winner: string | null, now: number, events: PileEvent[]) {
	s.phase = 'between';
	s.pending = 0;
	s.lastDraw = 0;
	const w = winner ? findPlayer(s, winner) : null;
	if (w) w.wins += 1;
	s.lastRound = {
		roundNo: s.roundNo,
		winner,
		out: s.players.filter((p) => p.inRound && p.out).map((p) => p.userId)
	};
	setTurn(s, null, now);
	events.push({ t: 'roundEnd', roundNo: s.roundNo, winner });
}

/**
 * After every move: one player left in takes the round, nobody left to play
 * ends it, and whoever's turn it is with nothing they could play draws
 * straight away (no button for a choice they don't have), till someone can.
 */
function settle(s: PileState, now: number, events: PileEvent[]) {
	for (let guard = 0; guard < 4 * MAX_SEATS; guard++) {
		if (s.phase !== 'playing') return;
		const left = s.players.filter(alive);
		if (left.length <= 1) return endRound(s, left[0]?.userId ?? null, now, events);
		if (!s.players.some(takesTurns)) return endRound(s, null, now, events);
		if (s.toAct === null || !takesTurns(findPlayer(s, s.toAct)!)) {
			advance(s, s.starter ?? 0, 1, now);
			continue;
		}
		const p = findPlayer(s, s.toAct)!;
		const stuck = s.stage === 'play' && s.pending === 0 && !p.hand.some((c) => matches(s, c));
		const cards = s.draw.length + Math.max(0, s.discard.length - 1);
		if (!stuck || cards === 0) return;
		drawUntil(s, p, now, events);
	}
}

export const canStartRound = (s: PileState): boolean =>
	s.phase === 'between' && s.players.filter(canBeDealt).length >= MIN_PLAYERS;

export function startRound(state: PileState, deck: number[], now: number): PileResult<PileState> {
	if (!canStartRound(state)) return fail('CANNOT_START_HAND');
	if (deck.length !== DECK_SIZE || new Set(deck).size !== DECK_SIZE) return fail('BAD_DECK');
	const s = clone(state);
	s.roundNo += 1;
	s.phase = 'playing';
	s.direction = 1;
	s.pending = 0;
	s.lastDraw = 0;
	s.reshuffles = 0;
	s.lastRound = null;
	s.draw = [...deck];
	s.discard = [];
	for (const p of s.players) Object.assign(p, { hand: [], inRound: canBeDealt(p), out: false });
	const dealt = s.players.filter((p) => p.inRound).sort((a, b) => a.seat! - b.seat!);
	const first =
		s.starter === null ? dealt[0]! : (dealt.find((p) => p.seat! > s.starter!) ?? dealt[0]!);
	s.starter = first.seat;
	const from = dealt.indexOf(first);
	const order = [...dealt.slice(from), ...dealt.slice(0, from)];
	for (let i = 0; i < HAND_SIZE; i++) for (const p of order) p.hand.push(s.draw.shift()!);
	// the first card up is a number: anything else goes to the bottom
	let top = s.draw.shift()!;
	while (cardOf(top).kind !== 'number') {
		s.draw.push(top);
		top = s.draw.shift()!;
	}
	s.discard = [top];
	s.color = cardOf(top).color;
	setTurn(s, first.userId, now);
	const events: PileEvent[] = [
		{ t: 'round', roundNo: s.roundNo, dealt: order.map((p) => p.userId), top }
	];
	settle(s, now, events);
	return ok(s, events);
}

/** A card goes on the pile: matches the colour, or the face on top, or is wild. */
function matches(s: PileState, id: number): boolean {
	const c = cardOf(id);
	if (c.color === null || c.color === s.color) return true;
	const top = s.discard.at(-1);
	return top !== undefined && sameFace(id, top);
}

export interface PileLegal {
	/** cards you may play now */
	playable: number[];
	/** of those, the ones that need a colour named with them */
	needsColor: number[];
	/** and the 7s that need someone to swap hands with */
	needsTarget: number[];
	/** draw until you can play */
	draw: boolean;
	/** take the piled-up cards (how many), instead of adding to them */
	take: number;
	/** keep the card you just drew and end your turn */
	keep: boolean;
	/** name the colour to flip for */
	pick: boolean;
}

export function legalActions(s: PileState, userId: string): PileLegal | null {
	if (s.phase !== 'playing' || s.toAct !== userId) return null;
	const p = findPlayer(s, userId);
	if (!p || !takesTurns(p)) return null;
	const none: PileLegal = {
		playable: [],
		needsColor: [],
		needsTarget: [],
		draw: false,
		take: 0,
		keep: false,
		pick: false
	};
	if (s.stage === 'pick') return { ...none, pick: true };
	let playable: number[];
	if (s.stage === 'drawn') playable = s.drawn !== null && matches(s, s.drawn) ? [s.drawn] : [];
	else if (s.pending > 0) playable = p.hand.filter((c) => drawValue(c) >= s.lastDraw);
	else playable = p.hand.filter((c) => matches(s, c));
	const others = s.players.some((q) => q !== p && alive(q));
	return {
		...none,
		playable,
		needsColor: playable.filter((c) => {
			const k = cardOf(c);
			return k.color === null && !(k.kind === 'spin' && s.settings.spinVictimPicks);
		}),
		needsTarget: playable.filter(
			(c) => s.settings.sevenZero && cardOf(c).kind === 'number' && cardOf(c).n === 7 && others
		),
		draw: s.stage === 'play' && s.pending === 0,
		take: s.stage === 'play' ? s.pending : 0,
		keep: s.stage === 'drawn'
	};
}

/** Flip from the draw pile until a card of the colour turns up; the player keeps them all. */
function flip(s: PileState, p: PilePlayer, color: Color, events: PileEvent[]) {
	const flipped: number[] = [];
	for (;;) {
		const c = drawOne(s, events);
		if (c === null) break;
		flipped.push(c);
		if (cardOf(c).color === color) break;
	}
	p.hand.push(...flipped);
	s.color = color;
	events.push({ t: 'spin', userId: p.userId, color, flipped });
	checkOut(s, p, events);
}

function play(
	s: PileState,
	p: PilePlayer,
	intent: { card: number; color?: Color; target?: string },
	now: number,
	events: PileEvent[]
): string | null {
	const legal = legalActions(s, p.userId)!;
	const id = intent.card;
	if (!legal.playable.includes(id)) return 'ILLEGAL_ACTION';
	if (legal.needsColor.includes(id) && !COLORS.includes(intent.color as Color)) return 'NEED_COLOR';
	let target: PilePlayer | null = null;
	if (legal.needsTarget.includes(id)) {
		target = intent.target ? (findPlayer(s, intent.target) ?? null) : null;
		if (!target || target === p || !alive(target)) return 'NEED_TARGET';
	}
	const card = cardOf(id);
	const seat = p.seat!;
	p.hand.splice(p.hand.indexOf(id), 1);
	s.discard.push(id);
	s.drawn = null;
	const victimPicks = card.kind === 'spin' && s.settings.spinVictimPicks;
	s.color = card.color ?? (victimPicks ? null : intent.color!);
	events.push({ t: 'play', userId: p.userId, card: id, color: s.color });
	if (p.hand.length === 0) {
		endRound(s, p.userId, now, events);
		return null;
	}
	switch (card.kind) {
		case 'number':
			if (target) {
				[p.hand, target.hand] = [target.hand, p.hand];
				events.push({ t: 'swap', userId: p.userId, with: target.userId });
			} else if (s.settings.sevenZero && card.n === 0) {
				const ring = s.players.filter(alive).sort((a, b) => (a.seat! - b.seat!) * s.direction);
				const hands = ring.map((q) => q.hand);
				ring.forEach((q, i) => (q.hand = hands[(i - 1 + ring.length) % ring.length]!));
				events.push({ t: 'passHands', direction: s.direction });
			}
			for (const q of s.players) checkOut(s, q, events);
			advance(s, seat, 1, now);
			break;
		case 'skip': {
			const skipped = stepFrom(s, seat, 1);
			if (skipped) events.push({ t: 'skipped', userId: skipped.userId });
			advance(s, seat, 2, now);
			break;
		}
		case 'reverse':
			s.direction = s.direction === 1 ? -1 : 1;
			events.push({ t: 'reverse', direction: s.direction });
			advance(s, seat, s.players.filter(takesTurns).length === 2 ? 2 : 1, now);
			break;
		case 'skipAll':
			events.push({ t: 'skipAll', userId: p.userId });
			setTurn(s, p.userId, now);
			break;
		case 'dump': {
			const same = p.hand.filter((c) => cardOf(c).color === card.color);
			p.hand = p.hand.filter((c) => cardOf(c).color !== card.color);
			s.discard.splice(s.discard.length - 1, 0, ...same);
			events.push({ t: 'dump', userId: p.userId, cards: same });
			if (p.hand.length === 0) {
				endRound(s, p.userId, now, events);
				return null;
			}
			advance(s, seat, 1, now);
			break;
		}
		case 'draw':
		case 'wildDraw': {
			s.pending += card.n;
			s.lastDraw = card.n;
			events.push({ t: 'pileUp', total: s.pending });
			// whoever can pile on gets the choice; anyone else just takes the lot
			const victim = stepFrom(s, seat, 1);
			if (victim && s.settings.pileUps && victim.hand.some((c) => drawValue(c) >= s.lastDraw)) {
				advance(s, seat, 1, now);
				break;
			}
			if (victim) {
				give(s, victim, s.pending, 'take', events);
				s.pending = 0;
				s.lastDraw = 0;
				advance(s, victim.seat!, 1, now);
			} else advance(s, seat, 1, now);
			break;
		}
		case 'wild':
			advance(s, seat, 1, now);
			break;
		case 'spin': {
			const victim = stepFrom(s, seat, 1);
			if (!victim || victim === p) {
				s.color ??= COLORS[0];
				advance(s, seat, 1, now);
			} else if (victimPicks) {
				setTurn(s, victim.userId, now);
				s.stage = 'pick';
			} else {
				flip(s, victim, intent.color!, events);
				advance(s, victim.seat!, 1, now);
			}
			break;
		}
	}
	settle(s, now, events);
	return null;
}

/** Draw until a card you can play turns up; you may play it or keep it. */
function drawUntil(s: PileState, p: PilePlayer, now: number, events: PileEvent[]) {
	let last: number | null = null;
	let count = 0;
	while (p.hand.length < s.settings.outAt) {
		const c = drawOne(s, events);
		if (c === null) break;
		p.hand.push(c);
		count += 1;
		if (matches(s, c)) {
			last = c;
			break;
		}
	}
	events.push({ t: 'drew', userId: p.userId, count, reason: 'draw' });
	if (checkOut(s, p, events) || last === null) advance(s, p.seat!, 1, now);
	else {
		setTurn(s, p.userId, now);
		s.stage = 'drawn';
		s.drawn = last;
	}
}

/** The colour most of a hand is, for a pick nobody made. */
function likeliest(hand: number[]): Color {
	const counts = COLORS.map((c) => hand.filter((id) => cardOf(id).color === c).length);
	return COLORS[counts.indexOf(Math.max(...counts))]!;
}

/** The move made for someone who isn't making it (skipped by a vote, sat out, left). */
function forcedMove(s: PileState, p: PilePlayer, now: number, events: PileEvent[]) {
	const seat = p.seat!;
	if (s.stage === 'pick') flip(s, p, likeliest(p.hand), events);
	else if (s.stage === 'play' && s.pending > 0) {
		give(s, p, s.pending, 'take', events);
		s.pending = 0;
		s.lastDraw = 0;
	} else if (s.stage === 'drawn') events.push({ t: 'keep', userId: p.userId });
	else {
		drawUntil(s, p, now, events);
		if (s.toAct !== p.userId) return settle(s, now, events);
		events.push({ t: 'keep', userId: p.userId });
	}
	advance(s, seat, 1, now);
	settle(s, now, events);
}

export function act(
	state: PileState,
	userId: string,
	intent: PileIntent,
	now: number
): PileResult<PileState> {
	const found = findPlayer(state, userId);
	if (!found || found.seat === null) return fail('NOT_SEATED');
	switch (intent.kind) {
		case 'sitOut': {
			if (found.status === 'sitting_out') return ok(state, []);
			const s = clone(state);
			const p = findPlayer(s, userId)!;
			const events: PileEvent[] = [];
			if (s.phase === 'playing' && s.toAct === userId) forcedMove(s, p, now, events);
			p.status = 'sitting_out';
			events.push({ t: 'seat', userId, status: p.status, seat: p.seat });
			settle(s, now, events);
			return ok(s, events);
		}
		case 'return': {
			if (found.status !== 'sitting_out') return ok(state, []);
			const s = clone(state);
			const p = findPlayer(s, userId)!;
			p.status = 'active';
			const events: PileEvent[] = [{ t: 'seat', userId, status: p.status, seat: p.seat }];
			settle(s, now, events);
			return ok(s, events);
		}
		case 'skip': {
			if (found.status !== 'active') return fail('ILLEGAL_ACTION');
			if (state.phase !== 'between' || !state.lastRound) return ok(state, []);
			if (state.lastRound.skipped?.includes(userId)) return ok(state, []);
			const s = clone(state);
			s.lastRound!.skipped = [...(s.lastRound!.skipped ?? []), userId];
			return ok(s, []);
		}
	}
	if (state.phase !== 'playing') return fail('ILLEGAL_ACTION');
	if (state.toAct !== userId) return fail('NOT_YOUR_TURN');
	const legal = legalActions(state, userId);
	if (!legal) return fail('ILLEGAL_ACTION');
	const s = clone(state);
	const p = findPlayer(s, userId)!;
	const events: PileEvent[] = [];
	switch (intent.kind) {
		case 'play': {
			const err = play(s, p, intent, now, events);
			if (err) return fail(err);
			break;
		}
		case 'draw':
			if (!legal.draw) return fail('ILLEGAL_ACTION');
			drawUntil(s, p, now, events);
			settle(s, now, events);
			break;
		case 'take': {
			if (!legal.take) return fail('ILLEGAL_ACTION');
			give(s, p, s.pending, 'take', events);
			s.pending = 0;
			s.lastDraw = 0;
			advance(s, p.seat!, 1, now);
			settle(s, now, events);
			break;
		}
		case 'keep':
			if (!legal.keep) return fail('ILLEGAL_ACTION');
			events.push({ t: 'keep', userId });
			advance(s, p.seat!, 1, now);
			settle(s, now, events);
			break;
		case 'pick':
			if (!legal.pick || !COLORS.includes(intent.color)) return fail('ILLEGAL_ACTION');
			flip(s, p, intent.color, events);
			advance(s, p.seat!, 1, now);
			settle(s, now, events);
			break;
		default:
			return fail('ILLEGAL_ACTION');
	}
	return ok(s, events);
}

export function sitDown(
	state: PileState,
	userId: string,
	name: string,
	seat: number
): PileResult<PileState> {
	if (state.phase === 'ended') return fail('GAME_NOT_RUNNING');
	if (!Number.isInteger(seat) || seat < 0 || seat >= MAX_SEATS) return fail('BAD_SEAT');
	if (state.players.some((p) => p.seat === seat)) return fail('SEAT_TAKEN');
	const s = clone(state);
	let p = findPlayer(s, userId);
	if (p?.status === 'kicked') return fail('KICKED');
	if (p && p.seat !== null) return fail('ALREADY_SEATED');
	if (!p) {
		p = newPlayer(userId, name, seat);
		s.players.push(p);
	} else {
		Object.assign(p, { seat, status: 'active', inRound: false, out: false, hand: [] });
	}
	return ok(s, [{ t: 'seat', userId, status: p.status, seat }]);
}

export function leaveSeat(
	state: PileState,
	userId: string,
	now: number,
	kicked = false
): PileResult<PileState> {
	const s = clone(state);
	const p = findPlayer(s, userId);
	if (!p) return fail('NOT_SEATED');
	const events: PileEvent[] = [];
	const seat = p.seat;
	const wasUp = s.toAct === userId;
	s.draw.push(...p.hand);
	Object.assign(p, { hand: [], inRound: false, seat: null, status: kicked ? 'kicked' : 'left' });
	events.push({ t: 'seat', userId, status: p.status, seat: null });
	if (s.phase === 'playing') {
		if (wasUp && seat !== null) {
			// a spin or a pile-up aimed at them passes on to nobody
			if (s.stage === 'pick') s.color ??= COLORS[0];
			s.pending = 0;
			s.lastDraw = 0;
			advance(s, seat, 1, now);
		}
		settle(s, now, events);
	}
	return ok(s, events);
}

export function forcedSkip(
	state: PileState,
	userId: string,
	turnNo: number,
	now: number
): PileResult<PileState> {
	if (state.toAct !== userId || state.turnNo !== turnNo) return fail('STALE_STATE');
	const s = clone(state);
	const p = findPlayer(s, userId)!;
	const events: PileEvent[] = [];
	forcedMove(s, p, now, events);
	p.status = 'sitting_out';
	events.push({ t: 'seat', userId, status: 'sitting_out', seat: p.seat });
	settle(s, now, events);
	return ok(s, events);
}

export const everyoneSkipped = (s: PileState): boolean => everyoneReady(s, s.lastRound);

/** Between rounds: once half the table is ready, the clock starts on the rest (`nextDeal`). */
export function startDealClock(s: PileState, now: number): PileState {
	const last = withDealClock(s, s.lastRound, now);
	return last === s.lastRound ? s : { ...s, lastRound: last };
}

export const dealDue = (s: PileState): number | null => nextDealDue(s, s.lastRound);

export function endGame(state: PileState, now: number): PileResult<PileState> {
	if (state.phase === 'ended') return fail('GAME_NOT_RUNNING');
	const s = clone(state);
	s.phase = 'ended';
	s.pending = 0;
	s.lastDraw = 0;
	setTurn(s, null, now);
	return ok(s, [{ t: 'gameEnd' }]);
}

export interface PileGameResult {
	userId: string;
	name: string;
	wins: number;
}

export const results = (s: PileState): PileGameResult[] =>
	s.players.map((p) => ({ userId: p.userId, name: p.name, wins: p.wins }));

/** Every card is somewhere: draw pile, discards or a hand (property-tested). */
export const cardsInPlay = (s: PileState): number =>
	s.draw.length + s.discard.length + s.players.reduce((a, p) => a + p.hand.length, 0);
