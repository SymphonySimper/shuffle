// Pile-Up's faces painted once per face and size. A face built from elements
// (gradients, shadows, filters, text) is rasterized again whenever a card
// appears or anything under it changes. A card shows its face as an <img>,
// which draws with the page: a canvas per card is a layer of its own, and a
// hand of them took the compositor seven times as long each frame. Encoding
// an image takes a phone longer than a frame, so it happens in the background:
// the first time a face shows it is copied into a canvas, then it swaps to the
// image once that has decoded.
import { getContext, setContext } from 'svelte';
import { SvelteMap } from 'svelte/reactivity';
import { COLORS, type CardKind, type Color } from '#lib/rules/client.ts';
import { ICON_PATHS, type IconName } from '../kit/Icon.svelte';
import { SHAPE_PATHS } from './Shape.svelte';

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
type Surface = HTMLCanvasElement | OffscreenCanvas;
const FONT = '"Lilita One"';

/** A CPU canvas: copying from one never reads back from the GPU. */
function surface(w: number, h: number): [Surface, Ctx] {
	const c =
		typeof OffscreenCanvas === 'function'
			? new OffscreenCanvas(w, h)
			: Object.assign(document.createElement('canvas'), { width: w, height: h });
	return [c, c.getContext('2d', { willReadFrequently: true }) as Ctx];
}

/** A CSS `linear-gradient(deg, ...)` across a `w` x `h` box. */
function linear(g: Ctx, deg: number, w: number, h: number, stops: [number, string][]) {
	const [sin, cos] = [Math.sin((deg * Math.PI) / 180), Math.cos((deg * Math.PI) / 180)];
	const half = (Math.abs(w * sin) + Math.abs(h * cos)) / 2;
	const l = g.createLinearGradient(
		w / 2 - sin * half,
		h / 2 + cos * half,
		w / 2 + sin * half,
		h / 2 - cos * half
	);
	for (const [at, c] of stops) l.addColorStop(at, c);
	return l;
}

function rrect(g: Ctx, x: number, y: number, w: number, h: number, r: number) {
	g.beginPath();
	g.roundRect(x, y, w, h, r);
}

/** A shadow under the shape `outline` draws, without the shape: CSS `box-shadow`. */
function shadow(
	g: Ctx,
	k: number,
	outline: (dx: number) => void,
	css: { y: number; blur: number; color: string }
) {
	const far = 10000;
	g.save();
	g.shadowColor = css.color;
	g.shadowBlur = css.blur * k;
	g.shadowOffsetX = far * k;
	g.shadowOffsetY = css.y * k;
	g.fillStyle = '#000';
	outline(-far);
	g.fill();
	g.restore();
}

/** Where text's baseline sits in a line box `fs` high (`line-height: 1`), as Chrome lays it out. */
function baseline(g: Ctx, top: number, fs: number) {
	const m = g.measureText('0');
	const a = m.fontBoundingBoxAscent;
	return top + Math.floor((fs - a - m.fontBoundingBoxDescent) / 2) + a;
}

/** Whether Lilita One has loaded: until it has, cards are painted in the fallback, as CSS does. */
const font = $state({ ready: false });
if (typeof document !== 'undefined') {
	const check = () => {
		for (const f of document.fonts)
			if (f.family.replace(/"/g, '') === 'Lilita One' && f.status === 'loaded') font.ready = true;
	};
	check();
	document.fonts.addEventListener('loadingdone', check);
	void document.fonts.load(`10px ${FONT}`).then(check);
}

const ZOOM = Symbol('card zoom');
/** How much a table scales the cards on it, so they are painted sharp. */
export const zoomCards = (zoom: () => number) => setContext(ZOOM, zoom);
/** Device pixels to a px for faces here. */
export function cardScale(): () => number {
	const zoom = getContext<(() => number) | undefined>(ZOOM) ?? (() => 1);
	return () => devicePixelRatio * Math.max(1, zoom());
}

export interface Look {
	kind: CardKind;
	color: Color | null;
	n: number;
}

const CARD_H = 1.42;
const ICONS: Partial<Record<CardKind, IconName>> = {
	skip: 'skipCard',
	reverse: 'reverse',
	skipAll: 'skipAll',
	dump: 'dump'
};
/** The panel's gradient, its text, and the darker edge under its big sign. */
const PANEL: Record<Color, { from: string; to: string; lip: string; ink: string }> = {
	red: { from: '#ff6b78', to: '#d0213a', lip: '#7d1020', ink: '#fff' },
	gold: { from: '#ffe066', to: '#ffb21e', lip: '#a8650a', ink: '#3a1d00' },
	green: { from: '#43dc90', to: '#129252', lip: '#0c5a33', ink: '#fff' },
	blue: { from: '#62b0ff', to: '#2a62d8', lip: '#163a8a', ink: '#fff' }
};
const WILD = { from: '', to: '', lip: '#000', ink: '#fff' };
const CREAM = '#fffdf6';

const fontOf = (fs: number) => `${fs}px ${font.ready ? FONT : 'system-ui, sans-serif'}`;

/** Paints `paint` on a layer of its own, then puts it down on `g` with `place`, `times` over. */
function layer(g: Ctx, paint: (l: Ctx) => void, place: (g: Ctx) => void, times = 1) {
	const { width, height } = g.canvas;
	let [src, l] = surface(width, height);
	l.setTransform(g.getTransform());
	paint(l);
	for (let i = 1; i < times; i++) {
		const [next, n] = surface(width, height);
		place(n);
		n.drawImage(src, 0, 0);
		[src, l] = [next, n];
	}
	g.save();
	g.setTransform(1, 0, 0, 1, 0, 0);
	place(g);
	g.drawImage(src, 0, 0);
	g.restore();
}

function shape(g: Ctx, color: Color, fill: string, x: number, y: number, size: number) {
	g.save();
	g.translate(x, y);
	g.scale(size / 24, size / 24);
	const p = new Path2D(SHAPE_PATHS[color]);
	g.fillStyle = g.strokeStyle = fill;
	g.lineJoin = 'round';
	g.lineWidth = 1;
	g.fill(p);
	g.stroke(p);
	g.restore();
}

function icon(
	g: Ctx,
	name: IconName,
	ink: string,
	x: number,
	y: number,
	size: number,
	stroke: number
) {
	g.save();
	g.translate(x, y);
	g.scale(size / 24, size / 24);
	g.strokeStyle = ink;
	g.lineWidth = stroke;
	g.lineCap = g.lineJoin = 'round';
	for (const d of ICON_PATHS[name]) g.stroke(new Path2D(d));
	g.restore();
}

/** Text centred on `cx`, its line box `fs` high from `top`, with copies in `lip` dropped by each of `drops`. */
function sign(
	g: Ctx,
	s: string,
	cx: number,
	top: number,
	fs: number,
	ink: string,
	lip: string,
	drops: number[]
) {
	g.font = fontOf(fs);
	g.textAlign = 'center';
	const y = baseline(g, top, fs);
	g.fillStyle = lip;
	for (const d of drops) g.fillText(s, cx, y + d * fs);
	g.fillStyle = ink;
	g.fillText(s, cx, y);
}

/** The four colours' shapes in a square, each edged in cream by two soft drop shadows. */
function pinwheel(g: Ctx, cx: number, cy: number, size: number, w: number, k: number) {
	const gap = 0.04 * w;
	const cell = (size - gap) / 2;
	layer(
		g,
		(l) =>
			COLORS.forEach((c, i) =>
				shape(
					l,
					c,
					PANEL[c].to,
					cx - size / 2 + (i % 2) * (cell + gap),
					cy - size / 2 + Math.floor(i / 2) * (cell + gap),
					cell
				)
			),
		(p) => {
			p.shadowColor = CREAM;
			p.shadowBlur = 0.012 * w * k;
		},
		2
	);
}

function wheel(g: Ctx, cx: number, cy: number, w: number) {
	const r = 0.31 * w;
	const disc = (y: number, rad: number, fill: string | CanvasGradient) => {
		g.beginPath();
		g.arc(cx, y, rad, 0, Math.PI * 2);
		g.fillStyle = fill;
		g.fill();
	};
	disc(cy + 0.04 * w, r + 0.03 * w, '#000');
	disc(cy, r + 0.03 * w, CREAM);
	const conic = g.createConicGradient(-Math.PI / 2, cx, cy);
	COLORS.forEach((c, i) => {
		conic.addColorStop(i / 4, PANEL[c].to);
		conic.addColorStop((i + 1) / 4, PANEL[c].to);
	});
	disc(cy, r, conic);
	disc(cy, 0.07 * w, CREAM);
	const top = cy - r - 0.11 * w;
	g.beginPath();
	g.moveTo(cx - 0.07 * w, top);
	g.lineTo(cx + 0.07 * w, top);
	g.lineTo(cx, top + 0.12 * w);
	g.closePath();
	g.fillStyle = CREAM;
	g.fill();
}

/** A corner: the number or sign, then the colour's shape (a 7's or a 0's mark instead). */
function corner(g: Ctx, c: Look, w: number, ink: string) {
	const fs = 0.2 * w;
	const plus = c.kind === 'draw' || c.kind === 'wildDraw' ? `+${c.n}` : null;
	const text = plus ?? (c.kind === 'number' ? String(c.n) : c.kind === 'wild' ? 'W' : null);
	const extra: IconName | null =
		c.kind === 'number' && c.n === 7 ? 'swap' : c.kind === 'number' && c.n === 0 ? 'pass' : null;
	const items: { w: number; h: number; draw: (x: number, top: number) => void }[] = [];
	if (text) {
		g.font = fontOf(fs);
		items.push({
			w: g.measureText(text).width,
			h: fs,
			draw: (x, top) => {
				g.font = fontOf(fs);
				g.textAlign = 'left';
				g.fillStyle = ink;
				g.fillText(text, x, baseline(g, top, fs));
			}
		});
	} else {
		const s = 0.16 * w;
		items.push({
			w: s,
			h: s,
			draw: (x, top) => icon(g, ICONS[c.kind] ?? 'pass', ink, x, top, s, 3)
		});
	}
	if (extra) {
		const s = 0.16 * w;
		items.push({ w: s, h: s, draw: (x, top) => icon(g, extra, ink, x, top, s, 3) });
	} else if (c.color) {
		const s = 0.124 * w;
		const color = c.color;
		items.push({ w: s, h: s, draw: (x, top) => shape(g, color, ink, x, top, s) });
	}
	const H = Math.max(...items.map((i) => i.h));
	let x = 0.1 * w;
	for (const i of items) {
		i.draw(x, 0.09 * w + (H - i.h) / 2);
		x += i.w + 0.004 * w;
	}
}

/** Paints a face `w` wide with its top left at (0, 0); `k` device pixels to a px. */
function paint(g: Ctx, c: Look, w: number, k: number) {
	const h = CARD_H * w;
	const outline = (dx: number) => rrect(g, dx, 0, w, h, 0.15 * w);
	shadow(g, k, outline, { y: 0.08 * w, blur: 0.14 * w, color: 'rgba(0, 0, 0, 0.45)' });
	rrect(g, 0, 1, w, h, 0.15 * w);
	g.fillStyle = '#b8a580';
	g.fill();
	outline(0);
	g.fillStyle = linear(g, 170, w, h, [
		[0, CREAM],
		[1, '#efe2c8']
	]);
	g.fill();

	const pad = 0.055 * w;
	const pw = w - 2 * pad;
	const ph = h - 2 * pad;
	const r = 0.11 * w;
	const panel = c.color ? PANEL[c.color] : WILD;
	g.save();
	g.translate(pad, pad);
	rrect(g, 0, 0, pw, ph, r);
	g.clip();
	if (c.color) {
		g.fillStyle = linear(g, 165, pw, ph, [
			[0, panel.from],
			[1, panel.to]
		]);
		g.fillRect(0, 0, pw, ph);
		const color = c.color;
		const s = 0.95 * w;
		layer(
			g,
			(l) => shape(l, color, panel.ink, (pw - s) / 2, (ph - s) / 2, s),
			(p) => (p.globalAlpha = 0.2)
		);
	} else {
		const glow = g.createRadialGradient(
			pw / 2,
			0.45 * ph,
			0,
			pw / 2,
			0.45 * ph,
			Math.hypot(pw / 2, 0.55 * ph)
		);
		glow.addColorStop(0, '#4a1a5e');
		glow.addColorStop(0.75, '#1c0828');
		g.fillStyle = glow;
		g.fillRect(0, 0, pw, ph);
		const t = 0.025 * w;
		g.beginPath();
		g.roundRect(0, 0, pw, ph, r);
		g.roundRect(t, t, pw - 2 * t, ph - 2 * t, r - t);
		g.fillStyle = 'rgba(255, 207, 74, 0.55)';
		g.fill('evenodd');
	}

	const sym = ICONS[c.kind];
	if (c.kind === 'wild') pinwheel(g, pw / 2, ph / 2, 0.72 * w, w, k);
	else if (c.kind === 'spin') wheel(g, pw / 2, ph / 2, w);
	else if (c.kind === 'wildDraw') {
		pinwheel(g, pw / 2, 0.5 * w, 0.36 * w, w, k);
		const fs = 0.42 * w;
		sign(g, `+${c.n}`, pw / 2, 0.66 * ph - 0.52 * fs, fs, '#ffcf4a', '#a8650a', [0.05]);
	} else if (c.kind === 'draw') {
		const fs = 0.5 * w;
		sign(g, `+${c.n}`, pw / 2, ph / 2 - 0.52 * fs, fs, panel.ink, panel.lip, [0.05]);
	} else if (sym) {
		const s = 0.42 * w;
		const top = ph / 2 - 0.52 * s;
		icon(g, sym, panel.lip, (pw - s) / 2, top + 0.03 * 0.62 * w, s, 2.6);
		icon(g, sym, panel.ink, (pw - s) / 2, top, s, 2.6);
	} else {
		const fs = 0.62 * w;
		sign(g, String(c.n), pw / 2, ph / 2 - 0.52 * fs, fs, panel.ink, panel.lip, [0.03, 0.05, 0.08]);
	}

	corner(g, c, w, panel.ink);
	g.save();
	g.translate(pw, ph);
	g.rotate(Math.PI);
	corner(g, c, w, panel.ink);
	g.restore();

	g.fillStyle = linear(g, 125, pw, ph, [
		[0, 'rgba(255, 255, 255, 0.28)'],
		[0.38, 'rgba(255, 255, 255, 0)']
	]);
	g.fillRect(0, 0, pw, ph);
	g.restore();
}

interface Art {
	img: Surface;
	/** where the card's top left sits in it, and its size, in px */
	x: number;
	y: number;
	w: number;
	h: number;
}
/** Faces already painted, by face and size; the oldest go first. */
const painted = new Map<string, Art>();
const KEEP = 48;
const KEEP_IMAGES = 240;
/** Each painted face as a decoded image, ready for an <img>. */
const images = new SvelteMap<string, string>();
const encoding = new Set<string>();

const keyOf = (c: Look, w: number, k: number) =>
	`${c.kind}:${c.color}:${c.n}:${w.toFixed(2)}:${k.toFixed(2)}:${font.ready}`;

async function encode(key: string, img: Surface) {
	if (encoding.has(key)) return;
	encoding.add(key);
	// when the page has nothing else to do: never in the frame a move lands
	await new Promise((idle) =>
		typeof requestIdleCallback === 'function'
			? requestIdleCallback(idle, { timeout: 2000 })
			: setTimeout(idle, 200)
	);
	try {
		const blob =
			img instanceof OffscreenCanvas
				? await img.convertToBlob()
				: await new Promise<Blob | null>((done) => img.toBlob(done));
		if (!blob) return;
		const url = URL.createObjectURL(blob);
		const probe = new Image();
		probe.src = url;
		await probe.decode();
		images.set(key, url);
		painted.delete(key);
		if (images.size > KEEP_IMAGES) {
			const old = images.keys().next().value!;
			URL.revokeObjectURL(images.get(old)!);
			images.delete(old);
		}
	} catch {
		// it stays on its canvas
	} finally {
		encoding.delete(key);
	}
}

/** Where a face sits round a card `w` px wide at `k` device pixels to a px: its shadow round it, the card on whole pixels. */
function placement(w: number, k: number) {
	const x = Math.round(0.21 * w * k) / k;
	const y = Math.round(0.13 * w * k) / k;
	const pw = Math.ceil((2 * x + w) * k);
	const ph = Math.ceil((y + CARD_H * w + 0.29 * w) * k);
	return { x, y, pw, ph, w: pw / k, h: ph / k };
}

/** A face painted on a canvas of its own, till its image is ready. */
function art(c: Look, w: number, k: number): Art {
	const key = keyOf(c, w, k);
	const hit = painted.get(key);
	if (hit) {
		painted.delete(key);
		painted.set(key, hit);
		return hit;
	}
	const at = placement(w, k);
	const [img, g] = surface(at.pw, at.ph);
	g.scale(k, k);
	g.translate(at.x, at.y);
	paint(g, c, w, k);
	const a = { img, x: at.x, y: at.y, w: at.w, h: at.h };
	painted.set(key, a);
	if (painted.size > KEEP) painted.delete(painted.keys().next().value!);
	void encode(key, img);
	return a;
}

/**
 * Where a face sits round its card's box, and its image once one is ready
 * (till then, draw it with `drawFace`). Images are small, so many more are
 * kept than canvases: a game paints each face once.
 */
export function faceOf(c: Look, w: number, k: number) {
	const key = keyOf(c, w, k);
	const src = images.get(key);
	if (src) {
		const at = placement(w, k);
		return { x: at.x, y: at.y, w: at.w, h: at.h, src };
	}
	const a = art(c, w, k);
	return { x: a.x, y: a.y, w: a.w, h: a.h, src: null };
}

/** Copies the face, `w` px wide at `k` device pixels to a px, into `canvas`, placed round the card's box. */
export function drawFace(canvas: HTMLCanvasElement, c: Look, w: number, k: number) {
	const a = art(c, w, k);
	canvas.width = a.img.width;
	canvas.height = a.img.height;
	Object.assign(canvas.style, {
		left: `${-a.x}px`,
		top: `${-a.y}px`,
		width: `${a.w}px`,
		height: `${a.h}px`
	});
	canvas.getContext('2d', { willReadFrequently: true })!.drawImage(a.img, 0, 0);
}

/**
 * Paints and encodes every face a table will show, `widths` px wide at `k`
 * device pixels to a px, while the page has nothing else to do: a face painted
 * mid-move costs a phone a few frames, and a deal shows dozens at once.
 */
export function warmFaces(looks: Look[], widths: number[], k: number): () => void {
	let stopped = false;
	const todo = widths.flatMap((w) => looks.map((c) => [c, w] as const));
	const next = (idle: IdleDeadline) => {
		while (!stopped && todo.length && idle.timeRemaining() > 4) {
			const [c, w] = todo.pop()!;
			if (!images.has(keyOf(c, w, k))) art(c, w, k);
		}
		if (!stopped && todo.length) requestIdleCallback(next, { timeout: 1000 });
	};
	if (typeof requestIdleCallback === 'function')
		void document.fonts.ready.then(() => !stopped && requestIdleCallback(next));
	return () => void (stopped = true);
}
