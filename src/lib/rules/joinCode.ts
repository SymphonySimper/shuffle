export const CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTVWXYZ';
export const CODE_LENGTH = 5;

export const normalizeCode = (input: string): string => input.toUpperCase().replace(/[\s-]/g, '');

export const isValidCode = (code: string): boolean =>
	code.length === CODE_LENGTH && [...code].every((ch) => CODE_ALPHABET.includes(ch));

export function randomCode(randomInt: (n: number) => number): string {
	let out = '';
	for (let i = 0; i < CODE_LENGTH; i++) out += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
	return out;
}
