import type { VImageEither } from "vtf-js/dist/core/image.js";

export function getVImageDataUrl(imageOrEncoded?: VImageEither, alpha: boolean=true): string | undefined {
	if (!imageOrEncoded) return;
	if (imageOrEncoded.width === 0 || imageOrEncoded.height === 0) return;

	const image = imageOrEncoded.decode().convert(Uint8Array);
	if (!alpha) {
		for (let i=3; i<image.data.length; i+=4) {
			image.data[i] = 255;
		}
	}

	const canvas = document.createElement("canvas");
	canvas.width = image.width;
	canvas.height = image.height;

	const ctx = canvas.getContext("2d");
	if (!ctx) throw Error("Could not get 2d canvas rendering context!");

	ctx.putImageData(
		new ImageData(
			new Uint8ClampedArray(image.data.buffer),
			image.width,
			image.height,
		),
		0,
		0,
	);

	return canvas.toDataURL("image/png");
}
