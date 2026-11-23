export const toasts = $state<{ id: number; text: string }[]>([]);
let next = 1;
export function toast(text: string, ms = 3_000) {
	const id = next++;
	toasts.push({ id, text });
	setTimeout(() => {
		const i = toasts.findIndex((t) => t.id === id);
		if (i >= 0) toasts.splice(i, 1);
	}, ms);
}
