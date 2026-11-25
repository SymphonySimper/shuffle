import type { Page } from 'playwright-core';

const inflight = new WeakMap<Page, Set<unknown>>();

/** Counts the requests a page has in flight, so `idle` can wait for none. */
export function track(page: Page) {
	const open = new Set<unknown>();
	inflight.set(page, open);
	page.on('request', (r) => open.add(r));
	page.on('requestfinished', (r) => open.delete(r));
	page.on('requestfailed', (r) => open.delete(r));
	page.on('framenavigated', (f) => {
		if (f === page.mainFrame()) open.clear();
	});
}

/**
 * Opens a page and waits until it is drawn: its screen (`main`) or the table
 * (`.wrap`) rendered and nothing left loading (needs `track`). Unlike
 * `networkidle` it does not sit out a fixed half second of quiet.
 */
export async function open(page: Page, url: string) {
	await page.goto(url);
	await page.locator('main, .wrap').first().waitFor({ state: 'attached', timeout: 15_000 });
	await idle(page);
}

/** Waits until the page has no request in flight (needs `track`). */
export async function idle(page: Page, timeout = 15_000) {
	const open = inflight.get(page);
	if (!open) throw new Error('idle() needs track(page) first');
	const until = Date.now() + timeout;
	while (open.size && Date.now() < until) await new Promise((r) => setTimeout(r, 25));
}

/**
 * Waits until a page has stopped moving: fonts loaded, short entrance
 * animations (CSS, WAAPI, Svelte transitions) finished, and no scripted motion
 * (GSAP writes inline styles every frame) or DOM changes for `quiet` ms.
 * Pages that never stop (the shuffling loader, Telly's swinging bait, a 10 s
 * offer clock) are let go after `max` ms, as a fixed sleep would have.
 */
export async function settle(page: Page, { quiet = 150, max = 1_500 } = {}) {
	await page.evaluate(
		async ({ quiet, max }) => {
			const until = performance.now() + max;
			const left = () => Math.max(0, until - performance.now());
			const timeout = () => new Promise((r) => setTimeout(r, left()));
			await Promise.race([document.fonts.ready, timeout()]);
			const ending = document.getAnimations().filter((a) => {
				const t = a.effect?.getComputedTiming();
				const end = Number(t?.endTime ?? Infinity);
				return end !== Infinity && end - Number(a.currentTime ?? 0) < left();
			});
			await Promise.race([Promise.all(ending.map((a) => a.finished.catch(() => {}))), timeout()]);
			await new Promise<void>((resolve) => {
				let last = performance.now();
				const seen = new MutationObserver(() => (last = performance.now()));
				seen.observe(document.body, {
					subtree: true,
					childList: true,
					attributes: true,
					attributeFilter: ['style', 'class']
				});
				const poll = setInterval(() => {
					const now = performance.now();
					if (now - last < quiet && now < until) return;
					clearInterval(poll);
					seen.disconnect();
					resolve();
				}, 25);
			});
		},
		{ quiet, max }
	);
}
