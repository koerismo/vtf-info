import type { Vector2Like } from 'three';
import { ceil4, getMipSize } from 'vtf-js/utils';

export class BBox {
	constructor(
		public x: number,
		public y: number,
		public w: number,
		public h: number,
	) {}

	getCenter(): Vector2Like {
		return {
			x: this.x + this.w * 0.5,
			y: this.y + this.h * 0.5,
		}
	}
}

export function bbox(x: number, y: number, w: number, h: number): BBox {
	return new BBox(x, y, w, h);
}

export function getMipLayout(
	width: number,
	height: number,
	mips: number,
	spacerMax = 4,
): BBox[] {
	let accumHeight = 0.0;
	for (let i = 1; i < mips; i++) {
		accumHeight += getMipSize(width, height, i)[1];
	}

	const spacerLimit = (height - accumHeight) / (mips - 1);
	const spacer = Math.min(spacerLimit, spacerMax);

	const out = new Array<BBox>(mips);
	out[0] = bbox(0, 0, width, height);

	let lastX = width + spacer;
	let lastY = 0;

	for (let i = 1; i < mips; i++) {
		const [w, h] = getMipSize(i, width, height);
		out[i] = bbox(lastX, lastY, w, h);
		lastY += h + spacer;
	}

	return out;
}
