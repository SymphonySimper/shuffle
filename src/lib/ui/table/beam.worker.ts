import { paint, type Scene } from './beams';

let ctx: OffscreenCanvasRenderingContext2D | null = null;
let k = 1;

self.onmessage = ({ data: m }: MessageEvent) => {
	if (m.canvas) ctx = (m.canvas as OffscreenCanvas).getContext('2d');
	if (!ctx) return;
	if (m.k) {
		ctx.canvas.width = m.w;
		ctx.canvas.height = m.h;
		k = m.k;
	}
	if ('scene' in m) {
		ctx.setTransform(1, 0, 0, 1, 0, 0);
		ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
		if (!m.scene) return;
		ctx.setTransform(k, 0, 0, k, 0, 0);
		paint(ctx, m.scene as Scene);
	}
};
