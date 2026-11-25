// The browser's localStorage, minus its failures: private mode and blocked
// storage just forget, they don't throw.

export function readStored(key: string): string | null {
	try {
		return localStorage.getItem(key);
	} catch {
		return null;
	}
}

export function writeStored(key: string, value: string) {
	try {
		localStorage.setItem(key, value);
	} catch {
		/* forgotten next time, which is fine */
	}
}
