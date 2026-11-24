const KEY = 'shuffle:lowEffects';
const read = () => {
	try {
		return localStorage.getItem(KEY) === '1';
	} catch {
		return false;
	}
};

const SLOW_FRAME_MS = 16.7 * 1.25;

export const quality = $state({
	low: read() || matchMedia('(prefers-reduced-motion: reduce)').matches,
	auto: false
});

export function setLowEffects(on: boolean) {
	quality.low = on;
	try {
		localStorage.setItem(KEY, on ? '1' : '0');
	} catch {}
}

let samples: number[] = [];
let sampling = false;
export function sampleFrames(ms = 1_500) {
	if (sampling || quality.low) return;
	sampling = true;
	let last = performance.now();
	const end = last + ms;
	const tick = (t: number) => {
		samples.push(t - last);
		last = t;
		if (t < end) requestAnimationFrame(tick);
		else {
			sampling = false;
			if (samples.length >= 60) {
				const sorted = [...samples].sort((a, b) => a - b);
				const p95 = sorted[Math.floor(sorted.length * 0.95)]!;
				if (p95 > SLOW_FRAME_MS) {
					quality.low = true;
					quality.auto = true;
				}
				samples = samples.slice(-120);
			}
		}
	};
	requestAnimationFrame(tick);
}
