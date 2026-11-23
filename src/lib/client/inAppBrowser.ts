/** In-app browsers that Google blocks for sign-in. */
const MARKERS = [
	/Instagram/i,
	/FBAN|FBAV|FB_IAB/i,
	/Messenger/i,
	/\bLine\//i,
	/Snapchat/i,
	/musical_ly|BytedanceWebview|TikTok/i
];

export function detectInAppBrowser(ua: string): boolean {
	return MARKERS.some((m) => m.test(ua));
}

export const isAndroid = (ua: string) => /Android/i.test(ua);

/** Open the current page in Chrome on Android. */
export function chromeIntentUrl(url: string): string {
	const u = new URL(url);
	return `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=${u.protocol.replace(':', '')};package=com.android.chrome;end`;
}
