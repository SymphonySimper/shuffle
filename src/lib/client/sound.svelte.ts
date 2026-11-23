/**
 * Table sounds (Kenney Casino Audio and Interface Sounds, CC0; files in
 * static/sfx). Web Audio, so many short sounds can overlap cheaply. Nothing
 * loads until the first tap (browsers block audio before that), and each file
 * loads the first time it is needed. Muting is remembered on this device.
 */
const KEY = 'shuffle:sound';

/** Sound name -> files; one is picked at random each time so repeats don't sound robotic. */
const BANK = {
	shuffle: ['card-shuffle'],
	deal: ['card-slide-1', 'card-slide-2', 'card-slide-3'],
	flip: ['card-place-1', 'card-place-2'],
	peek: ['card-fan-1'],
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
	} catch {
		/* private mode: just not remembered */
	}
}

let ctx: AudioContext | null = null;
const buffers = new Map<string, Promise<AudioBuffer | null>>();

function unlock() {
	if (ctx || typeof AudioContext === 'undefined') return;
	ctx = new AudioContext();
	// Warm the sounds that play first, so the first deal isn't silent.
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

/** Play a sound. `delay` is in ms; `volume` 0..1. Silent before the first tap or when muted. */
export function play(
	name: Sound,
	{ volume = 0.6, delay = 0 }: { volume?: number; delay?: number } = {}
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
		src.start(ctx.currentTime + delay / 1000);
	});
}
