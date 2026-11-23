/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite';
import adapter from '@sveltejs/adapter-vercel';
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
			// Vercel: prerendered pages are static; room pages get a tiny function that
			// returns the app shell (all rendering still happens in the browser).
			adapter: adapter()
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
