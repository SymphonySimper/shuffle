import { hmac } from '@noble/hashes/hmac.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { fullDeck, type Card } from './cards';

const encoder = new TextEncoder();

function hexToBytes(hex: string): Uint8Array {
	if (!/^[0-9a-f]{64}$/i.test(hex)) throw new Error('seed must be 32 bytes as hex');
	const out = new Uint8Array(32);
	for (let i = 0; i < 32; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
	return out;
}
const toHex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');

/**
 * Fisher-Yates where each index comes from HMAC-SHA-256(seed, `label:block`) with
 * rejection sampling: the same seed and label always give the same order.
 */
export function shuffleWith<T>(seedHex: string, label: string, items: readonly T[]): T[] {
	const key = hexToBytes(seedHex);
	let block = 0;
	const words: number[] = [];
	const nextU32 = (): number => {
		if (words.length === 0) {
			const mac = hmac(sha256, key, encoder.encode(`${label}:${block++}`));
			const view = new DataView(mac.buffer, mac.byteOffset, mac.byteLength);
			for (let i = 0; i < 8; i++) words.push(view.getUint32(i * 4));
		}
		return words.shift()!;
	};
	const out = [...items];
	for (let i = out.length - 1; i > 0; i--) {
		const range = i + 1;
		const limit = Math.floor(0x1_0000_0000 / range) * range;
		let u = nextU32();
		while (u >= limit) u = nextU32();
		const j = u % range;
		[out[i], out[j]] = [out[j]!, out[i]!];
	}
	return out;
}

export function deriveDeck(seedHex: string, gameNo: number, handNo: number): Card[] {
	return shuffleWith(seedHex, `deck:${gameNo}:${handNo}`, fullDeck());
}

/** A key for one game, derived from the room's seed, that its rules can shuffle with. */
export function gameKey(seedHex: string, gameNo: number): string {
	return toHex(hmac(sha256, hexToBytes(seedHex), encoder.encode(`game-key:${gameNo}`)));
}
