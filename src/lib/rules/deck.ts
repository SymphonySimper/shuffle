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

/**
 * The deck for one hand, derived from the room's secret seed. HMAC-SHA-256
 * keyed by the seed produces a stream of 32-bit numbers; Fisher-Yates uses them
 * with rejection sampling so every order is equally likely. The same inputs
 * always give the same deck, which keeps Convex's retry-by-replay safe.
 */
export function deriveDeck(seedHex: string, gameNo: number, handNo: number): Card[] {
	const key = hexToBytes(seedHex);
	let block = 0;
	let words: number[] = [];
	const nextU32 = (): number => {
		if (words.length === 0) {
			const mac = hmac(sha256, key, encoder.encode(`deck:${gameNo}:${handNo}:${block++}`));
			const view = new DataView(mac.buffer, mac.byteOffset, mac.byteLength);
			for (let i = 0; i < 8; i++) words.push(view.getUint32(i * 4));
		}
		return words.shift()!;
	};
	const deck = fullDeck();
	for (let i = deck.length - 1; i > 0; i--) {
		const range = i + 1;
		const limit = Math.floor(0x1_0000_0000 / range) * range;
		let u = nextU32();
		while (u >= limit) u = nextU32();
		const j = u % range;
		[deck[i], deck[j]] = [deck[j]!, deck[i]!];
	}
	return deck;
}
