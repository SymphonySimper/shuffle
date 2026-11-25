const KEY = 'shuffle:sound';

const BANK = {
	shuffle: ['card-shuffle'],
	deal: ['card-slide-1', 'card-slide-2', 'card-slide-3'],
	flip: ['card-place-1', 'card-place-2'],
	peek: ['card-slide-1'],
	fold: ['card-shove-1', 'card-shove-2'],
	throw: ['chip-lay-1', 'chip-lay-2', 'chip-lay-3'],
	bet: ['chips-collide-1', 'chips-collide-2', 'chips-stack-1', 'chips-stack-2'],
	pot: ['chips-handle-1', 'chips-handle-4'],
	check: ['drop_002'],
	turn: ['glass_002'],
	win: ['confirmation_002'],
	allIn: ['bong_001'],
	vote: ['question_001'],
	emote: ['pluck_001'],
	error: ['error_004'],
	tap: ['select_002']
} as const;
export type Sound = keyof typeof BANK;

function readMuted(): boolean {
	try {
		return localStorage.getItem(KEY) === 'off';
	} catch {
		return false;
	}
}

export const sound = $state({ muted: readMuted() });

export function setMuted(muted: boolean) {
	sound.muted = muted;
	try {
		localStorage.setItem(KEY, muted ? 'off' : 'on');
	} catch {}
}

let ctx: AudioContext | null = null;
const buffers = new Map<string, Promise<AudioBuffer | null>>();

function unlock() {
	if (ctx || typeof AudioContext === 'undefined') return;
	ctx = new AudioContext();
	for (const f of [...BANK.shuffle, ...BANK.deal, ...BANK.throw, ...BANK.turn]) load(f);
}
if (typeof window !== 'undefined') {
	for (const ev of ['pointerdown', 'keydown'] as const)
		window.addEventListener(ev, unlock, { once: true, capture: true });
}

function load(file: string): Promise<AudioBuffer | null> {
	let p = buffers.get(file);
	if (!p) {
		p = fetch(`/sfx/${file}.mp3`)
			.then((r) => r.arrayBuffer())
			.then((b) => ctx!.decodeAudioData(b))
			.catch(() => null);
		buffers.set(file, p);
	}
	return p;
}

export function play(
	name: Sound,
	{ volume = 0.6, delayMs = 0 }: { volume?: number; delayMs?: number } = {}
) {
	if (sound.muted || !ctx) return;
	if (ctx.state === 'suspended') ctx.resume();
	const files = BANK[name];
	const file = files[Math.floor(Math.random() * files.length)]!;
	load(file).then((buf) => {
		if (!buf || !ctx || sound.muted) return;
		const src = ctx.createBufferSource();
		src.buffer = buf;
		src.playbackRate.value = 0.94 + Math.random() * 0.12;
		const gain = ctx.createGain();
		gain.gain.value = volume;
		src.connect(gain).connect(ctx.destination);
		src.start(ctx.currentTime + delayMs / 1000);
	});
}

export function beam(kind: 'reach' | 'absorb', { volume = 0.5, delayMs = 0 } = {}) {
	if (sound.muted || !ctx) return;
	if (ctx.state === 'suspended') ctx.resume();
	const t0 = ctx.currentTime + delayMs / 1000;
	const reach = kind === 'reach';
	const len = reach ? 0.34 : 0.5;
	const out = ctx.createGain();
	out.gain.setValueAtTime(0.0001, t0);
	out.gain.exponentialRampToValueAtTime(0.22 * volume, t0 + 0.03);
	out.gain.exponentialRampToValueAtTime(0.0001, t0 + len);
	const tone = ctx.createBiquadFilter();
	tone.type = 'lowpass';
	tone.frequency.setValueAtTime(reach ? 900 : 2600, t0);
	tone.frequency.exponentialRampToValueAtTime(reach ? 3200 : 700, t0 + len);
	tone.connect(out).connect(ctx.destination);
	const jitter = 0.95 + Math.random() * 0.1;
	const body = ctx.createOscillator();
	body.type = 'triangle';
	body.frequency.setValueAtTime((reach ? 240 : 760) * jitter, t0);
	body.frequency.exponentialRampToValueAtTime((reach ? 720 : 230) * jitter, t0 + len);
	const shine = ctx.createOscillator();
	shine.type = 'sine';
	shine.frequency.setValueAtTime((reach ? 1080 : 1900) * jitter, t0);
	shine.frequency.exponentialRampToValueAtTime((reach ? 1620 : 1100) * jitter, t0 + len);
	const wobble = ctx.createOscillator();
	wobble.frequency.value = reach ? 28 : 19;
	const depth = ctx.createGain();
	depth.gain.value = 40;
	wobble.connect(depth).connect(shine.frequency);
	const shineGain = ctx.createGain();
	shineGain.gain.value = 0.35;
	body.connect(tone);
	shine.connect(shineGain).connect(tone);
	for (const o of [body, shine, wobble]) {
		o.start(t0);
		o.stop(t0 + len + 0.05);
	}
}

let hiss: AudioBuffer | null = null;
function noise(c: AudioContext) {
	if (hiss) return hiss;
	hiss = c.createBuffer(1, Math.round(c.sampleRate * 0.6), c.sampleRate);
	const d = hiss.getChannelData(0);
	for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
	return hiss;
}

export type Voice = 'bok' | 'giggle' | 'brrt' | 'chomp' | 'bye';

/** The dealer's voice: a little TV speaker squawking at someone who folded. */
export function voice(kind: Voice, { volume = 0.5, delayMs = 0, pitch = 1, seconds = 1.1 } = {}) {
	if (sound.muted || !ctx) return;
	if (ctx.state === 'suspended') ctx.resume();
	const c = ctx;
	const t0 = c.currentTime + delayMs / 1000;
	// a small speaker: no deep bass, no fizz
	const lo = c.createBiquadFilter();
	lo.type = 'highpass';
	lo.frequency.value = 180;
	const hi = c.createBiquadFilter();
	hi.type = 'lowpass';
	hi.frequency.value = 3600;
	const out = c.createGain();
	out.gain.value = volume;
	lo.connect(hi).connect(out).connect(c.destination);
	const j = (0.96 + Math.random() * 0.08) * pitch;
	const env = (at: number, len: number, peak: number) => {
		const g = c.createGain();
		g.gain.setValueAtTime(0.0001, at);
		g.gain.exponentialRampToValueAtTime(peak, at + 0.012);
		g.gain.setValueAtTime(peak, at + Math.max(0.012, len - 0.06));
		g.gain.exponentialRampToValueAtTime(0.0001, at + len);
		return g;
	};
	const note = (
		type: OscillatorType,
		f0: number,
		f1: number,
		at: number,
		len: number,
		peak: number
	) => {
		const o = c.createOscillator();
		o.type = type;
		o.frequency.setValueAtTime(f0 * j, at);
		o.frequency.exponentialRampToValueAtTime(f1 * j, at + len);
		o.connect(env(at, len, peak)).connect(lo);
		o.start(at);
		o.stop(at + len + 0.02);
	};
	const burst = (at: number, len: number, freq: number, peak: number) => {
		const n = c.createBufferSource();
		n.buffer = noise(c);
		n.loop = true;
		const band = c.createBiquadFilter();
		band.type = 'bandpass';
		band.frequency.value = freq;
		band.Q.value = 1.2;
		n.connect(band)
			.connect(env(at, len, peak))
			.connect(lo);
		n.start(at, Math.random() * 0.3);
		n.stop(at + len + 0.02);
	};
	switch (kind) {
		case 'bok': // a cluck
			note('square', 900, 430, t0, 0.11, 0.14);
			note('triangle', 450, 250, t0, 0.13, 0.26);
			break;
		case 'giggle': // one "ha"
			note('square', 1000, 780, t0, 0.07, 0.1);
			note('triangle', 500, 390, t0, 0.08, 0.22);
			break;
		case 'chomp':
			burst(t0, 0.05, 1700, 0.5);
			note('square', 170, 70, t0, 0.07, 0.18);
			break;
		case 'bye': // "bye-bye", up and cheerful
			note('square', 660, 640, t0, 0.13, 0.1);
			note('triangle', 330, 320, t0, 0.13, 0.2);
			note('square', 880, 860, t0 + 0.17, 0.2, 0.1);
			note('triangle', 440, 430, t0 + 0.17, 0.2, 0.2);
			break;
		case 'brrt': {
			// a raspberry: a buzzing saw, fluttering on and off, with a little spit
			const len = seconds;
			const o = c.createOscillator();
			o.type = 'sawtooth';
			o.frequency.setValueAtTime(125 * j, t0);
			o.frequency.linearRampToValueAtTime(95 * j, t0 + len);
			const wob = c.createOscillator();
			wob.frequency.value = 31;
			const wobDepth = c.createGain();
			wobDepth.gain.value = 40;
			wob.connect(wobDepth).connect(o.frequency);
			const flutter = c.createGain();
			flutter.gain.value = 0.5;
			const flap = c.createOscillator();
			flap.type = 'square';
			flap.frequency.value = 23;
			const flapDepth = c.createGain();
			flapDepth.gain.value = 0.5;
			flap.connect(flapDepth).connect(flutter.gain);
			const lip = c.createBiquadFilter();
			lip.type = 'lowpass';
			lip.frequency.value = 1100;
			o.connect(lip)
				.connect(flutter)
				.connect(env(t0, len, 0.32))
				.connect(lo);
			for (const x of [o, wob, flap]) {
				x.start(t0);
				x.stop(t0 + len + 0.02);
			}
			burst(t0, len, 2400, 0.05);
			break;
		}
	}
}
