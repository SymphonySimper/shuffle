const MIN = 60_000;
const HOUR = 60 * MIN;

const startOfDay = (t: number) => new Date(t).setHours(0, 0, 0, 0);
const daysBetween = (a: number, b: number) =>
	Math.round((startOfDay(b) - startOfDay(a)) / 86_400_000);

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

export function day(t: number, now = Date.now()): string {
	const sameYear = new Date(t).getFullYear() === new Date(now).getFullYear();
	return new Date(t).toLocaleDateString('en-GB', {
		day: 'numeric',
		month: 'short',
		...(sameYear ? {} : { year: 'numeric' })
	});
}

export function dayHeading(t: number, now = Date.now()): string {
	const days = daysBetween(t, now);
	if (days === 0) return 'Today';
	if (days === 1) return 'Yesterday';
	const weekday = new Date(t).toLocaleDateString('en-GB', { weekday: 'short' });
	return `${weekday} ${day(t, now)}`;
}

export function clock(t: number): string {
	return new Date(t)
		.toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true })
		.replace(/\s?([ap])\.?m\.?/i, ' $1m');
}
