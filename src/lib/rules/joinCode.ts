/** Crockford base32 without 0 and 1: no 0, O, 1, I, L or U. */
export const CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTVWXYZ';
export const CODE_LENGTH = 5;

/** Upper-case and drop spaces and dashes. */
export const normalizeCode = (input: string): string => input.toUpperCase().replace(/[\s-]/g, '');

export const isValidCode = (code: string): boolean =>
	code.length === CODE_LENGTH && [...code].every((ch) => CODE_ALPHABET.includes(ch));

/** `randomInt(n)` returns an integer in [0, n). The caller supplies randomness. */
export function randomCode(randomInt: (n: number) => number): string {
	let out = '';
	for (let i = 0; i < CODE_LENGTH; i++) out += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
	return out;
}
