import { mkdirSync } from 'node:fs';
import { chromium, type Page } from 'playwright-core';
import { DEVICES } from './devices.ts';

const BASE = process.env.BASE_URL ?? 'http://localhost:5173';
const SHOTS = process.env.SHOTS ?? 'e2e/shots';
const executablePath = process.env.CHROMIUM ?? 'chromium';
mkdirSync(SHOTS, { recursive: true });

const errors: string[] = [];
const browser = await chromium.launch({ executablePath, headless: true });
async function player(name: string, device: keyof typeof DEVICES): Promise<Page> {
	const ctx = await browser.newContext(DEVICES[device]);
	const page = await ctx.newPage();
	page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
	page.on('console', (m) => {
		if (m.type() === 'error' && !m.text().startsWith('Failed to load resource'))
			errors.push(`${name}: ${m.text()}`);
	});
	page.on('response', (r) => {
		if (r.status() >= 400) errors.push(`${name}: HTTP ${r.status()} ${r.url()}`);
	});
	return page;
}

const run = Date.now().toString(36).slice(-4);
async function devLogin(page: Page, name: string) {
	await page.getByPlaceholder('Name').fill(`${name} ${run}`);
	await page.getByRole('button', { name: 'Enter' }).click();
	await page.getByText('Local dev sign-in').waitFor({ state: 'detached', timeout: 15_000 });
}

const step = (msg: string) => console.log(`• ${msg}`);

try {
	const alice = await player('Alice', 'phone');
	await alice.goto(BASE);
	await devLogin(alice, 'Alice');
	await alice.getByRole('link', { name: 'NEW TABLE' }).click();
	await alice.getByRole('button', { name: 'Open the table' }).click();
	await alice.waitForURL(/\/t\/[A-Z0-9]{5}$/);
	const code = alice.url().split('/').pop()!;
	step(`table ${code} created`);
	await alice.screenshot({ path: `${SHOTS}/1-lobby.png` });

	const others: Page[] = [];
	for (const [name, device] of [
		['Bob', 'small-phone'],
		['Cleo', 'tablet-landscape']
	] as const) {
		const p = await player(name, device);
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
	for (const p of others)
		await p.getByRole('button', { name: "I'm ready" }).click({ timeout: 15_000 });
	step('everyone ready');
	await alice.waitForTimeout(1_500);
	if (await alice.locator('.mine').count()) errors.push('the game started before the host dealt');
	await alice.screenshot({ path: `${SHOTS}/1-lobby-ready.png` });
	await alice.getByRole('button', { name: 'DEAL', exact: true }).click({ timeout: 15_000 });
	step('the host dealt');

	await alice.locator('.mine').waitFor({ state: 'attached', timeout: 15_000 });
	step('cards dealt');
	await alice.waitForTimeout(2_500);
	await alice.screenshot({ path: `${SHOTS}/2-table.png` });
	await others[0]!.screenshot({ path: `${SHOTS}/2-table-small-phone.png` });
	await others[1]!.screenshot({ path: `${SHOTS}/2-table-tablet-landscape.png` });

	const zone = alice.getByRole('button', { name: 'Hold to see your cards' });
	const box = (await zone.boundingBox())!;
	await alice.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
	await alice.mouse.down();
	await alice.waitForTimeout(450);
	await alice.screenshot({ path: `${SHOTS}/3-peek.png` });
	await alice.mouse.up();

	let usedTray = false;
	const deadline = Date.now() + 60_000;
	while (Date.now() < deadline) {
		let acted = false;
		for (const p of all) {
			if (!(await p.locator('.me.turn').isVisible())) continue;
			if (!usedTray) {
				const five = p.locator('.tray .chip[aria-label="Throw a 5"]');
				const owned = Number(await five.locator('em').innerText());
				const at = (await five.boundingBox())!;
				for (let i = 0; i < owned + 3; i++)
					await p.mouse.click(at.x + at.width / 2, at.y + at.height / 2);
				await p.waitForTimeout(1_200);
				const backs = p.getByRole('button', { name: /^Take back/ });
				const thrown = await backs.count();
				if (thrown !== owned)
					errors.push(`tapped a 5 ${owned + 3} times owning ${owned}: ${thrown} thrown`);
				else step(`tapping a 5 more often than owned threw only the ${owned} owned`);
				await p.screenshot({ path: `${SHOTS}/4-thrown.png` });
				while (await backs.count()) {
					await backs.last().click();
					await p.waitForTimeout(300);
				}

				const ten = p.locator('.tray .chip[aria-label="Throw a 10"]');
				await ten.click();
				await p.locator('.dock .row1 button.call').click();
				await p.waitForTimeout(1_500);
				if (await p.getByRole('button', { name: /^Take back/ }).count())
					errors.push('a chip thrown just before CHECK stayed on the table');
				else step('a chip thrown just before CHECK did not stay behind');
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

	await alice.getByRole('button', { name: 'Menu' }).click();
	await alice.locator('.tile', { hasText: 'Vote' }).click();
	await alice.getByRole('button', { name: 'END', exact: true }).click();
	await others[0]!.getByRole('button', { name: 'Vote yes' }).click({ timeout: 10_000 });
	for (const p of all) await p.getByText('Game over').waitFor({ timeout: 15_000 });
	await others[0]!.screenshot({ path: `${SHOTS}/8-results-small-phone.png` });
	step('everyone, the 320px phone too, voted the game over and saw the results');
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
