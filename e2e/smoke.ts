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
	await alice.getByRole('link', { name: 'New poker table' }).click();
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
		await p.getByRole('button', { name: 'Sit', exact: true }).first().click();
		others.push(p);
		step(`${name} joined and sat down`);
	}
	const all = [alice, ...others];
	for (const p of all)
		await p.getByRole('button', { name: "I'm ready" }).click({ timeout: 15_000 });
	step('everyone ready');

	await alice.getByText(/^Pot \d+/).waitFor({ timeout: 15_000 });
	step('cards dealt');
	await alice.waitForTimeout(2_500);
	await alice.screenshot({ path: `${SHOTS}/2-table.png` });

	// Play: whoever has "Your move" checks or calls; the first mover tosses a chip to try the tray.
	let usedTray = false;
	const deadline = Date.now() + 60_000;
	while (Date.now() < deadline) {
		let acted = false;
		for (const p of all) {
			if (!(await p.getByText('Your move').isVisible())) continue;
			if (!usedTray) {
				await p
					.getByRole('button', { name: /Toss a 10/ })
					.first()
					.click();
				await p
					.getByRole('button', { name: /^(Bet|Call|Raise)/ })
					.first()
					.waitFor({ timeout: 3_000 });
				await p.screenshot({ path: `${SHOTS}/3-tray.png` });
				await p
					.getByRole('button', { name: /^(Bet|Call)/ })
					.first()
					.click();
				usedTray = true;
			} else {
				const check = p.getByRole('button', { name: 'Check', exact: true });
				if (await check.isVisible()) await check.click();
				else
					await p
						.getByRole('button', { name: /^Call \d+/ })
						.first()
						.click();
			}
			acted = true;
			await p.waitForTimeout(400);
		}
		if (await alice.getByText(/wins \d+/).isVisible()) break;
		if (!acted) await alice.waitForTimeout(300);
	}
	await alice.getByText(/wins \d+/).waitFor({ timeout: 5_000 });
	step('a hand finished');
	await alice.screenshot({ path: `${SHOTS}/4-showdown.png` });
	await alice.getByRole('button', { name: 'Rules' }).click();
	await alice.screenshot({ path: `${SHOTS}/5-rules.png` });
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
