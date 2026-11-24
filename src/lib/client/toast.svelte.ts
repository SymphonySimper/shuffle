/**
 * One notice at a time. Showing the same text again restarts its timer
 * instead of stacking a copy; a different text replaces it.
 */
export type ToastKind = 'info' | 'error';
export const toasts = $state<{ id: number; text: string; kind: ToastKind }[]>([]);
let next = 1;
let timer: ReturnType<typeof setTimeout> | undefined;

export function toast(
	text: string,
	{ kind = 'error', ms = 2_600 }: { kind?: ToastKind; ms?: number } = {}
) {
	const same = toasts[0]?.text === text;
	if (!same) toasts.splice(0, toasts.length, { id: next++, text, kind });
	clearTimeout(timer);
	timer = setTimeout(() => toasts.splice(0, toasts.length), ms);
}
