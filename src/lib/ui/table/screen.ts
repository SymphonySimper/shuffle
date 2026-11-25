// The table's logical stage and the smallest screen it fits. No imports, so
// the root layout and the e2e scripts (plain Node) can read it cheaply.

export const STAGE_W = 412;
export const STAGE_H = 650;

const TOP_BAR_H = 56;
const DOCK_H = 170;
const MIN_SCALE = 0.48;
/** About a phone held sideways; anything smaller gets the "Not enough room" notice. */
export const MIN_SCREEN = {
	width: 320,
	height: Math.ceil(TOP_BAR_H + DOCK_H + STAGE_H * MIN_SCALE)
};
