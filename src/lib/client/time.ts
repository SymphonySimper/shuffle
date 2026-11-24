const MIN = 60_000;
const HOUR = 60 * MIN;

const startOfDay = (t: number) => new Date(t).setHours(0, 0, 0, 0);
const daysBetween = (a: number, b: number) =>
	Math.round((startOfDay(b) - startOfDay(a)) / 86_400_000);

/** When something happened, roughly: "Just now", "12m ago", "3h ago", "Yesterday", "Mon", "12 Nov". */
export function ago(t: number, now = Date.now()): string {
	const d = now - t;
	if (d < MIN) return 'Just now';
	if (d < HOUR) return `${Math.floor(d / MIN)}m ago`;
	const days = daysBetween(t, now);
	if (days === 0) return `${Math.floor(d / HOUR)}h ago`;
	if (days === 1) return 'Yesterday';
	if (days < 7) return new Date(t).toLocaleDateString('en-GB', { weekday: 'short' });
	return day(t, now);
}

/** "12 Nov", with the year only when it is not this one. */
export function day(t: number, now = Date.now()): string {
	const sameYear = new Date(t).getFullYear() === new Date(now).getFullYear();
	return new Date(t).toLocaleDateString('en-GB', {
		day: 'numeric',
		month: 'short',
		...(sameYear ? {} : { year: 'numeric' })
	});
}

/** A heading for a day's games: "Today", "Yesterday", "Mon 23 Nov". */
export function dayHeading(t: number, now = Date.now()): string {
	const days = daysBetween(t, now);
	if (days === 0) return 'Today';
	if (days === 1) return 'Yesterday';
	const weekday = new Date(t).toLocaleDateString('en-GB', { weekday: 'short' });
	return `${weekday} ${day(t, now)}`;
}

/** "9:41 pm" */
export function clock(t: number): string {
	return new Date(t)
		.toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true })
		.replace(/\s?([ap])\.?m\.?/i, ' $1m');
}
