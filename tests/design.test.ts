import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const svelte = (dir: string): string[] =>
	readdirSync(dir).flatMap((f) => {
		const p = join(dir, f);
		return statSync(p).isDirectory() ? svelte(p) : f.endsWith('.svelte') ? [p] : [];
	});
const all = [...svelte('src/routes'), ...svelte('src/lib/ui')];
const isBigBrassButton = (css: string) =>
	css.includes('linear-gradient(#ffe066, #ffb21e)') &&
	/(?:^|\s)height:\s*(?:[5-9]\d|\d{3,})px/.test(css);
const markup = (f: string) =>
	readFileSync(f, 'utf8')
		.replace(/<script[\s\S]*?<\/script>/g, '')
		.replace(/<style[\s\S]*?<\/style>/g, '')
		.replace(/<!--[\s\S]*?-->/g, '');
const offenders = (test: (f: string, m: string) => string[]) =>
	all.flatMap((f) => test(f, markup(f)).map((hit) => `${f}: ${hit}`));

describe('the look', () => {
	it('every screen sits in the lounge (full-screen messages use kit/Notice)', () => {
		const bad = offenders((_, m) =>
			[...m.matchAll(/<main\b[^>]*>/g)]
				.map((t) => t[0])
				.filter((t) => !/class=["{][^>]*\blounge\b/.test(t))
		);
		expect(bad).toEqual([]);
	});

	it('nothing decorative is an emoji (use kit/Icon or a drawing; reactions are data, not markup)', () => {
		const bad = offenders((_, m) =>
			[...m.matchAll(/\p{Extended_Pictographic}/gu)].map((x) => x[0])
		);
		expect(bad).toEqual([]);
	});

	it('page and sheet widths come from layout.css (--column, --sheet), not numbers in a page', () => {
		const bad = all.flatMap((f) =>
			[...readFileSync(f, 'utf8').matchAll(/max-width:\s*(?:4[0-9]{2}|5[0-9]{2})px/g)].map(
				(m) => `${f}: ${m[0]}`
			)
		);
		expect(bad).toEqual([]);
	});

	it('styles stay in their component: no :global or !important (style a child through its props or --custom properties)', () => {
		const bad = all.flatMap((f) =>
			[
				...(readFileSync(f, 'utf8').match(/<style[\s\S]*?<\/style>/)?.[0] ?? '').matchAll(
					/:global\b|!important/g
				)
			].map((m) => `${f}: ${m[0]}`)
		);
		expect(bad).toEqual([]);
	});

	it('big buttons come from the shared btn-* styles in layout.css, not page-made copies', () => {
		const bad = all
			.filter((f) => !f.endsWith('Dock.svelte'))
			.flatMap((f) =>
				[...readFileSync(f, 'utf8').matchAll(/([^{}]+)\{([^{}]*)\}/g)]
					.filter(([, , body]) => isBigBrassButton(body!))
					.map(([, sel]) => `${f}: ${sel!.trim()}`)
			);
		expect(bad).toEqual([]);
	});
});
