/**
 * The time, refreshed every `ms` while the component that asked is mounted.
 * Call it while a component initialises: `const clock = ticking(1000)`, then read `clock.now`.
 */
export function ticking(ms: number) {
	let now = $state(Date.now());
	$effect(() => {
		const id = setInterval(() => (now = Date.now()), ms);
		return () => clearInterval(id);
	});
	return {
		get now() {
			return now;
		}
	};
}
