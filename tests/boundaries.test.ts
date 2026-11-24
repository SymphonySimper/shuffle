import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const files = (dir: string): string[] =>
	readdirSync(dir).flatMap((f) => {
		const p = join(dir, f);
		return statSync(p).isDirectory() ? files(p) : /\.(ts|svelte)$/.test(f) ? [p] : [];
	});
const imports = (file: string) =>
	[
		...readFileSync(file, 'utf8').matchAll(/from\s+['"]([^'"]+)['"]|import\(['"]([^'"]+)['"]\)/g)
	].map((m) => m[1] ?? m[2]!);

/** The dev pages (src/routes/dev) run the engine locally to fake a table; they render nothing in a build. */
const isShipped = (f: string) => !f.startsWith(join('src', 'routes', 'dev'));

describe('import boundaries', () => {
	it('browser code imports rules only through rules/client.ts', () => {
		const offenders: string[] = [];
		for (const dir of ['src/routes', 'src/lib/ui', 'src/lib/client'])
			for (const f of files(dir).filter(isShipped))
				for (const i of imports(f))
					if (i.includes('rules/') && !i.endsWith('rules/client.ts')) offenders.push(`${f}: ${i}`);
		expect(offenders).toEqual([]);
	});

	it('pure rules import nothing from Convex, Svelte or the app', () => {
		const offenders: string[] = [];
		for (const f of files('src/lib/rules'))
			for (const i of imports(f))
				if (/^(convex|svelte|\$app|#convex|#lib\/(ui|client))/.test(i))
					offenders.push(`${f}: ${i}`);
		expect(offenders).toEqual([]);
	});
});
