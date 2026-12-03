// The money every chip game shares: paying into the pot with change, Telly's
// loans and their interest, his cut of a winner's profit, and the final count.
import {
	add,
	choosePayment,
	fromAmount,
	isValidAmount,
	pay,
	SMALLEST,
	sub,
	takeFrom,
	valueOf,
	type Chips
} from './chips';

export const INTEREST_PERCENT = 2;
/** How long the next deal waits for a broke player to answer Telly's loan offer. */
export const LOAN_OFFER_MS = 60_000;

export const floorChip = (n: number): number => Math.floor(n / SMALLEST) * SMALLEST;

export type ChipReason =
	'ante' | 'blind' | 'bet' | 'change' | 'win' | 'refund' | 'loan' | 'repay' | 'pocket' | 'issue';

export type MoneyEvent =
	| { t: 'chips'; from: string; to: string; chips: Chips; reason: ChipReason }
	| { t: 'repay'; userId: string; amount: number }
	| { t: 'pocket'; amount: number }
	| { t: 'loan'; userId: string; amount: number }
	| { t: 'interest'; userId: string; amount: number }
	| { t: 'bust'; userId: string };

/** Where the bank's events go: any game's event list. */
type Events = { push(e: MoneyEvent): unknown };

export type SeatStatus = 'active' | 'sitting_out' | 'left' | 'kicked';

export interface Account {
	userId: string;
	name: string;
	seat: number | null;
	status: SeatStatus;
	stack: Chips;
	debt: number;
	borrowed: number;
	interestCharged: number;
	interestAccrual: number;
	repaid: number;
}

export interface Ledger {
	issued: number;
	lent: number;
	repaid: number;
	pocketed: number;
}

/** Telly offering loans before hand `handNo + 1`: who, and until when (ms). */
export interface LoanOffer {
	handNo: number;
	userIds: string[];
	until: number;
}

export interface Banked<P extends Account = Account> {
	settings: { startingChips: Chips };
	phase: string;
	players: P[];
	pot: Chips;
	dealer: Ledger;
	offer?: LoanOffer | null;
}

export const startingValue = (s: { startingChips: Chips }) => valueOf(s.startingChips);
/** The most one loan can be; there is no limit on how many or on the total owed. */
export const loanLimit = (s: { startingChips: Chips }): number => startingValue(s);

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/** A new player's account, their starting chips issued by Telly. */
export function openAccount(
	dealer: Ledger,
	settings: { startingChips: Chips },
	userId: string,
	name: string,
	seat: number
): Account {
	dealer.issued += startingValue(settings);
	return {
		userId,
		name,
		seat,
		status: 'active',
		stack: clone(settings.startingChips),
		debt: 0,
		borrowed: 0,
		interestCharged: 0,
		interestAccrual: 0,
		repaid: 0
	};
}

/**
 * `amount` from a stack into the pot. Change comes from the pot when it has
 * the right chips, otherwise from Telly. False when the stack is too small.
 */
export function payIn(
	s: { pot: Chips },
	p: Account,
	amount: number,
	reason: 'ante' | 'blind' | 'bet',
	events: Events
): boolean {
	const payment = pay(p.stack, amount);
	if (!payment) return false;
	const over = valueOf(payment.change);
	const inPot = over > 0 ? choosePayment(s.pot, over) : null;
	const fromPot = inPot !== null && valueOf(inPot) === over;
	if (fromPot) {
		p.stack = add(sub(p.stack, payment.tossed), inPot);
		s.pot = add(sub(s.pot, inPot), payment.tossed);
	} else {
		p.stack = payment.stackAfter;
		s.pot = add(s.pot, payment.received);
	}
	events.push({ t: 'chips', from: p.userId, to: 'pot', chips: payment.tossed, reason });
	if (over > 0)
		events.push({
			t: 'chips',
			from: fromPot ? 'pot' : 'dealer',
			to: p.userId,
			chips: fromPot ? inPot : payment.change,
			reason: 'change'
		});
	return true;
}

/** Each hand a debtor plays adds interest, in 5s, never more in all than they borrowed. */
export function chargeInterest(players: Account[], events: Events) {
	for (const p of players) {
		if (p.debt <= 0) continue;
		const room = p.borrowed - p.interestCharged;
		if (room <= 0) {
			p.interestAccrual = 0;
			continue;
		}
		p.interestAccrual += p.debt * INTEREST_PERCENT;
		let charged = 0;
		while (p.interestAccrual >= SMALLEST * 100 && charged + SMALLEST <= room) {
			p.interestAccrual -= SMALLEST * 100;
			charged += SMALLEST;
		}
		if (charged > 0) {
			p.debt += charged;
			p.interestCharged += charged;
			events.push({ t: 'interest', userId: p.userId, amount: charged });
		}
	}
}

/** `amount` from the pot to a winner. */
export function award(s: Banked, p: Account, amount: number, events: Events) {
	const { given, remaining } = takeFrom(s.pot, amount);
	s.pot = remaining;
	p.stack = add(p.stack, given);
	events.push({ t: 'chips', from: 'pot', to: p.userId, chips: given, reason: 'win' });
}

/** Half a debtor's profit from a pot goes to Telly, never more than they owe. */
export function takeCut(s: Banked, p: Account, profit: number, events: Events) {
	if (p.debt <= 0 || profit <= 0) return;
	const repay = Math.min(p.debt, floorChip(profit / 2));
	if (repay <= 0) return;
	const payment = pay(p.stack, repay)!;
	p.stack = payment.stackAfter;
	p.debt -= repay;
	p.repaid += repay;
	s.dealer.repaid += repay;
	events.push({ t: 'chips', from: p.userId, to: 'dealer', chips: payment.tossed, reason: 'repay' });
	if (valueOf(payment.change) > 0)
		events.push({
			t: 'chips',
			from: 'dealer',
			to: p.userId,
			chips: payment.change,
			reason: 'change'
		});
	events.push({ t: 'repay', userId: p.userId, amount: repay });
}

/** What a split can't share out in whole chips goes to Telly. */
export function pocket(s: Banked, amount: number, events: Events) {
	if (amount <= 0) return;
	const { given, remaining } = takeFrom(s.pot, amount);
	s.pot = remaining;
	s.dealer.pocketed += amount;
	events.push({ t: 'chips', from: 'pot', to: 'dealer', chips: given, reason: 'pocket' });
	events.push({ t: 'pocket', amount });
}

/** Broke and seated: Telly makes this player an offer, however much they already owe. */
export const tempted = (p: Account) =>
	p.seat !== null && p.status === 'active' && valueOf(p.stack) === 0;

/** Who Telly's loan offer before hand `handNo + 1` is still waiting on. */
export function pendingOffer(s: Banked, handNo: number): string[] {
	if (s.phase !== 'between' || !s.offer || s.offer.handNo !== handNo) return [];
	return s.offer.userIds.filter((id) => {
		const p = s.players.find((q) => q.userId === id);
		return !!p && tempted(p);
	});
}

/** A loan while Telly's offer is open. */
export function borrow<S extends Banked>(
	state: S,
	handNo: number,
	userId: string,
	amount: number
): { ok: true; value: S; events: MoneyEvent[] } | { ok: false; code: string } {
	const p = state.players.find((q) => q.userId === userId);
	if (!p || p.seat === null) return { ok: false, code: 'NOT_SEATED' };
	if (!pendingOffer(state, handNo).includes(userId)) return { ok: false, code: 'LOAN_NOT_ALLOWED' };
	if (!isValidAmount(amount) || amount <= 0) return { ok: false, code: 'BAD_AMOUNT' };
	if (amount > loanLimit(state.settings)) return { ok: false, code: 'LOAN_OVER_CAP' };
	const s = clone(state);
	const q = s.players.find((x) => x.userId === userId)!;
	const chips = fromAmount(amount);
	q.stack = add(q.stack, chips);
	q.debt += amount;
	q.borrowed += amount;
	q.status = 'active';
	s.dealer.lent += amount;
	return {
		ok: true,
		value: s,
		events: [
			{ t: 'chips', from: 'dealer', to: userId, chips, reason: 'loan' },
			{ t: 'loan', userId, amount }
		]
	};
}

/**
 * The next hand is due. Broke players who could still borrow first get an offer
 * and LOAN_OFFER_MS to answer (`wait`); once everyone has answered or the time is
 * up, whoever never answered sits out and the hand can be dealt.
 */
export function offerLoans<S extends Banked>(
	state: S,
	handNo: number,
	now: number,
	canBeDealt: (p: Account) => boolean,
	minPlayers: number
): {
	value: S;
	events: { t: 'seat'; userId: string; status: SeatStatus; seat: number | null }[];
	wait: number | null;
} {
	const none = { value: state, events: [], wait: null };
	if (state.phase !== 'between') return none;
	if (!state.offer || state.offer.handNo !== handNo) {
		const broke = state.players.filter(tempted);
		const funded = state.players.filter(canBeDealt);
		if (!broke.length || funded.length + broke.length < minPlayers) return none;
		const s = clone(state);
		s.offer = { handNo, userIds: broke.map((p) => p.userId), until: now + LOAN_OFFER_MS };
		return { value: s, events: [], wait: LOAN_OFFER_MS };
	}
	const pending = pendingOffer(state, handNo);
	if (pending.length && now < state.offer.until)
		return { value: state, events: [], wait: state.offer.until - now };
	const s = clone(state);
	s.offer = null;
	const events: { t: 'seat'; userId: string; status: SeatStatus; seat: number | null }[] = [];
	for (const id of pending) {
		const p = s.players.find((q) => q.userId === id)!;
		p.status = 'sitting_out';
		events.push({ t: 'seat', userId: id, status: 'sitting_out', seat: p.seat });
	}
	return { value: s, events, wait: null };
}

export interface PlayerResult {
	userId: string;
	name: string;
	finalStack: number;
	debt: number;
	borrowed: number;
	interestCharged: number;
	net: number;
	netStacks: number;
}

export interface GameResults {
	players: PlayerResult[];
	dealer: { lent: number; repaid: number; pocketed: number; outstanding: number; net: number };
}

export function results(s: Banked): GameResults {
	const S = startingValue(s.settings);
	const players = s.players.map((p) => {
		const finalStack = valueOf(p.stack);
		const net = finalStack - S - p.debt;
		return {
			userId: p.userId,
			name: p.name,
			finalStack,
			debt: p.debt,
			borrowed: p.borrowed,
			interestCharged: p.interestCharged,
			net,
			netStacks: Math.round((net / S) * 1000) / 1000
		};
	});
	const outstanding = s.players.reduce((a, p) => a + p.debt, 0);
	const net = -players.reduce((a, p) => a + p.net, 0);
	return {
		players,
		dealer: {
			lent: s.dealer.lent,
			repaid: s.dealer.repaid,
			pocketed: s.dealer.pocketed,
			outstanding,
			net
		}
	};
}

/** Chips on the table minus what Telly put out: always 0. */
export function conservationGap(s: Banked): number {
	const onTable = s.players.reduce((a, p) => a + valueOf(p.stack), 0) + valueOf(s.pot);
	return onTable - (s.dealer.issued + s.dealer.lent - s.dealer.repaid - s.dealer.pocketed);
}
