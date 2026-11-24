import { onNavigate } from '$app/navigation';
import { tick } from 'svelte';

const HOLD_MS = 700;

export const felt = $state({ code: null as string | null });

export const knownRooms = new Map<string, string>();

let release: (() => void) | null = null;

export function ready() {
	const r = release;
	release = null;
	if (r) void tick().then(r);
}

const GATED = new Set(['/', '/t/[code]']);

export function setupTransitions() {
	onNavigate((nav) => {
		if (!document.startViewTransition) return;
		if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		const to = nav.to?.route.id ?? '';
		const from = nav.from?.route.id ?? '';
		if (from === '/t/[code]') felt.code = nav.from?.params?.code ?? null;
		const gated = GATED.has(to);
		return new Promise<void>((resolve) => {
			document.startViewTransition(async () => {
				const shown = gated
					? new Promise<void>((r) => {
							release = r;
							setTimeout(r, HOLD_MS);
						})
					: null;
				resolve();
				await nav.complete;
				if (shown) await shown;
				release = null;
			});
		});
	});
}
