/**
 * How hard each screen is on a phone's GPU.
 *
 * Headless (default): counts the composited layers on each page and fails
 * when one has more than LAYERS (default 120). Every layer is a texture the
 * compositor sorts and draws again on every frame anything moves; a pile of
 * chips built from 3D slices once made 815 of them, which held a 2022 phone
 * (Moto G52, Adreno 610) to 10 fps. Prints what makes the layers, by class.
 *
 * CPU=4 (or 6, DevTools' mid and low-tier phones): also slows the page's
 * CPU that many times, lifts the frame rate cap and times every frame while
 * each page plays for SECONDS, failing a page whose 99th percentile frame
 * misses the 90 Hz budget (11.1 ms). A desktop can't slow its GPU: layer
 * counts stand for that, and PHONE=1 for the real thing.
 *
 * PHONE=1: the same pages on an Android phone attached over adb (`adb
 * devices`; Chrome, or PHONE_BROWSER=com.brave.browser), measuring real frame
 * rates while each page plays for SECONDS (default 5). Fails when a page's
 * median frame is slower than 20 ms, or a page shows nothing. Measure the
 * production build with the dev pages in it (`just gpu-phone`): the dev
 * build drops frames of its own, and a plain build leaves the dev pages
 * blank. Keep the phone unlocked; its screen timeout is raised for the run
 * and put back.
 */
import { execFileSync } from 'node:child_process';
import { chromium, type CDPSession, type Page } from 'playwright-core';
import { open, track } from './settle.ts';

const BASE = process.env.BASE_URL ?? 'http://localhost:5173';
const PAGES = (
	process.env.PAGES ??
	[
		'/',
		'/dev/loading',
		'/dev/results',
		'/dev/table?n=2&at=preflop',
		'/dev/table?n=6&at=flop&bets',
		'/dev/table?n=6&live&pace=900',
		'/dev/table?n=6&allin=2',
		'/dev/table?n=8&at=river&spec',
		'/dev/table?n=8&at=show',
		'/dev/table?n=4&at=show&spec&ready=2',
		'/dev/table?n=6&at=fold',
		'/dev/table?n=4&offer=you',
		'/dev/pile?n=6&at=turn',
		'/dev/pile?n=8&at=pileup',
		'/dev/pile?n=6&live&auto&pace=600',
		'/dev/peek?n=6&at=turn',
		'/dev/peek?n=8&at=swap',
		'/dev/peek?n=6&live&auto&pace=600'
	].join(',')
).split(',');
const LAYERS = Number(process.env.LAYERS ?? 120);
const SECONDS = Number(process.env.SECONDS ?? 5);
const SLOW_MS = 20;
const CPU = Number(process.env.CPU ?? 0);
const BUDGET_MS = 1000 / 90;
const problems: string[] = [];

/** Composited layers on the page now, grouped by the element that makes them. */
async function layers(page: Page, cdp: CDPSession) {
	let list: { backendNodeId?: number }[] = [];
	cdp.on('LayerTree.layerTreeDidChange', (e) => (list = e.layers ?? list));
	// The tree is only sent when it changes: nudge it, then listen.
	await page.evaluate(() => {
		const d = document.createElement('div');
		d.style.cssText = 'position:fixed;width:1px;height:1px;will-change:transform';
		document.body.append(d);
		requestAnimationFrame(() => requestAnimationFrame(() => d.remove()));
	});
	await cdp.send('LayerTree.enable');
	for (let i = 0; i < 60 && !list.length; i++) await page.waitForTimeout(50);
	await page.waitForTimeout(300);
	await cdp.send('LayerTree.disable');
	await cdp.send('DOM.getDocument', { depth: -1 });
	const by = new Map<string, number>();
	for (const l of list) {
		let name = '(page)';
		if (l.backendNodeId)
			try {
				const { node } = await cdp.send('DOM.describeNode', { backendNodeId: l.backendNodeId });
				const a = node.attributes ?? [];
				const cls = a[a.indexOf('class') + 1] ?? '';
				const own = cls.split(' ').filter((c) => c && !c.startsWith('svelte-'));
				name = node.localName + (a.includes('class') && own.length ? '.' + own.join('.') : '');
			} catch {
				name = '(gone)';
			}
		by.set(name, (by.get(name) ?? 0) + 1);
	}
	const top = [...by].sort((a, b) => b[1] - a[1]).slice(0, 4);
	return { count: list.length, top: top.map(([k, n]) => `${n} ${k}`).join(', ') };
}

/** Frame times while a page runs for `ms`; an expression for the page to evaluate. */
const frames = (ms: number) => `new Promise((done) => {
	const s = [];
	let last = performance.now();
	const end = last + ${ms};
	const tick = (now) => {
		s.push(now - last);
		last = now;
		if (now < end) return requestAnimationFrame(tick);
		const a = s.slice(1).sort((x, y) => x - y);
		const q = (p) => Math.round(a[Math.floor(a.length * p)]);
		const vsync = a[Math.floor(a.length / 2)];
		const dropped = a.reduce((n, t) => n + Math.max(0, Math.round(t / vsync) - 1), 0);
		done({ fps: Math.round(s.length / ${ms / 1000}), p50: q(0.5), p99: q(0.99), max: Math.round(a.at(-1)), dropped });
	};
	requestAnimationFrame(tick);
})`;

/**
 * A bare DevTools connection to a tab. Playwright is not used on the phone:
 * attached, it slows the phone's own drawing (16 fps where the page runs at 60).
 */
async function devtools(ws: string) {
	const socket = new WebSocket(ws);
	await new Promise((ok, fail) => {
		socket.onopen = ok;
		socket.onerror = fail;
	});
	let id = 0;
	const waiting = new Map<number, (r: { result?: { result?: { value?: unknown } } }) => void>();
	socket.onmessage = (m) => {
		const d = JSON.parse(String(m.data));
		waiting.get(d.id)?.(d);
		waiting.delete(d.id);
	};
	const send = (method: string, params = {}) =>
		new Promise<{ result?: { result?: { value?: unknown } } }>((ok) => {
			waiting.set(++id, ok);
			socket.send(JSON.stringify({ id, method, params }));
		});
	return {
		go: (url: string) => send('Page.navigate', { url }),
		run: async <T>(expression: string) =>
			(await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }))
				.result?.result?.value as T,
		close: () => socket.close()
	};
}

async function headless() {
	const executablePath = process.env.CHROMIUM ?? 'chromium';
	const browser = await chromium.launch({
		executablePath,
		headless: true,
		args: CPU ? ['--disable-frame-rate-limit', '--disable-gpu-vsync'] : []
	});
	const ctx = await browser.newContext({
		viewport: { width: 390, height: 844 },
		deviceScaleFactor: 3,
		isMobile: true,
		hasTouch: true
	});
	const page = await ctx.newPage();
	track(page);
	const cdp = await ctx.newCDPSession(page);
	await cdp.send('DOM.enable');
	try {
		for (const path of PAGES) {
			await open(page, BASE + path);
			await page.waitForTimeout(2500);
			const { count, top } = await layers(page, cdp);
			console.log(
				`${count > LAYERS ? '✗' : '•'} ${String(count).padStart(4)} layers  ${path}  (${top})`
			);
			if (count > LAYERS) problems.push(`${path}: ${count} layers (budget ${LAYERS}): ${top}`);
			if (!CPU) continue;
			await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU });
			const f = await page.evaluate<{ p50: number; p99: number; max: number }>(
				frames(SECONDS * 1000)
			);
			await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
			const slow = f.p99 > BUDGET_MS;
			console.log(
				`${slow ? '✗' : ' '}      CPU ÷${CPU}: median ${f.p50} ms, p99 ${f.p99} ms, worst ${f.max} ms`
			);
			if (slow) problems.push(`${path}: p99 frame ${f.p99} ms with the CPU ÷${CPU} (90 Hz: 11 ms)`);
		}
	} finally {
		await browser.close();
	}
}

async function phone() {
	const adb = (...args: string[]) => execFileSync('adb', args, { encoding: 'utf8' }).trim();
	const pkg = process.env.PHONE_BROWSER ?? 'com.android.chrome';
	const port = new URL(BASE).port || '80';
	const timeout = adb('shell', 'settings', 'get', 'system', 'screen_off_timeout');
	for (const p of [port, '3210', '3211']) adb('reverse', `tcp:${p}`, `tcp:${p}`);
	adb('shell', 'settings', 'put', 'system', 'screen_off_timeout', '600000');
	adb('shell', 'input', 'keyevent', 'KEYCODE_WAKEUP');
	adb('shell', `am start -a android.intent.action.VIEW -d '${BASE}/' -p ${pkg}`);
	await new Promise((r) => setTimeout(r, 4000));
	adb('forward', 'tcp:9333', 'localabstract:chrome_devtools_remote');
	const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
	try {
		const tabs: { type: string; url: string; webSocketDebuggerUrl: string }[] = await (
			await fetch('http://localhost:9333/json/list')
		).json();
		const tab = tabs.find((t) => t.type === 'page' && t.url.startsWith(BASE));
		if (!tab) throw new Error(`no ${BASE} tab in ${pkg}`);
		const page = await devtools(tab.webSocketDebuggerUrl);
		console.log(`${adb('shell', 'getprop', 'ro.product.model')}, ${pkg}`);
		for (const path of PAGES) {
			await page.go(BASE + path);
			// A blank page draws nothing and runs at full speed: make sure it is there.
			let shown = false;
			for (let i = 0; i < 100 && !shown; i++) {
				await sleep(100);
				shown = await page.run<boolean>(`!!document.querySelector('main, .wrap, .shell')`);
			}
			if (!shown) {
				console.log(`✗ nothing on screen  ${path}`);
				problems.push(`${path}: nothing on screen (dev pages need VITE_DEV_PAGES=1 in a build)`);
				continue;
			}
			await sleep(2500);
			const f = await page.run<{
				fps: number;
				p50: number;
				p99: number;
				max: number;
				dropped: number;
			}>(frames(SECONDS * 1000));
			const slow = f.p50 > SLOW_MS;
			console.log(
				`${slow ? '✗' : '•'} ${String(f.fps).padStart(3)} fps  median ${f.p50} ms, p99 ${f.p99} ms, worst ${f.max} ms, ${String(f.dropped).padStart(3)} dropped  ${path}`
			);
			if (slow) problems.push(`${path}: ${f.fps} fps, median frame ${f.p50} ms`);
		}
		page.close();
	} finally {
		adb('shell', 'settings', 'put', 'system', 'screen_off_timeout', timeout);
		adb('forward', '--remove', 'tcp:9333');
		adb('reverse', '--remove-all');
	}
}

await (process.env.PHONE ? phone() : headless());
if (problems.length) {
	console.error(`✗ ${problems.length} page(s) too heavy for a phone:\n${problems.join('\n')}`);
	process.exit(1);
}
console.log(
	process.env.PHONE ? '✓ every page keeps up on the phone' : `✓ every page under ${LAYERS} layers`
);
