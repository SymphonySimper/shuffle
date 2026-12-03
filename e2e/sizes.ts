import { mkdirSync } from 'node:fs';
import { chromium, type BrowserContextOptions } from 'playwright-core';
import { MIN_SCREEN } from '../src/lib/ui/table/screen.ts';
import { DEVICES } from './devices.ts';
import { open, settle, track } from './settle.ts';

const BASE = process.env.BASE_URL ?? 'http://localhost:5173';
const SHOTS = process.env.SHOTS ?? 'e2e/shots/sizes';
const executablePath = process.env.CHROMIUM ?? 'chromium';
const PAGES = (
	process.env.PAGES ??
	'/,/create,/privacy,/dev/error,/dev/loading,/dev/results,/dev/votes,/dev/table?n=6&at=flop&bets,/dev/table?n=8&at=river&spec,/dev/table?n=8&at=show,/dev/table?n=8&at=fold,/dev/table?n=4&at=fold&hidden,/dev/table?n=4&offer=you,/dev/table?n=6&offer=other,/dev/pile?n=6&at=turn,/dev/pile?n=8&at=pileup,/dev/pile?n=4&at=pick,/dev/pile?n=5&at=between&spec,/dev/peek?n=6&at=turn,/dev/peek?n=8&at=swap,/dev/peek?n=3&at=drawn,/dev/peek?n=5&at=between,/dev/peek?n=4&at=offer,/dev/peek?n=5&at=knocked&spec'
).split(',');
mkdirSync(SHOTS, { recursive: true });

const problems: string[] = [];

const browser = await chromium.launch({ executablePath, headless: true });

/** One device through every page, in its own context; all devices run at once. */
async function device(name: string, options: BrowserContextOptions) {
	const { width, height } = options.viewport!;
	const tooSmall = width < MIN_SCREEN.width || height < MIN_SCREEN.height;
	const ctx = await browser.newContext(options);
	const page = await ctx.newPage();
	track(page);
	page.on('pageerror', (e) => problems.push(`${name}: ${e.message}`));
	const check = async (path: string, shot: string) => {
		await settle(page);
		const sideways = await page.evaluate(() =>
			[document.documentElement, ...document.querySelectorAll('body *')]
				.filter((el) => {
					const x = getComputedStyle(el).overflowX;
					const scrolls = el === document.documentElement || x === 'auto' || x === 'scroll';
					return scrolls && el.scrollWidth > el.clientWidth + 1;
				})
				.map((el) => `${el.tagName.toLowerCase()}.${[...el.classList].join('.')}`)
		);
		for (const el of sideways) problems.push(`${name} ${path}: ${el} scrolls sideways`);
		const notice = await page.getByText('Not enough room').isVisible();
		if (notice !== tooSmall)
			problems.push(`${name} ${path}: "Not enough room" ${notice ? 'shown' : 'missing'}`);
		await page.screenshot({ path: `${SHOTS}/${name}--${shot}.png` });
	};
	try {
		for (const path of PAGES) {
			await open(page, BASE + path);
			await check(path, path.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'home');
		}
		if (tooSmall) return console.log(`• ${name} (too small: notice)`);
		await open(page, BASE);
		await page.getByPlaceholder('Name').fill(`Sizes ${Date.now().toString(36).slice(-4)}`);
		await page.getByRole('button', { name: 'Enter' }).click();
		await page.getByText('Local dev sign-in').waitFor({ state: 'detached', timeout: 15_000 });
		await check('/ (signed in)', 'home-signed-in');
		console.log(`• ${name}`);
	} catch (e) {
		problems.push(`${name} ${page.url()}: ${(e as Error).message.split('\n')[0]}`);
	} finally {
		await ctx.close();
	}
}

try {
	await Promise.all(Object.entries(DEVICES).map(([name, options]) => device(name, options)));
} finally {
	await browser.close();
}

if (problems.length) {
	console.error(`✗ ${problems.length} problem(s):\n${problems.join('\n')}`);
	process.exit(1);
}
console.log(
	`✓ nothing scrolls sideways; too-small screens get the notice; screenshots in ${SHOTS}/`
);
