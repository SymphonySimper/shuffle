/** Seat anchors as percentages of the table area, with the viewer's seat at the bottom. */
const MAX = 8;
export function seatAnchor(seat: number, mySeat: number | null): { x: number; y: number } {
	const base = mySeat ?? 0;
	const slot = (seat - base + MAX) % MAX; // 0 = bottom, clockwise
	const angle = Math.PI / 2 + (slot / MAX) * Math.PI * 2;
	return { x: 50 + Math.cos(angle) * 40, y: 50 + Math.sin(angle) * 40 };
}
export const POT_ANCHOR = { x: 50, y: 62 };
export const DEALER_ANCHOR = { x: 50, y: 28 };
