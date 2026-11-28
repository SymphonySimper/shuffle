// Plays real games in headless Chromium: a few tables of different sizes,
// every player on a different device, a seeded mix of moves, then a vote to
// end the game. After every move it checks what each player sees: no errors,
// nothing off screen or scrolling sideways, one player to act, and every
// screen agreeing on every stack.
//   GAMES=2,4,6 HANDS=3 SEED=7 node e2e/games.ts   (needs `just dev-local`)
//   PREFLOP=1 turns off Start at the flop (on by default): betting before the flop too
import { mkdirSync } from 'node:fs';
import { chromium, type Page } from 'playwright-core';
import { DEVICES } from './devices.ts';

const BASE = process.env.BASE_URL ?? 'http://localhost:5173';
const SHOTS = process.env.SHOTS ?? 'e2e/shots/games';
const executablePath = process.env.CHROMIUM ?? 'chromium';
const HANDS = Number(process.env.HANDS ?? 3);
const SIZES = (process.env.GAMES ?? '2,4,6').split(',').map(Number);
const PREFLOP = !!process.env.PREFLOP;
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
	const found = await p.page.evaluate(async () => {
		// a sheet that is still sliding up starts below the screen: let it land first
		await Promise.all(
			[...document.querySelectorAll('.sheetwrap, .sheet')]
				.flatMap((el) => el.getAnimations())
				.map((a) => a.finished.catch(() => {}))
		);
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
			'.dock .row1',
			'.sheetwrap:not([data-closing]) .betsheet',
			'.seat .tile',
			'.mine',
			'[data-testid=showdown] .bar'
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
			const m = /^(.*) (?:has|have) (\d+)$/.exec(label);
			if (!m) {
				shown.push(`a stack reads "${label}"`);
				continue;
			}
			const who = m[1] === 'You' ? me : m[1]!;
			out[who] = Number(m[2]);
			if (el.textContent!.trim() !== m[2])
				shown.push(`${who} shows ${el.textContent!.trim()}, holds ${m[2]}`);
		}
		return { out, shown };
	}, p.name);
}

/** Every screen shows every stack the same, once the chips in the air have landed (3 s at most). */
async function agree(players: Player[], when: string) {
	const until = Date.now() + 3_000;
	for (;;) {
		await players[0]!.page.waitForTimeout(250);
		const last = Date.now() > until;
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
		if (last) {
			for (const b of bad) report(`${when}: ${b}`);
			return {};
		}
	}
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
		const zone = page.getByRole('button', { name: 'Hold to see your cards' });
		const box = await step('find my cards', async () => (await zone.boundingBox())!);
		const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
		await page.mouse.move(x, y);
		await page.mouse.down();
		for (let i = 1; i <= 6; i++) await page.mouse.move(x, y - i * 25);
		await page.mouse.up();
		const sure = page.getByRole('group', { name: 'FOLD YOUR HAND?' });
		await step('confirm the fold', () => sure.getByRole('button', { name: 'FOLD' }).click());
		return 'fold (flicked the cards)';
	}
	if (roll < 0.5 && (await raise.isEnabled())) {
		const sheet = page.locator('.betsheet');
		const send = sheet.locator('button.send');
		await step(`open the bet sheet (${await text(raise)})`, () => raise.click());
		await step('see the bet sheet', () => sheet.waitFor());
		let how: string;
		if (roll < 0.34) {
			const preset = pickOne(['MIN', 'MIN', '½ POT', 'POT', rand() < 0.3 ? 'ALL IN' : 'MIN']);
			await step(`pick ${preset}`, () =>
				sheet
					.locator('.presets button')
					.filter({ hasText: new RegExp(`^${preset}`) })
					.click()
			);
			how = preset;
		} else {
			const added: string[] = [];
			for (let i = 0; i < 1 + Math.floor(rand() * 3); i++) {
				const chips = sheet.locator('button.add:not(:disabled)');
				const n = await chips.count();
				if (!n) break;
				const c = chips.nth(Math.floor(rand() * n));
				const d = (await c.getAttribute('aria-label'))!.replace('Add a ', '');
				await step(`add a ${d}`, () => c.click());
				added.push(d);
			}
			how = added.join('+') || 'nothing';
		}
		if (!(await send.isEnabled())) {
			console.log(`    ${p.name} built ${how} (${await text(send)}), went back`);
			await step('go back', () => sheet.getByRole('button', { name: 'BACK' }).click());
			await sheet.waitFor({ state: 'detached' });
		} else {
			const label = await text(send);
			await step(`send ${label}`, () => send.click());
			return `${label} (${how})`;
		}
	}
	const label = await text(call);
	await step(`press ${label}`, () => call.click());
	return label;
}

/** Players who let Telly's offer run out: they sit out until they tap I'M BACK. */
const letGo = new Set<Player>();

async function answerOffers(players: Player[]) {
	// broke before a hand: Telly's offer opens the borrow sheet by itself (BORROW in the dock
	// reopens it). Answer every offer before anything else, while the deal waits.
	for (const p of players) {
		const sheet = p.page.locator('.sheetwrap:not([data-closing]) .betsheet.loan');
		const back = p.page.locator('.dock .row1 button', { hasText: "I'M BACK" });
		if (letGo.has(p) && !(await sheet.count())) {
			if (await back.isVisible().catch(() => false)) {
				letGo.delete(p);
				console.log(`    ${p.name}: the offer ran out, sat out; I'M BACK`);
				await back.click().catch(() => {});
			}
			continue;
		}
		const inDock = p.page.locator('.dock .row1 button', { hasText: /^BORROW/ });
		if (!(await sheet.count()) && (await inDock.count()) && (await inDock.isEnabled()))
			await inDock.click().catch(() => {});
		if (!(await sheet.count())) continue;
		// one driver, many pages: with the deal about to happen, a TAKE would land after it
		// (LOAN_NOT_ALLOWED), so let it run out the way a slow player would
		const left = await sheet
			.locator('.clock i')
			.evaluate((el) => {
				const a = el.getAnimations()[0];
				return a ? Number(a.effect!.getTiming().duration) - Number(a.currentTime) : Infinity;
			})
			.catch(() => Infinity);
		if (left < 2_000) {
			letGo.add(p);
			continue;
		}
		const how = pickOne(['½', 'MAX', '¼']);
		const label = await sheet
			.locator('.presets button')
			.filter({ hasText: new RegExp(`^${how}`) })
			.click({ timeout: 3_000 })
			.then(() => sheet.locator('button.send').innerText())
			.then(async (l) => (await sheet.locator('button.send').click({ timeout: 3_000 }), l))
			.catch(() => null);
		if (label) {
			console.log(`    ${p.name}: ${label.replace(/\s+/g, ' ')} (${how})`);
			// gone before anyone looks again, or the next pass finds it mid-close
			await sheet.waitFor({ state: 'detached', timeout: 5_000 }).catch(() => {});
			// the deal is next: the showdown must not flash back up in between
			for (let i = 0; i < 15; i++) {
				if (await p.page.getByTestId('showdown').count())
					report(`${p.name}: the showdown came back after taking the loan`);
				await p.page.waitForTimeout(100);
			}
			continue;
		}
		if (await back.isVisible().catch(() => false)) {
			// the offer ran out first (one driver, many pages): that sits you out, as it should
			console.log(`    ${p.name}: the offer ran out, sat out; I'M BACK`);
			await back.click().catch(() => {});
			continue;
		}
		await p.page.screenshot({ path: `${SHOTS}/failed-borrow-${p.device}-${Date.now()}.png` });
		report(`${p.name} could not borrow from the sheet`);
	}
}

async function betweenHands(players: Player[]) {
	await answerOffers(players);
	for (const p of players) {
		const hush = p.page.getByRole('button', { name: 'NEXT HAND', exact: true });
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
	if (PREFLOP) await host.page.getByText('Start at the flop').click();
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
			// "stuck" means nobody moves during play, not the break between hands
			idleSince = Date.now();
			console.log(`  ${size} players: hand ${hand}`);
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
			// the chips you threw from the bet sheet go with the bet, or come back
			await actor.page
				.waitForFunction(
					() =>
						document.querySelector<HTMLElement>('.wrap')?.dataset.thrown === '0' ||
						!!document.querySelector('.dock .me.turn'),
					null,
					{ timeout: 1_500, polling: 50 }
				)
				.catch(() => {});
			const stray = Number(
				(await actor.page.locator('.wrap[data-thrown]').getAttribute('data-thrown')) ?? 0
			);
			if (stray && !(await actor.page.locator('.dock .me.turn').count()))
				report(`hand ${hand}: ${actor.name} has ${stray} thrown chip(s) left after "${did}"`);
			if (moves % 4 === 0)
				await actor.page.screenshot({ path: `${dir}/h${hand}-m${moves}-${actor.device}.png` });
			await looks(actor, `hand ${hand} after "${did}"`);
			idleSince = Date.now();
			continue;
		}
		await answerOffers(players);
		const showdown = await host.page
			.locator('[data-testid=showdown]')
			.isVisible()
			.catch(() => false);
		if (showdown) {
			idleSince = Date.now();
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
		const nets = await p.page.locator('.list .net').allInnerTexts();
		const sum = nets.reduce((a, t) => a + Number(t.trim()), 0);
		if (nets.length && sum !== 0)
			report(`${p.name}: results add up to ${sum}, not 0 (${nets.join(' ')})`);
		await looks(p, 'results');
	}
	for (const p of players) await p.page.context().close();
}

// the tables are separate games, so they all play at once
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
console.log(`✓ every game played cleanly; screenshots in ${SHOTS}/`);
