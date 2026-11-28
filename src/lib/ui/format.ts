import { DEAL_CLOCK_MS } from '#lib/rules/client.ts';

/** A chip count with its sign: +1,250, -40, 0. `group` adds thousands separators. */
export const signed = (n: number, group = true) =>
	(n > 0 ? '+' : '') + (group ? n.toLocaleString('en-IN') : String(n));

const ORDINAL = ['1st', '2nd', '3rd'];
/** 1st, 2nd, 3rd, 4th... (the table holds at most eight) */
export const ordinal = (n: number) => ORDINAL[n - 1] ?? `${n}th`;

/**
 * Between hands or rounds, in every game: how many are ready and when the deal
 * comes ("2 of 4 ready · dealing in 41", or how many more start the clock).
 * `dealAt`: when the deal clock runs out, once half are ready (ms).
 */
export function readyLine(ready: number, of: number, dealAt: number | null, now: number): string {
	const soon = dealAt ? Math.ceil((dealAt - now) / 1000) : 0;
	const toClock = Math.ceil(of / 2) - ready;
	return (
		`${ready} of ${of} ready` +
		(soon > 0
			? ` · dealing in ${soon}`
			: !dealAt && toClock > 0
				? ` · ${toClock} more start${toClock === 1 ? 's' : ''} a ${DEAL_CLOCK_MS / 1000} s clock`
				: '')
	);
}
