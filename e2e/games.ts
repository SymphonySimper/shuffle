// Plays real games in headless Chromium: a few tables of different sizes,
// every player on a different device, a seeded mix of moves, then a vote to
// end the game. After every move it checks what each player sees: no errors,
// nothing off screen or scrolling sideways, one player to act, and every
// screen agreeing on every stack.
//   GAMES=2,4,6 HANDS=3 SEED=7 node e2e/games.ts   (needs `just dev-local`)
import { mkdirSync } from 'node:fs';
import { chromium, type Page } from 'playwright-core';
import { DEVICES } from './devices.ts';

const BASE = process.env.BASE_URL ?? 'http://localhost:5173';
const SHOTS = process.env.SHOTS ?? 'e2e/shots/games';
const executablePath = process.env.CHROMIUM ?? 'chromium';
const HANDS = Number(process.env.HANDS ?? 3);
const SIZES = (process.env.GAMES ?? '2,4,6').split(',').map(Number);
const LINEUP: (keyof typeof DEVICES)[] = [
	'phone',
	'small-phone',
	'older-android',
	'tablet',
	'desktop',
	'big-phone',
	'tablet-landscape',
	'phone'
];
const NAMES = ['Ann', 'Bo', 'Cy', 'Di', 'Ed', 'Fay', 'Gus', 'Hal'];

let seed = Number(process.env.SEED ?? 7);
const rand = () => {
	seed = (seed + 0x6d2b79f5) | 0;
	let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
	t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
	return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pickOne = <T>(xs: T[]) => xs[Math.floor(rand() * xs.length)]!;

interface Player {
	name: string;
	device: string;
	page: Page;
}

const problems: string[] = [];
const report = (msg: string) => {
	if (!problems.includes(msg)) problems.push(msg);
	console.log(`  ✗ ${msg}`);
};
const run = Date.now().toString(36).slice(-3);
const browser = await chromium.launch({ executablePath, headless: true });

async function join(name: string, device: keyof typeof DEVICES, path: string): Promise<Player> {
	const ctx = await browser.newContext(DEVICES[device]);
	const page = await ctx.newPage();
	page.setDefaultTimeout(8_000);
	const who = `${name} (${device})`;
	page.on('pageerror', (e) => report(`${who}: ${e.message}`));
	page.on('console', (m) => {
		if (m.type() === 'error' && !m.text().startsWith('Failed to load resource'))
			report(`${who}: console: ${m.text().slice(0, 200)}`);
	});
	await page.goto(BASE + path);
	await page.getByPlaceholder('Name').fill(`${name} ${run}`);
	await page.getByRole('button', { name: 'Enter' }).click();
	await page.getByText('Local dev sign-in').waitFor({ state: 'detached', timeout: 15_000 });
	return { name: `${name} ${run}`, device, page };
}

async function looks(p: Player, when: string) {
	const found = await p.page.evaluate(() => {
		const out: string[] = [];
		const W = innerWidth;
		const H = innerHeight;
		for (const el of [document.documentElement, ...document.querySelectorAll('body *')]) {
			const x = getComputedStyle(el).overflowX;
			if (
				(el === document.documentElement || x === 'auto' || x === 'scroll') &&
				el.scrollWidth > el.clientWidth + 1
			)
				out.push(`${el.tagName.toLowerCase()}.${el.classList[0] ?? ''} scrolls sideways`);
		}
		const must = [
			'header.top button',
			'.dock .me',
			'.dock .tray',
			'.dock .row1',
			'.seat .tile',
			'.mine'
		];
		for (const sel of must)
			for (const el of document.querySelectorAll<HTMLElement>(sel)) {
				const r = el.getBoundingClientRect();
				if (!r.width) continue;
				if (r.left < -2 || r.top < -2 || r.right > W + 2 || r.bottom > H + 2)
					out.push(
						`${sel} "${el.closest('[aria-label]')?.getAttribute('aria-label') ?? ''}" off screen`
					);
			}
		const lineup = document.querySelector('.lineup');
		const strip = document.querySelector('.dock .strip');
		if (lineup && strip) {
			const [a, b] = [lineup.getBoundingClientRect(), strip.getBoundingClientRect()];
			if (a.bottom > b.top && a.top < b.bottom) out.push('the loan panel covers the showdown');
		}
		return out;
	});
	for (const f of found) report(`${p.name} (${p.device}) ${when}: ${f}`);
}

async function stacks(p: Player) {
	return p.page.evaluate((me) => {
		const out: Record<string, number> = {};
		const shown: string[] = [];
		for (const el of document.querySelectorAll<HTMLElement>(
			'.stk[aria-label], .dock .stack[aria-label]'
		)) {
			const label = el.getAttribute('aria-label')!;
			const m = /^(.*) (?:has|have) (\d+)$/.exec(label)!;
			const who = m[1] === 'You' ? me : m[1]!;
			out[who] = Number(m[2]);
			if (el.textContent!.trim() !== m[2])
				shown.push(`${who} shows ${el.textContent!.trim()}, holds ${m[2]}`);
		}
		return { out, shown };
	}, p.name);
}

async function agree(players: Player[], when: string) {
	for (let attempt = 0; attempt < 4; attempt++) {
		await players[0]!.page.waitForTimeout(attempt ? 900 : 300);
		const seen = await Promise.all(players.map(stacks));
		const truth: Record<string, number> = {};
		for (let i = 0; i < players.length; i++) {
			const own = seen[i]!.out[players[i]!.name];
			if (own !== undefined) truth[players[i]!.name] = own;
		}
		const bad: string[] = [];
		seen.forEach((s, i) => {
			for (const [who, n] of Object.entries(truth)) {
				const got = s.out[who] ?? 0;
				if (got !== n) bad.push(`${players[i]!.name} sees ${who} with ${got}, they have ${n}`);
			}
			bad.push(...s.shown.map((x) => `${players[i]!.name}: ${x}`));
		});
		if (!bad.length) return truth;
		if (attempt === 3) for (const b of bad) report(`${when}: ${b}`);
	}
	return {};
}

async function whoseTurn(players: Player[]) {
	const on = await Promise.all(players.map((p) => p.page.locator('.dock .me.turn').count()));
	return players.filter((_, i) => on[i]! > 0);
}

async function turnShownToOthers(players: Player[], actor: Player) {
	for (const p of players) {
		if (p === actor) continue;
		const acting = await p.page
			.locator('.seat.acting')
			.first()
			.getAttribute('aria-label', { timeout: 1_500 })
			.catch(() => null);
		if (acting !== actor.name) report(`${p.name} highlights ${acting} while ${actor.name} acts`);
	}
}

async function move(p: Player): Promise<string> {
	const page = p.page;
	const call = page.locator('.dock .row1 button.call');
	const raise = page.locator('.dock .row1 button.raise');
	const text = async (b: typeof call) => (await b.innerText()).replace(/\s+/g, ' ').trim();
	const step = async <T>(what: string, fn: () => Promise<T>): Promise<T> => {
		try {
			return await fn();
		} catch (e) {
			await page.screenshot({ path: `${SHOTS}/failed-${p.device}-${Date.now()}.png` });
			throw new Error(`${what}: ${(e as Error).message.split('\n')[0]}`);
		}
	};
	const roll = rand();
	const free = (await text(call)) === 'CHECK';
	if (roll < 0.1 && !free) {
		await step('fold', () => page.getByRole('button', { name: 'Fold' }).click());
		return 'fold';
	}
	if (roll < 0.34 && (await raise.isEnabled()) && /^(BET|RAISE)$/.test(await text(raise))) {
		await step('open the raise slider', () => raise.click());
		const preset = pickOne(['MIN', 'MIN', '½ POT', 'POT', rand() < 0.3 ? 'ALL IN' : 'MIN']);
		await step(`pick ${preset}`, () =>
			page.locator('.strip .presets button').getByText(preset, { exact: true }).click()
		);
		const label = await text(raise);
		await step(`confirm ${label}`, () => raise.click());
		return `${label} (${preset})`;
	}
	if (roll < 0.5) {
		const hurry = rand() < 0.3;
		const thrown: string[] = [];
		for (let i = 0; i < 1 + Math.floor(rand() * 2); i++) {
			const chips = page.locator('.tray .chip:not(.empty)');
			const n = await chips.count();
			if (!n) break;
			const c = chips.nth(Math.floor(rand() * n));
			const d = (await c.getAttribute('aria-label'))!.replace('Throw a ', '');
			await step(`throw a ${d}`, () => c.click());
			thrown.push(d);
			await page.waitForTimeout(150);
		}
		if (hurry && (await call.isEnabled()) && /^(CHECK|CALL \d+)$/.test(await text(call))) {
			const label = await text(call);
			await step(`press ${label} while chips fly`, () => call.click());
			return `threw ${thrown.join('+')}, pressed ${label} before they landed`;
		}
		await page.waitForFunction(() => !document.querySelector('.flights .fly'));
		await page.waitForTimeout(150);
		for (const b of [raise, call])
			if ((await b.isEnabled()) && /\d/.test(await text(b))) {
				const label = await text(b);
				await step(`pay with thrown chips: ${label}`, () => b.click());
				return `threw ${thrown.join('+')}, ${label}`;
			}
		const backs = page.getByRole('button', { name: /^Take back/ });
		while (await backs.count()) {
			await step('take a chip back', () => backs.last().click());
			await page.waitForTimeout(450);
		}
		thrown.length &&
			console.log(`    ${p.name} threw ${thrown.join('+')} (${await text(call)}), took them back`);
	}
	const label = await text(call);
	await step(`press ${label}`, () => call.click());
	return label;
}

async function betweenHands(players: Player[]) {
	for (const p of players) {
		const borrow = p.page.locator('.dock .row1 button', { hasText: /^BORROW/ });
		if ((await borrow.count()) && (await borrow.isEnabled())) {
			const ok = await borrow
				.click()
				.then(() => true)
				.catch(() => false);
			if (!ok) {
				await p.page.screenshot({ path: `${SHOTS}/failed-borrow-${p.device}-${Date.now()}.png` });
				report(`${p.name} could not press BORROW`);
			} else console.log(`    ${p.name} borrows`);
		}
		const hush = p.page.getByRole('button', { name: 'Skip to the next hand' });
		if (rand() < 0.7 && (await hush.count()) && (await hush.isVisible()))
			await hush.click().catch(() => {});
	}
}

async function game(size: number) {
	const dir = `${SHOTS}/${size}-players`;
	mkdirSync(dir, { recursive: true });
	console.log(`• ${size} players: ${LINEUP.slice(0, size).join(', ')}`);
	const host = await join(`${NAMES[0]}${size}`, LINEUP[0]!, '/');
	await host.page.getByRole('link', { name: 'NEW TABLE' }).click();
	await host.page.getByRole('button', { name: 'Open the table' }).click();
	await host.page.waitForURL(/\/t\/[A-Z0-9]{5}$/);
	const code = host.page.url().split('/').pop()!;
	const players = [host];
	for (let i = 1; i < size; i++) {
		const p = await join(`${NAMES[i]}${size}`, LINEUP[i]!, `/t/${code}`);
		await p.page
			.getByRole('button', { name: /^Sit in seat/ })
			.first()
			.click();
		await p.page.getByRole('button', { name: "I'm ready" }).click({ timeout: 15_000 });
		players.push(p);
	}
	await host.page.waitForTimeout(1_200);
	if (await host.page.locator('.wrap[data-hand]').count())
		report('the game started before the host dealt');
	for (const p of players) await looks(p, 'lobby');
	await host.page.screenshot({ path: `${dir}/0-lobby.png` });
	await host.page.getByRole('button', { name: 'DEAL', exact: true }).click({ timeout: 15_000 });

	let hand = 0;
	let moves = 0;
	let idleSince = Date.now();
	const deadline = Date.now() + HANDS * 150_000;
	while (Date.now() < deadline) {
		const now = Number(
			(await host.page
				.locator('.wrap[data-hand]')
				.getAttribute('data-hand', { timeout: 2_000 })
				.catch(() => null)) ?? hand
		);
		if (now !== hand) {
			if (now > HANDS) break;
			hand = now;
			console.log(`  hand ${hand}`);
			await host.page.waitForTimeout(1_800);
			await Promise.all(
				players.map((p, i) =>
					p.page.screenshot({ path: `${dir}/h${hand}-deal-${i}-${p.device}.png` })
				)
			);
			for (const p of players) await looks(p, `hand ${hand} dealt`);
			await agree(players, `hand ${hand} dealt`);
		}
		const turn = await whoseTurn(players);
		if (turn.length > 1)
			report(`hand ${hand}: ${turn.map((p) => p.name).join(' and ')} all have the turn`);
		if (turn.length === 1) {
			const actor = turn[0]!;
			await turnShownToOthers(players, actor);
			const turnNo = await actor.page.locator('.wrap[data-turn]').getAttribute('data-turn');
			const did = await move(actor).catch((e: Error) => `failed: ${e.message.split('\n')[0]}`);
			console.log(`    ${actor.name}: ${did}`);
			if (did.startsWith('failed')) report(`hand ${hand}: ${actor.name} could not move: ${did}`);
			moves++;
			const passed = await actor.page
				.locator(`.wrap[data-turn]:not([data-turn="${turnNo}"])`)
				.waitFor({ state: 'attached', timeout: 8_000 })
				.then(() => true)
				.catch(() => false);
			if (!passed) report(`hand ${hand}: ${actor.name}'s turn did not move on after "${did}"`);
			await actor.page.waitForTimeout(700);
			const stray = await actor.page.getByRole('button', { name: /^Take back/ }).count();
			if (stray && !(await actor.page.locator('.dock .me.turn').count()))
				report(`hand ${hand}: ${actor.name} has ${stray} thrown chip(s) left after "${did}"`);
			if (moves % 4 === 0)
				await actor.page.screenshot({ path: `${dir}/h${hand}-m${moves}-${actor.device}.png` });
			await looks(actor, `hand ${hand} after "${did}"`);
			idleSince = Date.now();
			continue;
		}
		const showdown = await host.page
			.locator('.lineup')
			.isVisible()
			.catch(() => false);
		if (showdown) {
			for (const p of players) await looks(p, `hand ${hand} showdown`);
			await Promise.all(
				players.map((p, i) =>
					p.page.screenshot({ path: `${dir}/h${hand}-showdown-${i}-${p.device}.png` })
				)
			);
			const totals = await agree(players, `hand ${hand} showdown`);
			console.log(`    stacks: ${Object.values(totals).join(' ')}`);
		}
		await betweenHands(players);
		if (Date.now() - idleSince > 30_000) {
			report(`hand ${hand}: nobody has had a turn for 30 seconds`);
			await Promise.all(
				players.map((p, i) => p.page.screenshot({ path: `${dir}/stuck-${i}.png` }))
			);
			break;
		}
		await host.page.waitForTimeout(500);
	}

	console.log('  voting to end the game');
	await host.page.getByRole('button', { name: 'Menu' }).click();
	await host.page.locator('.tile', { hasText: 'Vote' }).click();
	await host.page.getByRole('button', { name: 'END', exact: true }).click();
	for (const p of players.slice(1))
		await p.page
			.getByRole('button', { name: 'Vote yes' })
			.click({ timeout: 15_000 })
			.catch(() => {});
	for (const [i, p] of players.entries()) {
		const over = await p.page
			.getByText('Game over')
			.waitFor({ timeout: 15_000 })
			.then(() => true)
			.catch(() => false);
		if (!over) report(`${p.name} never saw the results`);
		await p.page.waitForTimeout(800);
		await p.page.screenshot({ path: `${dir}/results-${i}-${p.device}.png` });
		const nets = await p.page.locator('.list .net').allInnerTexts();
		const sum = nets.reduce((a, t) => a + Number(t.trim()), 0);
		if (nets.length && sum !== 0)
			report(`${p.name}: results add up to ${sum}, not 0 (${nets.join(' ')})`);
		await looks(p, 'results');
	}
	for (const p of players) await p.page.context().close();
}

try {
	for (const size of SIZES) await game(size);
} catch (e) {
	report(`test: ${(e as Error).message.split('\n')[0]}`);
} finally {
	await browser.close();
}

if (problems.length) {
	console.error(`✗ ${problems.length} problem(s):\n${problems.join('\n')}`);
	process.exit(1);
}
console.log(`✓ every game played cleanly; screenshots in ${SHOTS}/`);
