import type { BrowserContextOptions } from 'playwright-core';

const phone = (width: number, height: number, deviceScaleFactor = 2.75) => ({
	viewport: { width, height },
	deviceScaleFactor,
	isMobile: true,
	hasTouch: true
});

export const DEVICES: Record<string, BrowserContextOptions> = {
	'small-phone': phone(320, 568, 2),
	'older-android': phone(360, 740, 2),
	phone: phone(390, 844, 3),
	'big-phone': phone(430, 932, 3),
	'wide-phone': phone(512, 1100, 2.1),
	'phone-landscape': phone(844, 390, 3),
	tablet: phone(768, 1024, 2),
	'tablet-landscape': phone(1024, 768, 2),
	desktop: { viewport: { width: 1280, height: 800 } }
};
