/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite';
import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	plugins: [
		tailwindcss(),
		sveltekit({
			compilerOptions: {
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			// Static single-page app: every route renders in the browser.
			adapter: adapter({ fallback: 'index.html' })
		})
	],
	test: {
		projects: [
			{
				extends: true,
				test: {
					name: 'rules',
					environment: 'node',
					include: ['src/lib/**/*.test.ts', 'tests/**/*.test.ts']
				}
			},
			{
				extends: true,
				test: {
					name: 'convex',
					environment: 'edge-runtime',
					include: ['src/convex/**/*.test.ts'],
					server: { deps: { inline: ['convex-test'] } }
				}
			}
		],
		coverage: {
			provider: 'v8',
			include: ['src/lib/rules/**/*.ts'],
			exclude: ['**/*.test.ts'],
			thresholds: { branches: 90 }
		}
	}
});
