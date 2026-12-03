// Peek's rules: a pure reducer over PeekState. Everyone antes, gets four cards
// face down and sees two of them. On your turn draw from the deck or take the
// pile's top card and swap it in, or knock: everyone else has one more turn,
// then the cards turn up and the lowest total takes the pot.
import {
	award,
	borrow,
	chargeInterest,
	floorChip,
	offerLoans,
	openAccount,
	payIn,
	pendingOffer as offerPending,
	pocket,
	takeCut
} from '../bank';
import type { Card } from '../cards';
import { add, noChips, takeFrom, valueOf } from '../chips';
import { shuffleWith } from '../deck';
import { MAX_SEATS, MIN_PLAYERS } from '../holdem/settings';
import { dealDue as nextDealDue, everyoneReady, withDealClock } from '../nextDeal';
import { knockPenalty, OPENING_SLOTS, PEEK_CARDS, powerOf, totalOf } from './settings';
import type {
	PeekEvent,
	PeekHand,
	PeekIntent,
	PeekPlayer,
	PeekResult,
	PeekSettings,
	PeekState,
	Power,
	Spot,
	Stage
} from './types';

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const fail = <T>(code: string): PeekResult<T> => ({ ok: false, code });
const ok = <T>(value: T, events: PeekEvent[]): PeekResult<T> => ({ ok: true, value, events });

export function createGame(
	settings: PeekSettings,
	gameNo: number,
	seated: { userId: string; name: string; seat: number }[],
	key: string
): PeekState {
	const s: PeekState = {
		settings: clone(settings),
		key,
		gameNo,
		roundNo: 0,
		phase: 'between',
		players: [],
		deck: [],
		discard: [],
		pot: noChips(),
		toAct: null,
		turnNo: 0,
		turnStartedAt: 0,
		stage: 'draw',
		held: null,
		looked: null,
		knocker: null,
		lastTurns: [],
		starter: null,
		reshuffles: 0,
		dealer: { issued: 0, lent: 0, repaid: 0, pocketed: 0 },
		lastRound: null
	};
	for (const p of seated) s.players.push(newPlayer(s, p.userId, p.name, p.seat));
	return s;
}

const newPlayer = (s: PeekState, userId: string, name: string, seat: number): PeekPlayer => ({
	...openAccount(s.dealer, s.settings, userId, name, seat),
	cards: [],
	known: [],
	inRound: false,
	folded: false,
	contributed: 0,
	glimpses: []
});

const findPlayer = (s: PeekState, userId: string) => s.players.find((p) => p.userId === userId);
/** dealt into this round and still in it */
const live = (p: PeekPlayer) => p.inRound && !p.folded;
const canBeDealt = (p: PeekPlayer) =>
	p.seat !== null && p.status === 'active' && valueOf(p.stack) > 0;

function setTurn(s: PeekState, userId: string | null, now: number) {
	s.toAct = userId;
	s.turnNo += 1;
	s.turnStartedAt = now;
	s.stage = 'draw';
	s.held = null;
	s.looked = null;
}

/** The next player in seat order after `fromSeat` who `pred` says may go. */
function nextFrom(
	s: PeekState,
	fromSeat: number,
	pred: (p: PeekPlayer) => boolean
): PeekPlayer | null {
	const ring = s.players
		.filter((p) => p.seat !== null && pred(p))
		.sort((a, b) => a.seat! - b.seat!);
	return ring.find((p) => p.seat! > fromSeat) ?? ring[0] ?? null;
}

function reshuffle(s: PeekState, events: PeekEvent[]) {
	if (s.discard.length <= 1) return;
	const top = s.discard.pop()!;
	s.reshuffles += 1;
	const back = shuffleWith(s.key, `peek:${s.gameNo}:${s.roundNo}:${s.reshuffles}`, s.discard);
	s.discard = [top];
	s.deck.push(...back);
	events.push({ t: 'reshuffle', count: back.length });
}

export const canStartRound = (s: PeekState): boolean =>
	s.phase === 'between' && s.players.filter(canBeDealt).length >= MIN_PLAYERS;

export function startRound(state: PeekState, deck: Card[], now: number): PeekResult<PeekState> {
	if (!canStartRound(state)) return fail('CANNOT_START_HAND');
	if (deck.length !== 52 || new Set(deck).size !== 52) return fail('BAD_DECK');
	const s = clone(state);
	const events: PeekEvent[] = [];
	s.roundNo += 1;
	s.phase = 'playing';
	s.pot = noChips();
	s.lastRound = null;
	s.offer = null;
	s.knocker = null;
	s.lastTurns = [];
	s.reshuffles = 0;
	s.deck = [...deck];
	s.discard = [];
	for (const p of s.players)
		Object.assign(p, {
			cards: [],
			known: [],
			inRound: canBeDealt(p),
			folded: false,
			contributed: 0,
			glimpses: []
		});
	const dealt = s.players.filter((p) => p.inRound).sort((a, b) => a.seat! - b.seat!);
	const first =
		s.starter === null ? dealt[0]! : (dealt.find((p) => p.seat! > s.starter!) ?? dealt[0]!);
	s.starter = first.seat;
	const from = dealt.indexOf(first);
	const order = [...dealt.slice(from), ...dealt.slice(0, from)];
	chargeInterest(order, events);
	for (const p of order) {
		const amount = floorChip(Math.min(s.settings.ante, valueOf(p.stack)));
		if (payIn(s, p, amount, 'ante', events)) p.contributed += amount;
	}
	for (let i = 0; i < PEEK_CARDS; i++) for (const p of order) p.cards.push(s.deck.shift()!);
	for (const p of order) {
		p.known = p.cards.map((_, i) => OPENING_SLOTS.includes(i));
		p.glimpses = OPENING_SLOTS.map((slot) => ({ owner: p.userId, slot, card: p.cards[slot]! }));
	}
	const top = s.deck.shift()!;
	s.discard = [top];
	events.unshift({ t: 'round', roundNo: s.roundNo, dealt: order.map((p) => p.userId), top });
	setTurn(s, first.userId, now);
	return ok(s, events);
}

export interface PeekLegal {
	stage: Stage;
	/** the card you hold, if any (from the deck: only you see it) */
	held: Card | null;
	draw: boolean;
	take: boolean;
	knock: boolean;
	/** put the held card into one of your four */
	place: boolean;
	toss: boolean;
	/** the power you are using, if any */
	power: Power | null;
	/** players whose cards your power can reach */
	targets: string[];
	/** a black king's look, waiting for you to swap it or not */
	looked: Spot | null;
	pass: boolean;
}

/** Whose cards a power can reach: anyone else still in; a knocker's can't be swapped. */
function reachable(s: PeekState, userId: string, swapping: boolean): string[] {
	return s.players
		.filter((p) => live(p) && p.userId !== userId && !(swapping && p.userId === s.knocker))
		.map((p) => p.userId);
}

const powerNow = (s: PeekState): Power | null =>
	s.stage === 'power' || s.stage === 'trade' ? powerOf(s.discard.at(-1)!) : null;

export function legalActions(s: PeekState, userId: string): PeekLegal | null {
	const p = findPlayer(s, userId);
	if (!p || s.phase !== 'playing' || s.toAct !== userId || !live(p)) return null;
	const power = powerNow(s);
	const cards = s.deck.length + Math.max(0, s.discard.length - 1);
	return {
		stage: s.stage,
		held: s.held,
		draw: s.stage === 'draw' && cards > 0,
		take: s.stage === 'draw' && s.discard.length > 0,
		knock: s.stage === 'draw' && s.knocker === null,
		place: s.stage === 'drawn' || s.stage === 'taken',
		toss: s.stage === 'drawn',
		power,
		targets: power ? reachable(s, userId, power === 'swap' || power === 'lookSwap') : [],
		looked: s.looked,
		pass: s.stage === 'power' || s.stage === 'trade'
	};
}

const validSlot = (slot: number) => Number.isInteger(slot) && slot >= 0 && slot < PEEK_CARDS;

/** Your turn is over: the next player, or after a knock the next with a last turn, or the end. */
function endTurn(s: PeekState, p: PeekPlayer, now: number, events: PeekEvent[]) {
	s.lastTurns = s.lastTurns.filter((id) => id !== p.userId);
	settle(s, p.seat ?? s.starter ?? 0, now, events);
}

/** Whose turn it is now, from `fromSeat`; the round ends when nobody is left to go. */
function settle(s: PeekState, fromSeat: number, now: number, events: PeekEvent[]) {
	if (s.phase !== 'playing') return;
	if (s.players.filter(live).length <= 1) return finishRound(s, now, events);
	const next =
		s.knocker === null
			? nextFrom(s, fromSeat, live)
			: nextFrom(s, fromSeat, (q) => live(q) && s.lastTurns.includes(q.userId));
	if (!next) return finishRound(s, now, events);
	setTurn(s, next.userId, now);
}

function startTurn(p: PeekPlayer) {
	p.glimpses = [];
}

function look(s: PeekState, p: PeekPlayer, at: Spot, events: PeekEvent[]) {
	const owner = findPlayer(s, at.owner)!;
	const card = owner.cards[at.slot]!;
	p.glimpses = [...p.glimpses, { ...at, card }];
	if (owner === p) p.known[at.slot] = true;
	events.push({ t: 'looked', userId: p.userId, at });
}

/** Swap one of yours with one of theirs. You know yours only if you looked at it first. */
function trade(s: PeekState, p: PeekPlayer, slot: number, at: Spot, seen: boolean) {
	const other = findPlayer(s, at.owner)!;
	const mine = p.cards[slot]!;
	p.cards[slot] = other.cards[at.slot]!;
	other.cards[at.slot] = mine;
	p.known[slot] = seen;
	other.known[at.slot] = false;
}

export function act(
	state: PeekState,
	userId: string,
	intent: PeekIntent,
	now: number
): PeekResult<PeekState> {
	const found = findPlayer(state, userId);
	if (!found || found.seat === null) return fail('NOT_SEATED');
	switch (intent.kind) {
		case 'borrow': {
			const r = borrow(state, state.roundNo, userId, intent.amount);
			return r.ok ? ok(r.value, r.events) : fail(r.code);
		}
		case 'sitOut':
		case 'return': {
			const status = intent.kind === 'sitOut' ? 'sitting_out' : 'active';
			if (found.status === status) return ok(state, []);
			const s = clone(state);
			const p = findPlayer(s, userId)!;
			p.status = status;
			return ok(s, [{ t: 'seat', userId, status, seat: p.seat }]);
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
	const events: PeekEvent[] = [];
	switch (intent.kind) {
		case 'draw':
			if (!legal.draw) return fail('ILLEGAL_ACTION');
			if (!s.deck.length) reshuffle(s, events);
			startTurn(p);
			s.held = s.deck.shift()!;
			s.stage = 'drawn';
			events.push({ t: 'drew', userId, from: 'deck' });
			break;
		case 'take':
			if (!legal.take) return fail('ILLEGAL_ACTION');
			startTurn(p);
			s.held = s.discard.pop()!;
			s.stage = 'taken';
			events.push({ t: 'drew', userId, from: 'pile' });
			break;
		case 'knock':
			if (!legal.knock) return fail('ILLEGAL_ACTION');
			startTurn(p);
			s.knocker = userId;
			s.lastTurns = s.players.filter((q) => live(q) && q !== p).map((q) => q.userId);
			events.push({ t: 'knock', userId });
			endTurn(s, p, now, events);
			break;
		case 'place': {
			if (!legal.place) return fail('ILLEGAL_ACTION');
			if (!validSlot(intent.slot)) return fail('BAD_SLOT');
			const out = p.cards[intent.slot]!;
			p.cards[intent.slot] = s.held!;
			p.known[intent.slot] = true;
			s.discard.push(out);
			events.push({ t: 'placed', userId, slot: intent.slot, out });
			endTurn(s, p, now, events);
			break;
		}
		case 'toss': {
			if (!legal.toss) return fail('ILLEGAL_ACTION');
			const card = s.held!;
			s.discard.push(card);
			s.held = null;
			const power = powerOf(card);
			const usable =
				power && (power === 'lookMine' || reachable(s, userId, power !== 'lookTheirs').length > 0);
			events.push({ t: 'tossed', userId, card, power: usable ? power : null });
			if (usable) s.stage = 'power';
			else endTurn(s, p, now, events);
			break;
		}
		case 'look': {
			const power = legal.power;
			if (s.stage !== 'power' || !power || power === 'swap') return fail('ILLEGAL_ACTION');
			if (!validSlot(intent.slot)) return fail('BAD_SLOT');
			const mine = power === 'lookMine';
			if (mine ? intent.target !== userId : !legal.targets.includes(intent.target))
				return fail('BAD_TARGET');
			const at = { owner: intent.target, slot: intent.slot };
			look(s, p, at, events);
			if (power === 'lookSwap') {
				s.stage = 'trade';
				s.looked = at;
			} else endTurn(s, p, now, events);
			break;
		}
		case 'trade': {
			const power = legal.power;
			if (!validSlot(intent.slot) || !validSlot(intent.theirs)) return fail('BAD_SLOT');
			const at = { owner: intent.target, slot: intent.theirs };
			if (s.stage === 'power' && power === 'swap') {
				if (!legal.targets.includes(intent.target)) return fail('BAD_TARGET');
				trade(s, p, intent.slot, at, false);
			} else if (s.stage === 'trade' && s.looked) {
				if (s.looked.owner !== at.owner || s.looked.slot !== at.slot) return fail('BAD_TARGET');
				if (!legal.targets.includes(at.owner)) return fail('BAD_TARGET');
				trade(s, p, intent.slot, at, true);
			} else return fail('ILLEGAL_ACTION');
			events.push({ t: 'traded', userId, a: { owner: userId, slot: intent.slot }, b: at });
			endTurn(s, p, now, events);
			break;
		}
		case 'pass':
			if (!legal.pass) return fail('ILLEGAL_ACTION');
			events.push({ t: 'passed', userId });
			endTurn(s, p, now, events);
			break;
		default:
			return fail('ILLEGAL_ACTION');
	}
	return ok(s, events);
}

/** Out of the round: a held card goes back where it came from, the ante stays in the pot. */
function fold(s: PeekState, p: PeekPlayer, now: number, events: PeekEvent[]) {
	if (s.phase !== 'playing' || !live(p)) return;
	const wasUp = s.toAct === p.userId;
	if (wasUp && s.held !== null) {
		(s.stage === 'taken' ? s.discard : s.deck).push(s.held);
		s.held = null;
	}
	s.deck.push(...p.cards);
	p.folded = true;
	p.cards = [];
	p.known = [];
	p.glimpses = [];
	s.lastTurns = s.lastTurns.filter((id) => id !== p.userId);
	events.push({ t: 'fold', userId: p.userId });
	if (wasUp) settle(s, p.seat ?? s.starter ?? 0, now, events);
	else if (s.players.filter(live).length <= 1) finishRound(s, now, events);
}

/** The cards turn up; the lowest total takes the pot, and a knock that didn't win pays in first. */
function finishRound(s: PeekState, now: number, events: PeekEvent[]) {
	const left = s.players.filter(live);
	const uncontested = left.length <= 1;
	const hands: PeekHand[] = uncontested
		? []
		: left.map((p) => ({ userId: p.userId, cards: [...p.cards], total: totalOf(p.cards) }));
	if (hands.length) events.push({ t: 'reveal', hands });
	const low = Math.min(...hands.map((h) => h.total));
	const winners = uncontested
		? left
		: left.filter((p) => hands.find((h) => h.userId === p.userId)!.total === low);
	let penalty = 0;
	const knocker = s.knocker ? findPlayer(s, s.knocker) : null;
	if (knocker && live(knocker) && !winners.includes(knocker) && winners.length) {
		const amount = floorChip(Math.min(knockPenalty(s.settings), valueOf(knocker.stack)));
		if (amount > 0 && payIn(s, knocker, amount, 'bet', events)) {
			knocker.contributed += amount;
			penalty = amount;
		}
	}
	const total = valueOf(s.pot);
	const won: { userId: string; amount: number }[] = [];
	let rest = total;
	if (winners.length) {
		const share = floorChip(total / winners.length);
		for (const w of winners) {
			award(s, w, share, events);
			events.push({ t: 'win', userId: w.userId, amount: share });
			takeCut(s, w, share - w.contributed, events);
			won.push({ userId: w.userId, amount: share });
			rest -= share;
		}
	}
	pocket(s, rest, events);
	if (valueOf(s.pot) !== 0) throw new Error('pot not empty after payout');
	for (const p of s.players)
		if (p.inRound && valueOf(p.stack) === 0) events.push({ t: 'bust', userId: p.userId });
	s.lastRound = {
		roundNo: s.roundNo,
		knocker: s.knocker,
		uncontested,
		winners: won,
		hands,
		penalty,
		pocketed: rest
	};
	s.phase = 'between';
	s.knocker = null;
	s.lastTurns = [];
	for (const p of s.players) p.glimpses = [];
	setTurn(s, null, now);
	events.push({ t: 'roundEnd', roundNo: s.roundNo });
}

export function sitDown(
	state: PeekState,
	userId: string,
	name: string,
	seat: number
): PeekResult<PeekState> {
	if (state.phase === 'ended') return fail('GAME_NOT_RUNNING');
	if (!Number.isInteger(seat) || seat < 0 || seat >= MAX_SEATS) return fail('BAD_SEAT');
	if (state.players.some((p) => p.seat === seat)) return fail('SEAT_TAKEN');
	const s = clone(state);
	let p = findPlayer(s, userId);
	if (p?.status === 'kicked') return fail('KICKED');
	if (p && p.seat !== null) return fail('ALREADY_SEATED');
	const events: PeekEvent[] = [];
	if (!p) {
		p = newPlayer(s, userId, name, seat);
		s.players.push(p);
		events.push({ t: 'chips', from: 'dealer', to: userId, chips: p.stack, reason: 'issue' });
	} else Object.assign(p, { seat, status: 'active' });
	events.push({ t: 'seat', userId, status: p.status, seat });
	return ok(s, events);
}

export function leaveSeat(
	state: PeekState,
	userId: string,
	now: number,
	kicked = false
): PeekResult<PeekState> {
	const s = clone(state);
	const p = findPlayer(s, userId);
	if (!p) return fail('NOT_SEATED');
	const events: PeekEvent[] = [];
	fold(s, p, now, events);
	p.seat = null;
	p.status = kicked ? 'kicked' : 'left';
	events.push({ t: 'seat', userId, status: p.status, seat: null });
	return ok(s, events);
}

/** The table skipped someone who wasn't playing: out of the round, sitting out. */
export function forcedSkip(
	state: PeekState,
	userId: string,
	turnNo: number,
	now: number
): PeekResult<PeekState> {
	if (state.toAct !== userId || state.turnNo !== turnNo) return fail('STALE_STATE');
	const s = clone(state);
	const p = findPlayer(s, userId)!;
	const events: PeekEvent[] = [];
	fold(s, p, now, events);
	p.status = 'sitting_out';
	events.push({ t: 'seat', userId, status: 'sitting_out', seat: p.seat });
	return ok(s, events);
}

export const everyoneSkipped = (s: PeekState): boolean => everyoneReady(s, s.lastRound);

/** Between rounds: once half the table is ready, the clock starts on the rest (`nextDeal`). */
export function startDealClock(s: PeekState, now: number): PeekState {
	const last = withDealClock(s, s.lastRound, now);
	return last === s.lastRound ? s : { ...s, lastRound: last };
}

/** When the next round is due; Telly's loan offer means it is under way. */
export const dealDue = (s: PeekState): number | null =>
	nextDealDue(s, s.lastRound, s.offer?.handNo === s.roundNo);

export const pendingOffer = (s: PeekState): string[] => offerPending(s, s.roundNo);

/** The next round is due: Telly's loan offer goes first (`bank.offerLoans`). */
export const beforeRound = (
	state: PeekState,
	now: number
): { value: PeekState; events: PeekEvent[]; wait: number | null } =>
	offerLoans(state, state.roundNo, now, (p) => canBeDealt(p as PeekPlayer), MIN_PLAYERS);

export function endGame(state: PeekState, now: number): PeekResult<PeekState> {
	if (state.phase === 'ended') return fail('GAME_NOT_RUNNING');
	const s = clone(state);
	const events: PeekEvent[] = [];
	if (s.phase === 'playing')
		for (const p of s.players) {
			if (!p.inRound || p.contributed === 0) continue;
			const { given, remaining } = takeFrom(s.pot, p.contributed);
			s.pot = remaining;
			p.stack = add(p.stack, given);
			events.push({ t: 'chips', from: 'pot', to: p.userId, chips: given, reason: 'refund' });
		}
	for (const p of s.players)
		Object.assign(p, {
			cards: [],
			known: [],
			inRound: false,
			folded: false,
			contributed: 0,
			glimpses: []
		});
	s.phase = 'ended';
	s.deck = [];
	s.discard = [];
	s.knocker = null;
	s.lastTurns = [];
	setTurn(s, null, now);
	events.push({ t: 'gameEnd' });
	return ok(s, events);
}

/** Every card is somewhere: the deck, the pile, someone's four or a hand (property-tested). */
export const cardsInPlay = (s: PeekState): number =>
	s.deck.length +
	s.discard.length +
	(s.held === null ? 0 : 1) +
	s.players.reduce((a, p) => a + p.cards.length, 0);
