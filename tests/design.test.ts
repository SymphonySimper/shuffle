/**
 * Guards the look (see "Look" in docs/designs/shuffle.md), so a screen can't be
 * left behind in an older style. Each rule names the shared piece to use instead.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { compile } from 'tailwindcss';
import { describe, expect, it } from 'vitest';

const svelte = (dir: string): string[] =>
	readdirSync(dir).flatMap((f) => {
		const p = join(dir, f);
		return statSync(p).isDirectory() ? svelte(p) : f.endsWith('.svelte') ? [p] : [];
	});
const all = [...svelte('src/routes'), ...svelte('src/lib/ui')];
/** What a file draws: no script, style or comments. */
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
				// .bleed is the room's lobby, which sits inside the room's own lounge
				.filter((t) => !/class=["{][^>]*\b(lounge|bleed)\b/.test(t))
		);
		expect(bad).toEqual([]);
	});

	it('no leftovers of the first, plain style (old theme colours, font-display, panel)', () => {
		const bad = offenders((_, m) =>
			[
				...m.matchAll(
					/\b(font-display|(?:text|bg|border|from|to)-(?:lamp|ink|cherry|brass|felt|wood|smoke)(?:\/\d+)?)\b|class="[^"]*\bpanel\b[^"]*"/g
				)
			].map((x) => x[0])
		);
		expect(bad).toEqual([]);
	});

	it('nothing decorative is an emoji (use kit/Icon or a drawing; reactions are data, not markup)', () => {
		const bad = offenders((_, m) =>
			[...m.matchAll(/\p{Extended_Pictographic}/gu)].map((x) => x[0])
		);
		expect(bad).toEqual([]);
	});

	it('big buttons come from the shared btn-* styles in layout.css, not page-made copies', () => {
		// a page-made big button: one CSS rule with the brass gradient and a height of 50px or more
		const bad = all
			.filter((f) => !f.endsWith('Dock.svelte')) // the action bar's call/raise: two-line, sized by the bar
			.flatMap((f) =>
				[...readFileSync(f, 'utf8').matchAll(/([^{}]+)\{([^{}]*)\}/g)]
					.filter(
						([, , body]) =>
							body!.includes('linear-gradient(#ffe066, #ffb21e)') &&
							/(?:^|\s)height:\s*(?:[5-9]\d|\d{3,})px/.test(body!)
					)
					.map(([, sel]) => `${f}: ${sel!.trim()}`)
			);
		expect(bad).toEqual([]);
	});

	it("a component's own class names are not Tailwind utilities (they would mix in its styles)", async () => {
		// e.g. a timer called .ring picked up Tailwind's ring and grew a white square
		const own = new Map<string, string[]>();
		for (const f of all) {
			const style = readFileSync(f, 'utf8').match(/<style[\s\S]*?<\/style>/)?.[0] ?? '';
			for (const [, name] of style.matchAll(/\.(-?[a-z][\w-]*)/g))
				own.set(name!, [...(own.get(name!) ?? []), f]);
		}
		const require = createRequire(import.meta.url);
		const tw = await compile('@import "tailwindcss";', {
			base: process.cwd(),
			loadStylesheet: async (id, base) => {
				const path = id.startsWith('.')
					? resolve(base, id)
					: require.resolve(id === 'tailwindcss' ? 'tailwindcss/index.css' : id);
				return { path, base: dirname(path), content: readFileSync(path, 'utf8') };
			}
		});
		const css = tw.build([...own.keys()]);
		const bad = [...own]
			.filter(([name]) => new RegExp(`\\.${name}\\s*\\{`).test(css))
			.map(([name, files]) => `.${name} in ${[...new Set(files)].join(', ')}`);
		expect(bad).toEqual([]);
	});
});
