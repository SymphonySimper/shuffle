/**
 * Headless smoke test against a local dev stack (`just dev-local`).
 * Three phone-sized players sign in with the dev login, open a table,
 * get ready and play until a hand finishes. Fails on any page error.
 *
 *   BASE_URL=http://localhost:5173 CHROMIUM=$(which chromium) node e2e/smoke.ts
 */
import { mkdirSync } from 'node:fs';
import { chromium, type Page } from 'playwright-core';

const BASE = process.env.BASE_URL ?? 'http://localhost:5173';
const SHOTS = process.env.SHOTS ?? 'e2e/shots';
const executablePath = process.env.CHROMIUM ?? 'chromium';
mkdirSync(SHOTS, { recursive: true });

const errors: string[] = [];
const browser = await chromium.launch({ executablePath, headless: true });
// Roughly a Moto G52 in CSS pixels.
const phone = {
	viewport: { width: 412, height: 915 },
	deviceScaleFactor: 2.6,
	isMobile: true,
	hasTouch: true
};

async function player(name: string): Promise<Page> {
	const ctx = await browser.newContext(phone);
	const page = await ctx.newPage();
	page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
	page.on('console', (m) => {
		// Failed requests are reported with their URL below instead.
		if (m.type() === 'error' && !m.text().startsWith('Failed to load resource'))
			errors.push(`${name}: ${m.text()}`);
	});
	page.on('response', (r) => {
		if (r.status() >= 400) errors.push(`${name}: HTTP ${r.status()} ${r.url()}`);
	});
	return page;
}

async function devLogin(page: Page, name: string) {
	await page.getByPlaceholder('Name').fill(name);
	await page.getByRole('button', { name: 'Enter' }).click();
	await page.getByText('Local dev sign-in').waitFor({ state: 'detached', timeout: 15_000 });
}

const step = (msg: string) => console.log(`• ${msg}`);

try {
	const alice = await player('Alice');
	await alice.goto(BASE);
	await devLogin(alice, 'Alice');
	await alice.getByRole('link', { name: 'NEW TABLE' }).click();
	await alice.getByRole('button', { name: 'Open the table' }).click();
	await alice.waitForURL(/\/t\/[A-Z0-9]{5}$/);
	const code = alice.url().split('/').pop()!;
	step(`table ${code} created`);
	await alice.screenshot({ path: `${SHOTS}/1-lobby.png` });

	const others: Page[] = [];
	for (const name of ['Bob', 'Cleo']) {
		const p = await player(name);
		await p.goto(`${BASE}/t/${code}`);
		await devLogin(p, name);
		await p
			.getByRole('button', { name: /^Sit in seat/ })
			.first()
			.click();
		others.push(p);
		step(`${name} joined and sat down`);
	}
	const all = [alice, ...others];
	for (const p of all)
		await p.getByRole('button', { name: "I'm ready" }).click({ timeout: 15_000 });
	step('everyone ready');

	await alice.locator('.mine').waitFor({ state: 'attached', timeout: 15_000 });
	step('cards dealt');
	await alice.waitForTimeout(2_500);
	await alice.screenshot({ path: `${SHOTS}/2-table.png` });

	// Hold to peek: the hand name shows in the dock while held.
	const zone = alice.getByRole('button', { name: 'Hold to see your cards' });
	const box = (await zone.boundingBox())!;
	await alice.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
	await alice.mouse.down();
	await alice.waitForTimeout(450);
	await alice.screenshot({ path: `${SHOTS}/3-peek.png` });
	await alice.mouse.up();

	// Play: whoever's turn it is checks or calls; the first mover throws a chip to try the tray.
	let usedTray = false;
	const deadline = Date.now() + 60_000;
	while (Date.now() < deadline) {
		let acted = false;
		for (const p of all) {
			if (!(await p.locator('.me.turn').isVisible())) continue;
			if (!usedTray) {
				await p.getByRole('button', { name: 'Throw a 10' }).click();
				await p.getByRole('button', { name: 'Take back a 10' }).waitFor({ timeout: 3_000 });
				await p.screenshot({ path: `${SHOTS}/4-thrown.png` });
				await p
					.getByRole('button', { name: /^(BET|CALL)/ })
					.first()
					.click();
				usedTray = true;
			} else {
				const check = p.getByRole('button', { name: 'CHECK', exact: true });
				if (await check.isVisible()) await check.click();
				else
					await p
						.getByRole('button', { name: /^CALL \d+/ })
						.first()
						.click();
			}
			acted = true;
			await p.waitForTimeout(400);
		}
		if (await alice.locator('.lineup .hand.won').isVisible()) break;
		if (!acted) await alice.waitForTimeout(300);
	}
	await alice.locator('.lineup .hand.won').waitFor({ timeout: 5_000 });
	step('a hand finished at showdown');
	await alice.waitForTimeout(600);
	await alice.screenshot({ path: `${SHOTS}/5-showdown.png` });
	await alice.getByRole('button', { name: 'Menu' }).click();
	await alice.screenshot({ path: `${SHOTS}/6-menu.png` });
	await alice.keyboard.press('Escape');
	await alice.mouse.click(20, 400);
	await alice.getByRole('button', { name: 'How to play' }).click();
	await alice.screenshot({ path: `${SHOTS}/7-rules.png` });

	// Regression: an expired access token on reload must refresh, not hang on "Shuffling…".
	await alice.evaluate(() => {
		const k = Object.keys(localStorage).find((x) => x.startsWith('__convexAuthJWT'))!;
		const [h, body, sig] = localStorage.getItem(k)!.split('.');
		const claims = JSON.parse(atob(body!.replace(/-/g, '+').replace(/_/g, '/')));
		claims.exp = Math.floor(Date.now() / 1000) - 60;
		const enc = btoa(JSON.stringify(claims))
			.replace(/=+$/, '')
			.replace(/\+/g, '-')
			.replace(/\//g, '_');
		localStorage.setItem(k, [h, enc, sig].join('.'));
	});
	await alice.reload();
	await alice.getByRole('button', { name: 'Menu' }).waitFor({ timeout: 15_000 });
	step('an expired session refreshed on reload');
} catch (e) {
	errors.push(`test: ${(e as Error).message}`);
} finally {
	await browser.close();
}

if (errors.length) {
	console.error(`✗ ${errors.length} problem(s):\n${errors.join('\n')}`);
	process.exit(1);
}
console.log(`✓ smoke test passed; screenshots in ${SHOTS}/`);
