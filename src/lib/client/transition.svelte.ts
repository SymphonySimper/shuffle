/**
 * Smooth page changes between home and a table. The old screen stays up
 * while the next one loads its data (capped, so a slow network never feels
 * stuck), then the two crossfade and the clicked table's felt morphs into
 * the lobby's code felt (and back). Uses the View Transitions API; browsers
 * without it just navigate.
 */
import { onNavigate } from '$app/navigation';
import { tick } from 'svelte';

/** Longest we hold the old screen while the new one loads. */
const HOLD_MS = 700;

/** The table whose felt morphs: the one just opened, or just left. */
export const felt = $state({ code: null as string | null });

/** Room ids we already know from the home screen, so a table loads without a join round trip. */
export const knownRooms = new Map<string, string>();

let release: (() => void) | null = null;

/** A page calls this once its real content is on screen. */
export function ready() {
	const r = release;
	release = null;
	if (r) void tick().then(r);
}

/** Pages that wait for their data before the transition shows them. */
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
