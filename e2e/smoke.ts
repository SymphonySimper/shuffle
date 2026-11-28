import { mkdirSync } from 'node:fs';
import { chromium, type Page } from 'playwright-core';
import { DEVICES } from './devices.ts';
import { settle } from './settle.ts';

const BASE = process.env.BASE_URL ?? 'http://localhost:5173';
const SHOTS = process.env.SHOTS ?? 'e2e/shots';
const executablePath = process.env.CHROMIUM ?? 'chromium';
mkdirSync(SHOTS, { recursive: true });

const errors: string[] = [];
/** Your move went through: the turn has left you. */
const passed = (p: Page) =>
	p
		.locator('.dock .me.turn')
		.waitFor({ state: 'hidden', timeout: 3_000 })
		.catch(() => {});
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
		others.push(p);
		step(`${name} joined: seated already`);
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
	await settle(alice);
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

	let triedSheet = false;
	const deadline = Date.now() + 60_000;
	while (Date.now() < deadline) {
		let acted = false;
		for (const p of all) {
			if (!(await p.locator('.me.turn').isVisible())) continue;
			if (!triedSheet) {
				const raise = p.locator('.dock .row1 button.raise');
				if (!(await raise.isEnabled())) {
					await p.locator('.dock .row1 button.call').click();
					acted = true;
					await passed(p);
					continue;
				}
				await raise.click();
				const sheet = p.locator('.betsheet');
				await sheet.waitFor();
				if (await sheet.locator('.lay').count())
					errors.push('the bet sheet opened with an amount already in it');
				else step('the bet sheet opens empty');
				// the pile only sizes the amount: it can't grow past your stack
				const stack = Number(
					(await p.locator('.dock .stack').getAttribute('aria-label'))!.replace(/\D+/g, '')
				);
				const fifty = sheet.getByRole('button', { name: 'Add a 50', exact: true });
				await fifty.click({ trial: true }); // waits for the sheet to stop sliding
				const at = (await fifty.boundingBox())!;
				const taps = Math.ceil(stack / 50) + 3;
				for (let i = 0; i < taps; i++)
					await p.mouse.click(at.x + at.width / 2, at.y + at.height / 2);
				const lay = sheet.locator('.lay');
				await p
					.waitForFunction(
						(n) => document.querySelectorAll('.betsheet .lay').length >= n,
						Math.floor(stack / 50),
						{ timeout: 3_000 }
					)
					.catch(() => {});
				const piled = (
					await lay.evaluateAll((els) => els.map((e) => Number((e as HTMLElement).dataset.d)))
				).reduce((a, d) => a + d, 0);
				if (piled > stack || piled <= stack - 50)
					errors.push(`tapped a 50 ${taps} times with ${stack} chips: ${piled} on the felt`);
				else step(`tapping a 50 past your stack piled ${piled} of ${stack}`);
				await p.screenshot({ path: `${SHOTS}/4-bet-sheet.png` });
				const before = await lay.count();
				await lay.first().click({ force: true }); // chips stack: the tap takes whichever is on top
				if ((await lay.count()) !== before - 1)
					errors.push('tapping a chip on the felt did not take it off');
				else step('tapping a chip on the felt takes it off');
				await sheet.getByRole('button', { name: 'BACK' }).click();
				await sheet.waitFor({ state: 'detached' });
				await p.locator('.dock .row1 button.call').click();
				await p
					.waitForFunction(
						() => document.querySelector<HTMLElement>('.wrap')?.dataset.thrown === '0',
						null,
						{
							timeout: 1_500
						}
					)
					.catch(() => {});
				if (Number(await p.locator('.wrap').getAttribute('data-thrown')))
					errors.push('chips stayed on the table after going back and calling');
				else step('going back from the sheet leaves no chips on the table');
				triedSheet = true;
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
			await passed(p);
		}
		if (await alice.locator('[data-testid=showdown] .rw.won').isVisible()) break;
		if (!acted) await alice.waitForTimeout(300);
	}
	await alice.locator('[data-testid=showdown] .rw.won').waitFor({ timeout: 5_000 });
	step('a hand finished at showdown');
	await settle(alice);
	await alice.screenshot({ path: `${SHOTS}/5-showdown.png` });
	// the next hand waits for the table: everyone taps NEXT HAND and it is dealt
	for (const p of all) await p.getByRole('button', { name: 'NEXT HAND', exact: true }).click();
	await alice.getByTestId('showdown').waitFor({ state: 'detached', timeout: 10_000 });
	step('everyone tapped NEXT HAND: the next hand is dealt');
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
