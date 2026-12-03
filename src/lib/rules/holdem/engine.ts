import { dealDue as nextDealDue, everyoneReady, withDealClock } from '../nextDeal';
import type { Card } from '../cards';
import {
	award,
	borrow as lend,
	chargeInterest,
	floorChip,
	offerLoans,
	openAccount,
	payIn,
	pendingOffer as offerPending,
	pocket as pocketRest,
	takeCut
} from '../bank';
import { add, isValidAmount, noChips, takeFrom, valueOf } from '../chips';
import { bestHand, compareScores, type HandValue } from '../evaluator';
import { MAX_SEATS, MIN_PLAYERS, minBet } from './settings';
import type {
	GameEvent,
	HandResult,
	HoldemState,
	Intent,
	Phase,
	Player,
	Result,
	Settings
} from './types';
import { BETTING_PHASES } from './types';

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const fail = <T>(code: string): Result<T> => ({ ok: false, code });
export { conservationGap, results } from '../bank';

export function createGame(
	settings: Settings,
	gameNo: number,
	seated: { userId: string; name: string; seat: number }[]
): HoldemState {
	const state: HoldemState = {
		settings: clone(settings),
		gameNo,
		handNo: 0,
		phase: 'between',
		players: [],
		button: null,
		board: [],
		deck: [],
		pot: noChips(),
		currentBet: 0,
		minRaise: minBet(settings),
		toAct: null,
		turnNo: 0,
		turnStartedAt: 0,
		dealer: { issued: 0, lent: 0, repaid: 0, pocketed: 0 },
		lastHand: null
	};
	for (const p of seated) state.players.push(newPlayer(state, p.userId, p.name, p.seat));
	return state;
}

function newPlayer(state: HoldemState, userId: string, name: string, seat: number): Player {
	return {
		...openAccount(state.dealer, state.settings, userId, name, seat),
		hole: [],
		inHand: false,
		folded: false,
		allIn: false,
		streetBet: 0,
		contributed: 0,
		needsAction: false,
		canRaise: false
	};
}

const findPlayer = (s: HoldemState, userId: string) => s.players.find((p) => p.userId === userId);
const seated = (s: HoldemState) =>
	s.players.filter((p) => p.seat !== null).sort((a, b) => a.seat! - b.seat!);

export function sitDown(
	state: HoldemState,
	userId: string,
	name: string,
	seat: number
): Result<HoldemState> {
	if (state.phase === 'ended') return fail('GAME_NOT_RUNNING');
	if (!Number.isInteger(seat) || seat < 0 || seat >= MAX_SEATS) return fail('BAD_SEAT');
	if (seated(state).some((p) => p.seat === seat)) return fail('SEAT_TAKEN');
	const s = clone(state);
	let p = findPlayer(s, userId);
	if (p?.status === 'kicked') return fail('KICKED');
	if (p && p.seat !== null) return fail('ALREADY_SEATED');
	const events: GameEvent[] = [];
	if (!p) {
		p = newPlayer(s, userId, name, seat);
		s.players.push(p);
		events.push({ t: 'chips', from: 'dealer', to: userId, chips: p.stack, reason: 'issue' });
	} else {
		p.seat = seat;
		p.status = 'active';
	}
	events.push({ t: 'seat', userId, status: p.status, seat });
	return { ok: true, value: s, events };
}

export function leaveSeat(
	state: HoldemState,
	userId: string,
	now: number,
	kicked = false
): Result<HoldemState> {
	const s = clone(state);
	const p = findPlayer(s, userId);
	if (!p) return fail('NOT_SEATED');
	const events: GameEvent[] = [];
	if (p.inHand && !p.folded && BETTING_PHASES.includes(s.phase)) {
		const fromSeat = s.toAct === p.userId ? p.seat : null;
		p.folded = true;
		p.needsAction = false;
		events.push({ t: 'act', userId, kind: 'fold', forced: true });
		p.seat = null;
		p.status = kicked ? 'kicked' : 'left';
		events.push({ t: 'seat', userId, status: p.status, seat: null });
		advance(s, now, events, fromSeat);
	} else {
		p.seat = null;
		p.status = kicked ? 'kicked' : 'left';
		events.push({ t: 'seat', userId, status: p.status, seat: null });
	}
	return { ok: true, value: s, events };
}

export function forcedSkip(
	state: HoldemState,
	userId: string,
	turnNo: number,
	now: number
): Result<HoldemState> {
	if (state.toAct !== userId || state.turnNo !== turnNo) return fail('STALE_STATE');
	const s = clone(state);
	const p = findPlayer(s, userId)!;
	p.folded = true;
	p.needsAction = false;
	p.status = 'sitting_out';
	const events: GameEvent[] = [
		{ t: 'act', userId, kind: 'fold', forced: true },
		{ t: 'seat', userId, status: 'sitting_out', seat: p.seat }
	];
	advance(s, now, events, p.seat);
	return { ok: true, value: s, events };
}

const canBeDealt = (p: Player) => p.seat !== null && p.status === 'active' && valueOf(p.stack) > 0;
export const canStartHand = (s: HoldemState): boolean =>
	s.phase === 'between' && s.players.filter(canBeDealt).length >= MIN_PLAYERS;

function nextFrom(s: HoldemState, fromSeat: number, pred: (p: Player) => boolean): Player | null {
	const order = seated(s);
	for (let i = 1; i <= MAX_SEATS; i++) {
		const seat = (fromSeat + i) % MAX_SEATS;
		const p = order.find((q) => q.seat === seat);
		if (p && pred(p)) return p;
	}
	return null;
}

function commit(
	s: HoldemState,
	p: Player,
	amount: number,
	reason: 'ante' | 'blind' | 'bet',
	events: GameEvent[],
	countsTowardBet = true
): boolean {
	if (!payIn(s, p, amount, reason, events)) return false;
	p.contributed += amount;
	if (countsTowardBet) p.streetBet += amount;
	if (valueOf(p.stack) === 0) p.allIn = true;
	return true;
}

export function startHand(state: HoldemState, deck: Card[], now: number): Result<HoldemState> {
	if (!canStartHand(state)) return fail('CANNOT_START_HAND');
	if (deck.length !== 52 || new Set(deck).size !== 52) return fail('BAD_DECK');
	const s = clone(state);
	const events: GameEvent[] = [];
	s.handNo += 1;
	s.board = [];
	s.pot = noChips();
	s.lastHand = null;
	s.offer = null;
	for (const p of s.players) {
		Object.assign(p, {
			hole: [],
			inHand: false,
			folded: false,
			allIn: false,
			streetBet: 0,
			contributed: 0,
			needsAction: false,
			canRaise: false
		});
	}
	const dealt = s.players.filter(canBeDealt).sort((a, b) => a.seat! - b.seat!);
	for (const p of dealt) p.inHand = true;

	chargeInterest(dealt, events);

	const buttonP =
		s.button === null ? dealt[0]! : (nextFrom(s, s.button, (p) => p.inHand) ?? dealt[0]!);
	s.button = buttonP.seat!;
	const order: Player[] = [];
	let cur: Player | null = buttonP;
	for (let i = 0; i < dealt.length; i++) {
		cur = nextFrom(s, cur!.seat!, (p) => p.inHand);
		order.push(cur!);
	}
	events.push({ t: 'hand', handNo: s.handNo, button: s.button, dealt: order.map((p) => p.userId) });

	const remaining = [...deck];
	for (let round = 0; round < 2; round++) for (const p of order) p.hole.push(remaining.shift()!);
	for (const p of order) events.push({ t: 'hole', cards: [...p.hole], only: p.userId });
	s.deck = remaining;

	const ante = s.settings.ante;
	if (ante > 0)
		for (const p of order) {
			const amt = Math.min(ante, valueOf(p.stack));
			commit(s, p, amt, 'ante', events, false);
		}

	s.phase = 'preflop';
	s.currentBet = 0;
	s.minRaise = minBet(s.settings);
	for (const p of dealt) {
		p.needsAction = !p.allIn;
		p.canRaise = !p.allIn;
	}

	let firstToAct: Player | null;
	if (s.settings.blinds) {
		const headsUp = dealt.length === 2;
		const sb = headsUp ? buttonP : nextFrom(s, s.button, (p) => p.inHand)!;
		const bb = nextFrom(s, sb.seat!, (p) => p.inHand)!;
		for (const [p, amt] of [
			[sb, s.settings.blinds.small],
			[bb, s.settings.blinds.big]
		] as const) {
			if (p.allIn) continue;
			const paid = Math.min(amt, valueOf(p.stack));
			commit(s, p, paid, 'blind', events);
		}
		s.currentBet = Math.max(...dealt.map((p) => p.streetBet));
		s.minRaise = s.settings.blinds.big;
		for (const p of dealt) if (p.allIn) p.needsAction = false;
		firstToAct = nextFrom(s, bb.seat!, (p) => p.inHand && !p.allIn);
	} else {
		for (const p of dealt) if (p.allIn) p.needsAction = false;
		firstToAct = nextFrom(s, s.button, (p) => p.inHand && !p.allIn);
	}
	if (s.settings.skipPreflop) {
		dealStreet(s, events);
		firstToAct = nextFrom(s, s.button, canAct);
	}
	setTurn(s, null, now);
	if (firstToAct && needsToAct(s, firstToAct)) setTurn(s, firstToAct.userId, now);
	else advance(s, now, events, s.button);
	return { ok: true, value: s, events };
}

const live = (s: HoldemState) => s.players.filter((p) => p.inHand && !p.folded);
const canAct = (p: Player) => p.inHand && !p.folded && !p.allIn;
const needsToAct = (s: HoldemState, p: Player) =>
	canAct(p) &&
	(p.streetBet < s.currentBet || (p.needsAction && s.players.filter(canAct).length >= 2));

function setTurn(s: HoldemState, userId: string | null, now: number) {
	if (userId !== null || s.toAct !== null) s.turnNo += 1;
	s.toAct = userId;
	s.turnStartedAt = now;
}

export interface LegalActions {
	canFold: boolean;
	canCheck: boolean;
	toCall: number;
	canBet: boolean;
	canRaise: boolean;
	minTo: number;
	maxTo: number;
	stack: number;
}

export function legalActions(s: HoldemState, userId: string): LegalActions | null {
	const p = findPlayer(s, userId);
	if (!p || s.toAct !== userId || !canAct(p)) return null;
	const stack = valueOf(p.stack);
	const toCall = Math.min(s.currentBet - p.streetBet, stack);
	const maxTo = p.streetBet + stack;
	const betting = s.currentBet === 0;
	const minTo = betting
		? Math.min(minBet(s.settings), maxTo)
		: Math.min(s.currentBet + s.minRaise, maxTo);
	return {
		canFold: true,
		canCheck: toCall === 0,
		toCall,
		canBet: betting && stack > 0,
		canRaise: !betting && p.canRaise && stack > s.currentBet - p.streetBet,
		minTo,
		maxTo,
		stack
	};
}

export function act(
	state: HoldemState,
	userId: string,
	intent: Intent,
	now: number
): Result<HoldemState> {
	switch (intent.kind) {
		case 'borrow':
			return borrow(state, userId, intent.amount);
		case 'sitOut':
		case 'return':
			return setSitting(state, userId, intent.kind === 'sitOut');
		case 'show':
			return show(state, userId);
		case 'skip':
			return skip(state, userId);
	}
	const legal = legalActions(state, userId);
	if (!legal) return fail(BETTING_PHASES.includes(state.phase) ? 'NOT_YOUR_TURN' : 'NO_HAND');
	const s = clone(state);
	const p = findPlayer(s, userId)!;
	const events: GameEvent[] = [];
	const stack = legal.stack;

	const putIn = (to: number, kind: string): Result<HoldemState> | null => {
		const amount = to - p.streetBet;
		if (!commit(s, p, amount, 'bet', events)) return fail('INSUFFICIENT_CHIPS');
		const raisedBy = p.streetBet - s.currentBet;
		if (raisedBy > 0) {
			const full = raisedBy >= s.minRaise;
			const prevBet = s.currentBet;
			s.currentBet = p.streetBet;
			if (full) s.minRaise = raisedBy;
			for (const q of s.players) {
				if (q === p || !canAct(q)) continue;
				if (full) {
					q.needsAction = true;
					q.canRaise = true;
				} else {
					if (prevBet > 0 && !q.needsAction && q.streetBet === prevBet) q.canRaise = false;
					q.needsAction = true;
				}
			}
		}
		events.push({ t: 'act', userId, kind, amount: p.streetBet, allIn: p.allIn });
		return null;
	};

	let err: Result<HoldemState> | null = null;
	switch (intent.kind) {
		case 'fold':
			p.folded = true;
			events.push({ t: 'act', userId, kind: 'fold', ...(legal.canCheck && { free: true }) });
			break;
		case 'check':
			if (!legal.canCheck) return fail('ILLEGAL_ACTION');
			events.push({ t: 'act', userId, kind: 'check' });
			break;
		case 'call':
			if (legal.toCall === 0) return fail('ILLEGAL_ACTION');
			err = putIn(p.streetBet + legal.toCall, 'call');
			break;
		case 'bet':
			if (!legal.canBet) return fail('ILLEGAL_ACTION');
			if (!isValidAmount(intent.amount) || intent.amount > stack) return fail('INSUFFICIENT_CHIPS');
			if (intent.amount < legal.minTo) return fail('BELOW_MIN_BET');
			err = putIn(intent.amount, 'bet');
			break;
		case 'raise':
			if (!legal.canRaise) return fail('ILLEGAL_ACTION');
			if (!isValidAmount(intent.to) || intent.to > legal.maxTo) return fail('INSUFFICIENT_CHIPS');
			if (intent.to < legal.minTo) return fail('BELOW_MIN_RAISE');
			err = putIn(intent.to, 'raise');
			break;
		case 'allIn': {
			const to = legal.maxTo;
			if (to > s.currentBet && s.currentBet > 0 && !p.canRaise) {
				return fail('ILLEGAL_ACTION');
			}
			err = putIn(to, 'allIn');
			break;
		}
	}
	if (err) return err;
	p.needsAction = false;
	advance(s, now, events, p.seat);
	return { ok: true, value: s, events };
}

function advance(s: HoldemState, now: number, events: GameEvent[], fromSeat: number | null) {
	if (!BETTING_PHASES.includes(s.phase)) return;
	const stillIn = live(s);
	if (stillIn.length === 1) {
		finishHand(s, now, events);
		return;
	}
	const current = s.toAct ? findPlayer(s, s.toAct) : undefined;
	if (fromSeat === null && current && needsToAct(s, current)) return;
	if (s.players.some((p) => needsToAct(s, p))) {
		const start = fromSeat ?? current?.seat ?? s.button ?? 0;
		const next = nextFrom(s, start, (p) => needsToAct(s, p));
		if (next) {
			setTurn(s, next.userId, now);
			return;
		}
	}
	const actors = stillIn.filter((p) => !p.allIn);
	if (s.phase === 'river' || actors.length <= 1) {
		while (s.phase !== 'river') dealStreet(s, events);
		finishHand(s, now, events);
		return;
	}
	dealStreet(s, events);
	const first = nextFrom(s, s.button!, (p) => canAct(p));
	setTurn(s, first?.userId ?? null, now);
}

function dealStreet(s: HoldemState, events: GameEvent[]) {
	const nextPhase: Record<string, Phase> = { preflop: 'flop', flop: 'turn', turn: 'river' };
	const phase = nextPhase[s.phase]!;
	s.deck.shift();
	const count = phase === 'flop' ? 3 : 1;
	const cards = s.deck.splice(0, count);
	s.board.push(...cards);
	s.phase = phase;
	s.currentBet = 0;
	s.minRaise = minBet(s.settings);
	for (const p of s.players) {
		p.streetBet = 0;
		if (canAct(p)) {
			p.needsAction = true;
			p.canRaise = true;
		}
	}
	events.push({ t: 'board', street: phase, cards });
}

export interface SidePot {
	amount: number;
	eligible: string[];
}

export function buildPots(
	contribs: { userId: string; amount: number; folded: boolean }[]
): SidePot[] {
	const levels = [
		...new Set(contribs.filter((c) => !c.folded && c.amount > 0).map((c) => c.amount))
	].sort((a, b) => a - b);
	const pots: SidePot[] = [];
	let prev = 0;
	for (const level of levels) {
		const amount = contribs.reduce(
			(sum, c) => sum + Math.max(0, Math.min(c.amount, level) - Math.min(c.amount, prev)),
			0
		);
		const eligible = contribs.filter((c) => !c.folded && c.amount >= level).map((c) => c.userId);
		if (amount > 0) pots.push({ amount, eligible });
		prev = level;
	}
	const total = contribs.reduce((a, c) => a + c.amount, 0);
	const assigned = pots.reduce((a, p) => a + p.amount, 0);
	if (pots.length > 0 && total > assigned) pots[pots.length - 1]!.amount += total - assigned;
	return pots;
}

function finishHand(s: HoldemState, now: number, events: GameEvent[]) {
	const stillIn = live(s);
	const contested = stillIn.length > 1;
	const values = new Map<string, HandValue>();
	const result: HandResult = {
		handNo: s.handNo,
		uncontested: !contested,
		winners: [],
		revealed: [],
		pocketed: 0
	};
	if (contested) {
		for (const p of stillIn) {
			const v = bestHand([...p.hole, ...s.board]);
			values.set(p.userId, v);
			result.revealed.push({
				userId: p.userId,
				cards: [...p.hole],
				category: v.category,
				best: v.cards
			});
			events.push({
				t: 'reveal',
				userId: p.userId,
				cards: [...p.hole],
				category: v.category,
				best: v.cards
			});
		}
	}
	if (s.settings.showAll)
		for (const p of s.players) {
			if (!p.inHand || p.hole.length !== 2) continue;
			if (result.revealed.some((r) => r.userId === p.userId)) continue;
			const r = revealOf(p, s.board);
			result.revealed.push(r);
			events.push({ t: 'reveal', ...r });
		}
	const pots = buildPots(
		s.players
			.filter((p) => p.inHand)
			.map((p) => ({ userId: p.userId, amount: p.contributed, folded: p.folded }))
	);
	const won = new Map<string, number>();
	let pocket = 0;
	for (const pot of pots) {
		let winners = pot.eligible;
		if (contested && winners.length > 1) {
			let top: number[] | null = null;
			for (const id of pot.eligible) {
				const sc = values.get(id)!.score;
				if (!top || compareScores(sc, top) > 0) top = sc;
			}
			winners = pot.eligible.filter((id) => compareScores(values.get(id)!.score, top!) === 0);
		}
		const share = floorChip(pot.amount / winners.length);
		pocket += pot.amount - share * winners.length;
		for (const id of winners) won.set(id, (won.get(id) ?? 0) + share);
	}

	for (const [userId, amount] of won) {
		const p = findPlayer(s, userId)!;
		award(s, p, amount, events);
		const v = values.get(userId);
		result.winners.push({ userId, amount, category: v?.category ?? null, cards: v?.cards ?? [] });
		events.push({
			t: 'win',
			userId,
			amount,
			category: v?.category ?? null,
			uncontested: !contested
		});
		takeCut(s, p, amount - p.contributed, events);
	}
	pocketRest(s, pocket, events);
	result.pocketed = pocket;
	if (valueOf(s.pot) !== 0) throw new Error('pot not empty after payout');
	for (const p of s.players)
		if (p.inHand && valueOf(p.stack) === 0) events.push({ t: 'bust', userId: p.userId });
	for (const p of s.players) {
		p.streetBet = 0;
		p.needsAction = false;
		p.canRaise = false;
		if (p.folded) p.hole = [];
	}
	s.lastHand = result;
	s.phase = 'between';
	s.currentBet = 0;
	setTurn(s, null, now);
	events.push({ t: 'handEnd', handNo: s.handNo });
}

/** Only while Telly's offer is open: once the next hand is under way, not for a showdown. */
const borrow = (state: HoldemState, userId: string, amount: number): Result<HoldemState> =>
	lend(state, state.handNo, userId, amount);

function setSitting(state: HoldemState, userId: string, out: boolean): Result<HoldemState> {
	const p = findPlayer(state, userId);
	if (!p || p.seat === null) return fail('NOT_SEATED');
	const status = out ? 'sitting_out' : 'active';
	if (p.status === status) return { ok: true, value: state, events: [] };
	const s = clone(state);
	const q = findPlayer(s, userId)!;
	q.status = status;
	return { ok: true, value: s, events: [{ t: 'seat', userId, status, seat: q.seat }] };
}

function show(state: HoldemState, userId: string): Result<HoldemState> {
	const last = state.lastHand;
	const p = findPlayer(state, userId);
	if (state.phase !== 'between' || !last?.uncontested || !p) return fail('ILLEGAL_ACTION');
	if (!last.winners.some((w) => w.userId === userId)) return fail('ILLEGAL_ACTION');
	if (last.revealed.some((r) => r.userId === userId) || p.hole.length !== 2)
		return { ok: true, value: state, events: [] };
	const s = clone(state);
	const r = revealOf(findPlayer(s, userId)!, s.board);
	s.lastHand!.revealed.push(r);
	return { ok: true, value: s, events: [{ t: 'reveal', ...r }] };
}

/** A hand turned up: its best five once there is a flop, otherwise just the two cards. */
function revealOf(p: Player, board: Card[]): HandResult['revealed'][number] {
	const v = board.length >= 3 ? bestHand([...p.hole, ...board]) : null;
	return {
		userId: p.userId,
		cards: [...p.hole],
		category: v?.category ?? 'highCard',
		best: v?.cards ?? [...p.hole]
	};
}

function skip(state: HoldemState, userId: string): Result<HoldemState> {
	const p = findPlayer(state, userId);
	if (!p || p.status !== 'active') return fail('ILLEGAL_ACTION');
	if (state.phase !== 'between' || !state.lastHand) return { ok: true, value: state, events: [] };
	if (state.lastHand.skipped?.includes(userId)) return { ok: true, value: state, events: [] };
	const s = clone(state);
	s.lastHand!.skipped = [...(s.lastHand!.skipped ?? []), userId];
	return { ok: true, value: s, events: [] };
}

export const everyoneSkipped = (s: HoldemState): boolean => everyoneReady(s, s.lastHand);

/** Between hands: once half the table is ready, the clock starts on the rest (`nextDeal`). */
export function startDealClock(s: HoldemState, now: number): HoldemState {
	const last = withDealClock(s, s.lastHand, now);
	return last === s.lastHand ? s : { ...s, lastHand: last };
}

/** When the next hand is due; Telly's loan offer means it is under way. */
export const dealDue = (s: HoldemState): number | null =>
	nextDealDue(s, s.lastHand, s.offer?.handNo === s.handNo);

/** Who Telly's loan offer is still waiting on (borrowing, sitting out or leaving answers it). */
export const pendingOffer = (s: HoldemState): string[] => offerPending(s, s.handNo);

/** The next hand is due: Telly's loan offer goes first (`bank.offerLoans`). */
export const beforeHand = (
	state: HoldemState,
	now: number
): { value: HoldemState; events: GameEvent[]; wait: number | null } =>
	offerLoans(state, state.handNo, now, (p) => canBeDealt(p as Player), MIN_PLAYERS);

export function endGame(state: HoldemState, now: number): Result<HoldemState> {
	if (state.phase === 'ended') return fail('GAME_NOT_RUNNING');
	const s = clone(state);
	const events: GameEvent[] = [];
	if (BETTING_PHASES.includes(s.phase)) {
		for (const p of s.players) {
			if (!p.inHand || p.contributed === 0) continue;
			const { given, remaining } = takeFrom(s.pot, p.contributed);
			s.pot = remaining;
			p.stack = add(p.stack, given);
			events.push({ t: 'chips', from: 'pot', to: p.userId, chips: given, reason: 'refund' });
		}
	}
	for (const p of s.players)
		Object.assign(p, {
			inHand: false,
			folded: false,
			allIn: false,
			streetBet: 0,
			contributed: 0,
			hole: []
		});
	s.phase = 'ended';
	s.board = [];
	s.deck = [];
	setTurn(s, null, now);
	events.push({ t: 'gameEnd' });
	return { ok: true, value: s, events };
}
