// Dev only: the error screen on its own. /dev/error?status=404 (any status; 500 by default)
import { error } from '@sveltejs/kit';

export function load({ url }) {
	error(Number(url.searchParams.get('status') ?? 500), 'Dev: preview of the error screen');
}
