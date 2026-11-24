import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { DEVICES } from './devices.ts';

const BASE = process.env.BASE_URL ?? 'http://localhost:5173';
const SHOTS = process.env.SHOTS ?? 'e2e/shots/sizes';
const executablePath = process.env.CHROMIUM ?? 'chromium';
const PAGES = (
	process.env.PAGES ??
	'/,/create,/privacy,/dev/error,/dev/loading,/dev/results,/dev/votes,/dev/table?n=6&at=flop&bets,/dev/table?n=8&at=river&spec'
).split(',');
mkdirSync(SHOTS, { recursive: true });

const problems: string[] = [];
const browser = await chromium.launch({ executablePath, headless: true });
try {
	for (const [device, options] of Object.entries(DEVICES)) {
		const ctx = await browser.newContext(options);
		const page = await ctx.newPage();
		page.on('pageerror', (e) => problems.push(`${device}: ${e.message}`));
		for (const path of PAGES) {
			await page.goto(BASE + path, { waitUntil: 'networkidle' });
			await page.waitForTimeout(1_200);
			const wide = await page.evaluate(
				() => document.documentElement.scrollWidth - document.documentElement.clientWidth
			);
			if (wide > 0) problems.push(`${device} ${path}: scrolls sideways by ${wide}px`);
			const name = path.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'home';
			await page.screenshot({ path: `${SHOTS}/${device}--${name}.png` });
		}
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
console.log(`✓ every page fits every size; screenshots in ${SHOTS}/`);
