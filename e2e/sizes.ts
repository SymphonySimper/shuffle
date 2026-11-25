import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { MIN_SCREEN } from '../src/lib/ui/table/geometry.ts';
import { DEVICES } from './devices.ts';

const BASE = process.env.BASE_URL ?? 'http://localhost:5173';
const SHOTS = process.env.SHOTS ?? 'e2e/shots/sizes';
const executablePath = process.env.CHROMIUM ?? 'chromium';
const PAGES = (
	process.env.PAGES ??
	'/,/create,/privacy,/dev/error,/dev/loading,/dev/results,/dev/votes,/dev/table?n=6&at=flop&bets,/dev/table?n=8&at=river&spec,/dev/table?n=8&at=show,/dev/table?n=4&offer=you,/dev/table?n=6&offer=other'
).split(',');
mkdirSync(SHOTS, { recursive: true });

const problems: string[] = [];
const browser = await chromium.launch({ executablePath, headless: true });
try {
	for (const [device, options] of Object.entries(DEVICES)) {
		const { width, height } = options.viewport!;
		const tooSmall = width < MIN_SCREEN.width || height < MIN_SCREEN.height;
		const ctx = await browser.newContext(options);
		const page = await ctx.newPage();
		page.on('pageerror', (e) => problems.push(`${device}: ${e.message}`));
		const check = async (path: string, name: string) => {
			const sideways = await page.evaluate(() =>
				[document.documentElement, ...document.querySelectorAll('body *')]
					.filter((el) => {
						const x = getComputedStyle(el).overflowX;
						const scrolls = el === document.documentElement || x === 'auto' || x === 'scroll';
						return scrolls && el.scrollWidth > el.clientWidth + 1;
					})
					.map((el) => `${el.tagName.toLowerCase()}.${[...el.classList].join('.')}`)
			);
			for (const el of sideways) problems.push(`${device} ${path}: ${el} scrolls sideways`);
			const notice = await page.getByText('Not enough room').isVisible();
			if (notice !== tooSmall)
				problems.push(`${device} ${path}: "Not enough room" ${notice ? 'shown' : 'missing'}`);
			await page.screenshot({ path: `${SHOTS}/${device}--${name}.png` });
		};
		for (const path of PAGES) {
			await page.goto(BASE + path, { waitUntil: 'networkidle' });
			await page.waitForTimeout(1_200);
			await check(path, path.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'home');
		}
		if (tooSmall) {
			await ctx.close();
			console.log(`• ${device} (too small: notice)`);
			continue;
		}
		await page.goto(BASE, { waitUntil: 'networkidle' });
		await page.getByPlaceholder('Name').fill(`Sizes ${Date.now().toString(36).slice(-4)}`);
		await page.getByRole('button', { name: 'Enter' }).click();
		await page.getByText('Local dev sign-in').waitFor({ state: 'detached', timeout: 15_000 });
		await page.waitForTimeout(1_200);
		await check('/ (signed in)', 'home-signed-in');
		await ctx.close();
		console.log(`• ${device}`);
	}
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
