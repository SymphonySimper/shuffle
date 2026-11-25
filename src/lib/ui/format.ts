/** A chip count with its sign: +1,250, -40, 0. `group` adds thousands separators. */
export const signed = (n: number, group = true) =>
	(n > 0 ? '+' : '') + (group ? n.toLocaleString('en-IN') : String(n));

const ORDINAL = ['1st', '2nd', '3rd'];
/** 1st, 2nd, 3rd, 4th... (the table holds at most eight) */
export const ordinal = (n: number) => ORDINAL[n - 1] ?? `${n}th`;
