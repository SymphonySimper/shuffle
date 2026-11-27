// Plays real Pile-Up games in headless Chromium, like games.ts does for poker:
// a few tables of different sizes, every player on a different device, a
// seeded mix of moves (cards, draws, pile-ups, colours, swaps), then a vote to
// end the game. After every move it checks what each player sees: no errors,
// nothing off screen or scrolling sideways, one player to act, everyone shown
// the same player acting, and every screen agreeing on how many cards each
// player holds.
//   GAMES=2,4,6 ROUNDS=2 SEED=7 node e2e/pile.ts   (needs `just dev-local`)
import { mkdirSync } from 'node:fs';
import { chromium, type Page } from 'playwright-core';
import { DEVICES } from './devices.ts';

const BASE = process.env.BASE_URL ?? 'http://localhost:5173';
const SHOTS = process.env.SHOTS ?? 'e2e/shots/pile';
const executablePath = process.env.CHROMIUM ?? 'chromium';
const ROUNDS = Number(process.env.ROUNDS ?? 2);
const MOVES = Number(process.env.MOVES ?? 60);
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
		const text = m.text();
		// a yes that lands after the vote is decided is turned down (the page says
		// "That vote is over."): players vote one after another here, so it happens
		const late = text.includes('"code":"VOTE_CLOSED"');
		if (m.type() === 'error' && !text.startsWith('Failed to load resource') && !late)
			report(`${who}: console: ${text.slice(0, 200)}`);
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
		for (const sel of ['header.top button', '.bar .me', '.bar .row', '.seat .tile', 'button.card'])
			for (const el of document.querySelectorAll<HTMLElement>(sel)) {
				const r = el.getBoundingClientRect();
				if (!r.width) continue;
				if (r.left < -2 || r.top < -2 || r.right > W + 2 || r.bottom > H + 2)
					out.push(`${sel} "${el.getAttribute('aria-label') ?? ''}" off screen`);
			}
		return out;
	});
	for (const f of found) report(`${p.name} (${p.device}) ${when}: ${f}`);
}

/** What one screen shows: how many cards each player holds. */
async function counts(p: Player) {
	return p.page.evaluate((me) => {
		const out: Record<string, number> = {};
		for (const seat of document.querySelectorAll<HTMLElement>('.seat[aria-label]')) {
			const c = seat.querySelector('.count[aria-label]');
			if (c) out[seat.getAttribute('aria-label')!] = Number(c.textContent!.trim());
		}
		const mine = document.querySelector('.bar .count[aria-label]');
		if (mine) out[me] = Number(mine.textContent!.trim());
		const hand = document.querySelectorAll('button.card').length;
		return { out, hand };
	}, p.name);
}

const inFlight = (p: Player) => p.page.locator('.flights .fly').count();

/**
 * Every screen agrees on every count, and your bar matches the cards in your hand,
 * once the cards in the air have landed: a passed or swapped hand flies in one
 * card at a time on its owner's screen while everyone else's count changes at once.
 */
async function agree(players: Player[], when: string) {
	const landedBy = Date.now() + 15_000;
	while (Date.now() < landedBy && (await Promise.all(players.map(inFlight))).some((n) => n > 0))
		await players[0]!.page.waitForTimeout(200);
	const until = Date.now() + 3_000;
	for (;;) {
		await players[0]!.page.waitForTimeout(300);
		const last = Date.now() > until;
		const seen = await Promise.all(players.map(counts));
		const bad: string[] = [];
		seen.forEach((s, i) => {
			const own = s.out[players[i]!.name];
			if (own !== undefined && s.hand && own !== s.hand)
				bad.push(`${players[i]!.name}'s bar says ${own}, hand has ${s.hand}`);
			for (const [j, t] of seen.entries()) {
				if (j === i || own === undefined) continue;
				const theirs = t.out[players[i]!.name];
				if (theirs !== undefined && theirs !== own)
					bad.push(`${players[j]!.name} sees ${players[i]!.name} with ${theirs}, not ${own}`);
			}
		});
		if (!bad.length) return;
		if (last) {
			for (const b of bad) report(`${when}: ${b}`);
			return;
		}
	}
}

async function whoseTurn(players: Player[]) {
	const on = await Promise.all(players.map((p) => p.page.locator('.bar .me.turn').count()));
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

/** Wait for the hand to stop moving: cards stand up on your turn and spread out after a draw. */
const settled = (page: Page) =>
	page.evaluate(() =>
		Promise.all(
			[...document.querySelectorAll('button.card')].flatMap((c) =>
				c.getAnimations().map((a) => a.finished.catch(() => {}))
			)
		)
	);

/**
 * Tap a card where it shows, as a thumb would: the fan overlaps, so find a spot
 * on top once the hand is still. Under a mouse the card nearest the pointer
 * grows over the others (magnify.ts), so a mouse points at the card's middle,
 * measured with the pointer off the hand, and taps once that card is on top.
 */
async function tapCard(page: Page, nth: number) {
	const card = page.locator('button.card.ok').nth(nth);
	const onTop = (x: number, y: number) =>
		card.evaluate(
			(el, [x, y]) => {
				const at = document.elementFromPoint(x!, y!);
				return !!at && el.contains(at);
			},
			[x, y]
		);
	await page.mouse.move(1, 1);
	await settled(page);
	const box = (await card.boundingBox())!;
	const [cx, cy] = [box.x + box.width / 2, box.y + box.height * 0.6];
	await page.mouse.move(cx, cy);
	await settled(page);
	if (await onTop(cx, cy)) return page.mouse.click(cx, cy);
	// a finger: nothing grew, so any part of the card that shows will do
	const spot = await card.evaluate((el) => {
		const r = el.getBoundingClientRect();
		for (let y = 0.2; y < 0.9; y += 0.1)
			for (let x = 0.1; x < 0.95; x += 0.08) {
				const at = document.elementFromPoint(r.left + r.width * x, r.top + r.height * y);
				if (at && el.contains(at)) return { x: r.left + r.width * x, y: r.top + r.height * y };
			}
		return null;
	});
	if (!spot) throw new Error(`${await card.getAttribute('aria-label')} is covered`);
	await page.mouse.click(spot.x, spot.y);
}

/** One move for whoever has the turn; says what it did. */
async function move(p: Player): Promise<string> {
	const page = p.page;
	const bar = page.locator('.bar');
	const swatches = bar.locator('.swatch');
	if (await swatches.count()) {
		const i = Math.floor(rand() * 4);
		const color = await swatches.nth(i).getAttribute('aria-label');
		await swatches.nth(i).click();
		return `named ${color}`;
	}
	const ok = await page.locator('button.card.ok').count();
	const take = bar.getByRole('button', { name: /^TAKE/ });
	if (ok && rand() < 0.85) {
		const nth = Math.floor(rand() * ok);
		const name = await page.locator('button.card.ok').nth(nth).getAttribute('aria-label');
		await tapCard(page, nth);
		await tapCard(page, nth);
		if (await page.locator('.seat.pickable').count()) {
			const seats = page.locator('.seat.pickable');
			await seats.nth(Math.floor(rand() * (await seats.count()))).click();
			return `played ${name} and swapped`;
		}
		await page.waitForTimeout(250);
		if (await swatches.count()) {
			const i = Math.floor(rand() * 4);
			const color = await swatches.nth(i).getAttribute('aria-label');
			await swatches.nth(i).click();
			return `played ${name} as ${color}`;
		}
		return `played ${name}`;
	}
	if (await take.count()) {
		await take.click();
		return 'took the pile-up';
	}
	const keep = bar.getByRole('button', { name: 'KEEP IT' });
	if (await keep.count()) {
		await keep.click();
		return 'kept it';
	}
	await bar.getByRole('button', { name: 'DRAW' }).click();
	return 'drew';
}

async function game(size: number) {
	const dir = `${SHOTS}/${size}-players`;
	mkdirSync(dir, { recursive: true });
	console.log(`• ${size} players: ${LINEUP.slice(0, size).join(', ')}`);
	const host = await join(`${NAMES[0]}${size}`, LINEUP[0]!, '/');
	await host.page.getByRole('link', { name: 'NEW TABLE' }).click();
	await host.page.locator('.game', { hasText: 'PILE-UP' }).click();
	await host.page.getByRole('button', { name: 'Open the table' }).click();
	await host.page.waitForURL(/\/t\/[A-Z0-9]{5}$/);
	const code = host.page.url().split('/').pop()!;
	const players = [host];
	for (let i = 1; i < size; i++) {
		const p = await join(`${NAMES[i]}${size}`, LINEUP[i]!, `/t/${code}`);
		await p.page.getByRole('button', { name: "I'm ready" }).click({ timeout: 15_000 });
		players.push(p);
	}
	await host.page.waitForTimeout(1_200);
	await host.page.getByRole('button', { name: 'DEAL', exact: true }).click({ timeout: 15_000 });

	let round = 0;
	let moves = 0;
	let idleSince = Date.now();
	const deadline = Date.now() + ROUNDS * 240_000;
	while (Date.now() < deadline) {
		const now = Number(
			(await host.page
				.locator('.wrap[data-round]')
				.getAttribute('data-round', { timeout: 2_000 })
				.catch(() => null)) ?? round
		);
		if (now !== round) {
			if (now > ROUNDS) break;
			round = now;
			moves = 0;
			idleSince = Date.now();
			console.log(`  ${size} players: round ${round}`);
			await host.page.waitForTimeout(1_800);
			await Promise.all(
				players.map((p, i) =>
					p.page.screenshot({ path: `${dir}/r${round}-deal-${i}-${p.device}.png` })
				)
			);
			for (const p of players) await looks(p, `round ${round} dealt`);
			await agree(players, `round ${round} dealt`);
		}
		const turn = await whoseTurn(players);
		if (turn.length > 1)
			report(`round ${round}: ${turn.map((p) => p.name).join(' and ')} all have the turn`);
		if (turn.length === 1 && moves < MOVES) {
			const actor = turn[0]!;
			await turnShownToOthers(players, actor);
			const turnNo = await actor.page.locator('.wrap[data-turn]').getAttribute('data-turn');
			const did = await move(actor).catch(
				(e: Error) => `failed: ${e.message.split('\n').slice(0, 1).join(' ')}`
			);
			console.log(`    ${actor.name}: ${did}`);
			if (did.startsWith('failed')) {
				report(`round ${round}: ${actor.name} could not move: ${did}`);
				await actor.page.screenshot({
					path: `${dir}/r${round}-failed-${moves}-${actor.device}.png`
				});
			}
			moves++;
			const passed = await actor.page
				.locator(`.wrap[data-turn]:not([data-turn="${turnNo}"])`)
				.waitFor({ state: 'attached', timeout: 8_000 })
				.then(() => true)
				.catch(() => false);
			if (!passed) report(`round ${round}: ${actor.name}'s turn did not move on after "${did}"`);
			if (moves % 6 === 0) {
				await actor.page.screenshot({ path: `${dir}/r${round}-m${moves}-${actor.device}.png` });
				await agree(players, `round ${round} move ${moves}`);
			}
			await looks(actor, `round ${round} after "${did}"`);
			idleSince = Date.now();
			continue;
		}
		if (moves >= MOVES) {
			console.log(`  ${size} players: ${MOVES} moves in round ${round}, moving on`);
			break;
		}
		for (const p of players) {
			const next = p.page.getByRole('button', { name: 'NEXT ROUND', exact: true });
			if ((await next.count()) && rand() < 0.7) await next.click().catch(() => {});
		}
		if (Date.now() - idleSince > 30_000) {
			report(`round ${round}: nobody has had a turn for 30 seconds`);
			await Promise.all(
				players.map((p, i) => p.page.screenshot({ path: `${dir}/stuck-${i}.png` }))
			);
			break;
		}
		await host.page.waitForTimeout(200);
	}

	console.log(`  ${size} players: voting to end the game`);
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
		if (over && (await p.page.locator('.standings li').count()) !== size)
			report(`${p.name}: the standings don't list all ${size} players`);
		await looks(p, 'results');
	}
	for (const p of players) await p.page.context().close();
}

try {
	await Promise.all(
		SIZES.map((size) =>
			game(size).catch((e: Error) => report(`${size} players: ${e.message.split('\n')[0]}`))
		)
	);
} finally {
	await browser.close();
}

if (problems.length) {
	console.error(`✗ ${problems.length} problem(s):\n${problems.join('\n')}`);
	process.exit(1);
}
console.log(`✓ every Pile-Up game played cleanly; screenshots in ${SHOTS}/`);
