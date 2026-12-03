// Plays real Peek games in headless Chromium, like pile.ts does for Pile-Up: a
// few tables of different sizes, every player on a different device, a seeded
// mix of moves (draws, takes, swaps, throws, every power, knocks), then a vote
// to end the game. After every move it checks what each player sees: no
// errors, nothing off screen or scrolling sideways, one player to act,
// everyone shown the same player acting, nobody else's cards on the table
// until a power brings them onto a plate or into the beam, and every screen agreeing on everyone's
// rounds won.
//   GAMES=2,4,6 ROUNDS=2 SEED=7 node e2e/peek.ts   (needs `just dev-local`)
import { mkdirSync } from 'node:fs';
import { chromium, type Locator, type Page } from 'playwright-core';
import { DEVICES } from './devices.ts';

const BASE = process.env.BASE_URL ?? 'http://localhost:5173';
const SHOTS = process.env.SHOTS ?? 'e2e/shots/peek';
const executablePath = process.env.CHROMIUM ?? 'chromium';
const ROUNDS = Number(process.env.ROUNDS ?? 2);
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
const any = async (l: Locator) => l.nth(Math.floor(rand() * (await l.count())));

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

/** What one screen shows: everyone's rounds won (no crown: none). */
const wins = (p: Player) =>
	p.page.evaluate((me) => {
		const out: Record<string, number> = {};
		const count = (el: Element | null) => Number(el?.textContent!.replace(/\D/g, '') || 0);
		for (const seat of document.querySelectorAll<HTMLElement>('.seat[aria-label]'))
			out[seat.getAttribute('aria-label')!] = count(seat.querySelector('.badge'));
		out[me] = count(document.querySelector('.bar .wins'));
		return out;
	}, p.name);

const moving = (p: Player) => p.page.locator('.flights .fly').count();

/** Every screen agrees on everyone's rounds won, once the cards in the air have landed. */
async function agree(players: Player[], when: string) {
	const landedBy = Date.now() + 15_000;
	while (Date.now() < landedBy && (await Promise.all(players.map(moving))).some((n) => n > 0))
		await players[0]!.page.waitForTimeout(200);
	const until = Date.now() + 4_000;
	for (;;) {
		await players[0]!.page.waitForTimeout(400);
		const last = Date.now() > until;
		const seen = await Promise.all(players.map(wins));
		const bad: string[] = [];
		for (const p of players) {
			const views = seen.map((s) => s[p.name]).filter((n) => n !== undefined);
			if (new Set(views).size > 1) bad.push(`screens disagree on ${p.name}'s rounds won: ${views}`);
		}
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

const stageOf = (page: Page) => page.locator('.wrap[data-stage]').getAttribute('data-stage');

/** Wait for the move's stage to show, the card in play to land, and the cards to take taps. */
async function stageNow(page: Page, was: string | null) {
	await page
		.locator(`.wrap[data-stage]:not([data-stage="${was}"])`)
		.waitFor({ state: 'attached', timeout: 4_000 })
		.catch(() => {});
	await page.waitForTimeout(700);
	return stageOf(page);
}

/** One whole turn for whoever has it; says what they did. */
async function turn(p: Player, knock: boolean): Promise<string> {
	const page = p.page;
	const bar = page.locator('.bar');
	const mine = page.locator('button.card:not([disabled])');
	const theirs = page.locator('button.pick');
	const who = page.locator('button.who:not([disabled])');
	const did: string[] = [];
	const knockBtn = bar.getByRole('button', { name: 'KNOCK' });
	if (knock && (await knockBtn.count())) {
		await knockBtn.click();
		return 'knocked';
	}
	const pile = page.getByRole('button', { name: 'Take the top of the pile' });
	if ((await pile.count()) && rand() < 0.3) {
		await pile.click();
		did.push('took');
	} else {
		await page.getByRole('button', { name: 'Draw from the deck' }).click();
		did.push('drew');
	}
	let stage = await stageNow(page, 'draw');
	for (let step = 0; step < 4; step++) {
		if (stage === 'draw' || stage === null) break;
		const throwIt = bar.getByRole('button', { name: 'THROW IT AWAY' });
		const skip = bar.getByRole('button', { name: /SKIP IT|KEEP MINE/ });
		if (stage === 'drawn' && rand() < 0.5) {
			await throwIt.click();
			did.push('threw it');
		} else if ((stage === 'drawn' || stage === 'taken') && (await mine.count())) {
			const c = await any(mine);
			did.push(`swapped in ${await c.getAttribute('aria-label')}`);
			await c.click();
		} else if (stage === 'power' || stage === 'trade') {
			if (rand() < 0.15) {
				await skip.click();
				did.push('skipped the power');
				stage = await stageNow(page, stage);
				continue;
			}
			// a power that reaches others: the plate's up with someone's four; maybe pick another
			for (let pick = 0; pick < 2 && (await who.count()) > 1 && rand() < 0.5; pick++) {
				const tab = await any(who);
				did.push(`picked ${await tab.getAttribute('aria-label')}`);
				await tab.click();
				await page.waitForTimeout(450);
			}
			if (await theirs.count()) {
				const t = await any(theirs);
				did.push(`tapped ${await t.getAttribute('aria-label')}`);
				await t.click();
				await page.waitForTimeout(250);
			}
			if ((await stageOf(page)) === stage && (await mine.count())) {
				const c = await any(mine);
				did.push(`and ${await c.getAttribute('aria-label')}`);
				await c.click();
				await page.waitForTimeout(250);
			}
			const swap = bar.getByRole('button', { name: 'SWAP', exact: true });
			if (await swap.count()) {
				await swap.click();
				did.push('swapped');
			} else if ((await stageOf(page)) === stage && (await skip.count())) {
				await skip.click();
				did.push('then skipped');
			}
		} else throw new Error(`stuck at ${stage}`);
		stage = await stageNow(page, stage);
	}
	return did.join(', ');
}

async function game(size: number) {
	const dir = `${SHOTS}/${size}-players`;
	mkdirSync(dir, { recursive: true });
	console.log(`• ${size} players: ${LINEUP.slice(0, size).join(', ')}`);
	const host = await join(`${NAMES[0]}${size}`, LINEUP[0]!, '/');
	await host.page.getByRole('link', { name: 'NEW TABLE' }).click();
	await host.page.locator('.game', { hasText: 'PEEK' }).click();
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
	let ended = 0;
	let turns = 0;
	let idleSince = Date.now();
	const deadline = Date.now() + ROUNDS * 240_000;
	while (Date.now() < deadline) {
		const now = Number(
			(await host.page
				.locator('.wrap[data-hand]')
				.getAttribute('data-hand', { timeout: 2_000 })
				.catch(() => null)) ?? round
		);
		if (now !== round) {
			if (now > ROUNDS) break;
			round = now;
			turns = 0;
			idleSince = Date.now();
			console.log(`  ${size} players: round ${round}`);
			await Promise.all(
				players.map((p) =>
					p.page
						.locator('.wrap[data-hand]:not([data-dealing])')
						.waitFor({ timeout: 15_000 })
						.catch(() => report(`${p.name}'s deal never finished`))
				)
			);
			await host.page.waitForTimeout(400);
			await Promise.all(
				players.map((p, i) =>
					p.page.screenshot({ path: `${dir}/r${round}-deal-${i}-${p.device}.png` })
				)
			);
			for (const p of players) {
				await looks(p, `round ${round} dealt`);
				const four = await p.page.locator('button.card').count();
				if (four !== 4) report(`${p.name} sees ${four} of their own cards after the deal`);
				const shown = await p.page.locator('button.pick').count();
				if (shown) report(`${p.name} sees ${shown} of someone else's cards after the deal`);
			}
			await agree(players, `round ${round} dealt`);
		}
		const on = await whoseTurn(players);
		if (on.length > 1)
			report(`round ${round}: ${on.map((p) => p.name).join(' and ')} all have the turn`);
		if (on.length === 1) {
			const actor = on[0]!;
			await turnShownToOthers(players, actor);
			const turnNo = await actor.page.locator('.wrap[data-turn]').getAttribute('data-turn');
			const knock = turns >= size * 2 && rand() < 0.35;
			const did = await turn(actor, knock).catch(
				(e: Error) => `failed: ${e.message.split('\n').slice(0, 1).join(' ')}`
			);
			console.log(`    ${actor.name}: ${did}`);
			if (did.startsWith('failed')) {
				report(`round ${round}: ${actor.name} could not move: ${did}`);
				await actor.page.screenshot({
					path: `${dir}/r${round}-failed-${turns}-${actor.device}.png`
				});
			}
			turns++;
			const passed = await actor.page
				.locator(`.wrap[data-turn]:not([data-turn="${turnNo}"])`)
				.waitFor({ state: 'attached', timeout: 8_000 })
				.then(() => true)
				.catch(() => false);
			if (!passed) report(`round ${round}: ${actor.name}'s turn did not move on after "${did}"`);
			if (turns % 4 === 0)
				await actor.page.screenshot({ path: `${dir}/r${round}-t${turns}-${actor.device}.png` });
			await looks(actor, `round ${round} after "${did}"`);
			idleSince = Date.now();
			continue;
		}
		const phase = await host.page
			.locator('.wrap[data-phase]')
			.getAttribute('data-phase', { timeout: 2_000 })
			.catch(() => null);
		if (phase === 'between' && ended < round) {
			// the round is over: everyone gets the round-end screen, every hand turned up
			ended = round;
			const shown = await Promise.all(
				players.map((p) =>
					p.page
						.locator('[data-testid="round-end"]')
						.waitFor({ timeout: 15_000 })
						.then(() => true)
						.catch(() => false)
				)
			);
			shown.forEach((ok, i) => ok || report(`${players[i]!.name} never saw round ${round} end`));
			await host.page.waitForTimeout(1_200);
			await Promise.all(
				players.map((p, i) =>
					p.page.screenshot({ path: `${dir}/r${round}-end-${i}-${p.device}.png` })
				)
			);
			for (const p of players) {
				await looks(p, `round ${round} over`);
				const rows = await p.page.locator('[data-testid="round-end"] li').count();
				if (rows !== size) report(`${p.name}: round ${round}'s end lists ${rows} of ${size}`);
			}
			await agree(players, `round ${round} scored`);
		}
		for (const p of players) {
			const next = p.page.getByRole('button', { name: 'NEXT ROUND', exact: true });
			if ((await next.count()) && rand() < 0.7)
				await next
					.first()
					.click()
					.catch(() => {});
		}
		if (Date.now() - idleSince > 40_000) {
			report(`round ${round}: nobody has had a turn for 40 seconds`);
			await Promise.all(
				players.map((p, i) => p.page.screenshot({ path: `${dir}/stuck-${i}.png` }))
			);
			break;
		}
		await host.page.waitForTimeout(300);
	}
	await agree(players, 'before the end');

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
console.log(`✓ every Peek game played cleanly; screenshots in ${SHOTS}/`);
