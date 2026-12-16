import { ASSET_SIZE, MAX_ASSETS, isImage, isMap } from "../core/assets.js";
import { PALETTE } from "../core/graphics.js";

export const SIZE = ASSET_SIZE;
export const COLUMNS = 8;
export const ROWS = MAX_ASSETS / COLUMNS;
export const SHEET_SCALE = 2;

export const RGBA = PALETTE.map((c) => (0xff000000 | ((c & 0xff) << 16) | (c & 0xff00) | (c >> 16)) >>> 0);
export const BACKGROUND = RGBA[26];
export const EMPTY = 0xff161616;
const MAP_EMPTY = 0xff3a2a1a;
const MISSING = 0xff3030c8;
const SOLID_MARK = 0xff00a5ff;
const OBJECT_MARK = 0xff3ea600;
const CHECKER = [0xff262626, 0xff2e2e2e];

export const checker = (x, y) => CHECKER[(x + y) & 1];

/** @param {number} color `0xRRGGBB` */
export const css = (color) => `#${color.toString(16).padStart(6, "0")}`;

/**
 * Draw to a canvas by filling a buffer of 32-bit pixels.
 * @param {HTMLCanvasElement} canvas
 * @param {number} width
 * @param {number} height
 * @param {(pixels: Uint32Array) => void} fill
 */
export function drawCanvas(canvas, width, height, fill) {
	const context = canvas.getContext("2d");
	const data = context.createImageData(width, height);
	fill(new Uint32Array(data.data.buffer));
	context.putImageData(data, 0, 0);
}

/**
 * Paint a 16x16 image of palette indices into a pixel buffer.
 * @param {Uint32Array} pixels
 * @param {number} stride Pixels per row of the buffer.
 * @param {number} left
 * @param {number} top
 * @param {Uint8Array} indices
 * @param {(x: number, y: number) => number} transparent Color for index 0.
 */
export function paintImage(pixels, stride, left, top, indices, transparent) {
	for (let y = 0; y < SIZE; y++) {
		for (let x = 0; x < SIZE; x++) {
			const index = indices[y * SIZE + x];
			pixels[(top + y) * stride + left + x] = index === 0 ? transparent(x, y) : RGBA[index];
		}
	}
}

function fillSlot(pixels, stride, left, top, color) {
	for (let y = 0; y < SIZE; y++) pixels.fill(color, (top + y) * stride + left, (top + y) * stride + left + SIZE);
}

function dominantColor(image) {
	const counts = new Uint16Array(RGBA.length);
	for (const index of image.pixels) if (index !== 0) counts[index]++;
	let best = 0;
	for (let i = 1; i < counts.length; i++) if (counts[i] > counts[best]) best = i;
	return best === 0 ? MAP_EMPTY : RGBA[best];
}

/**
 * Draw a sheet of all asset slots, `COLUMNS` to a row. Images show their
 * pixels and solid images get an orange mark. With `thumbnails`, maps show a
 * miniature on a blue-gray background; without, only images are drawn.
 * @param {HTMLCanvasElement} canvas Sized `COLUMNS * 16` by `ROWS * 16`.
 * @param {(import("../core/assets.js").Asset | null)[]} assets
 * @param {boolean} thumbnails
 */
export function drawSheet(canvas, assets, thumbnails) {
	const stride = COLUMNS * SIZE;
	const dominant = new Map();
	const colorOf = (slot) => {
		if (!dominant.has(slot)) dominant.set(slot, isImage(assets[slot]) ? dominantColor(assets[slot]) : MAP_EMPTY);
		return dominant.get(slot);
	};

	drawCanvas(canvas, stride, ROWS * SIZE, (pixels) => {
		assets.forEach((asset, slot) => {
			const left = (slot % COLUMNS) * SIZE;
			const top = Math.floor(slot / COLUMNS) * SIZE;
			if (isImage(asset)) {
				paintImage(pixels, stride, left, top, asset.pixels, checker);
				if (asset.solid) {
					for (let y = SIZE - 2; y < SIZE; y++) pixels.fill(SOLID_MARK, (top + y) * stride + left, (top + y) * stride + left + 5);
				}
			} else if (isMap(asset) && thumbnails) {
				for (let y = 0; y < SIZE; y++) {
					for (let x = 0; x < SIZE; x++) {
						const cell = asset.cells[Math.floor((y * asset.height) / SIZE) * asset.width + Math.floor((x * asset.width) / SIZE)];
						pixels[(top + y) * stride + left + x] = cell >= 0 ? colorOf(cell) : MAP_EMPTY;
					}
				}
			} else {
				fillSlot(pixels, stride, left, top, EMPTY);
			}
		});
	});
}

/**
 * Draw one asset as a 16x16 thumbnail: an image's pixels on a checkerboard, a
 * map as a miniature, or a flat color for an empty or missing slot.
 * @param {HTMLCanvasElement} canvas Sized 16 by 16.
 * @param {import("../core/assets.js").Asset | null | undefined} asset
 * @param {(import("../core/assets.js").Asset | null)[]} assets
 */
export function drawThumbnail(canvas, asset, assets) {
	drawCanvas(canvas, SIZE, SIZE, (pixels) => {
		if (isImage(asset)) {
			paintImage(pixels, SIZE, 0, 0, asset.pixels, checker);
		} else if (isMap(asset)) {
			for (let y = 0; y < SIZE; y++) {
				for (let x = 0; x < SIZE; x++) {
					const cell = asset.cells[Math.floor((y * asset.height) / SIZE) * asset.width + Math.floor((x * asset.width) / SIZE)];
					pixels[y * SIZE + x] = isImage(assets[cell]) ? dominantColor(assets[cell]) : MAP_EMPTY;
				}
			}
		} else {
			pixels.fill(EMPTY);
		}
	});
}

function objectImage(prefab, assets) {
	const root = prefab?.data.find(({ components }) => !("Parent" in components)) ?? prefab?.data[0];
	const asset = root?.components.Sprite ? assets[root.components.Sprite.id ?? 0] : null;
	return isImage(asset) ? asset : null;
}

/**
 * Draw a map at 16x16 pixels per cell. Placed prefabs show the image of their
 * first Sprite inside a green outline.
 * @param {HTMLCanvasElement} canvas Sized `width * 16` by `height * 16`.
 * @param {import("../core/assets.js").MapAsset} map
 * @param {(import("../core/assets.js").Asset | null)[]} assets
 * @param {({ data: object[] } | null)[]} prefabs
 */
export function drawMap(canvas, map, assets, prefabs) {
	const stride = map.width * SIZE;
	drawCanvas(canvas, stride, map.height * SIZE, (pixels) => {
		for (let cy = 0; cy < map.height; cy++) {
			for (let cx = 0; cx < map.width; cx++) {
				const cell = map.cells[cy * map.width + cx];
				const left = cx * SIZE;
				const top = cy * SIZE;
				const image = cell >= 0 ? assets[cell] : null;
				if (isImage(image)) paintImage(pixels, stride, left, top, image.pixels, () => BACKGROUND);
				else fillSlot(pixels, stride, left, top, cell >= 0 ? MISSING : BACKGROUND);
			}
		}
		for (const { prefab, x, y } of map.objects) {
			const left = x * SIZE;
			const top = y * SIZE;
			const image = objectImage(prefabs[prefab], assets);
			if (image) {
				for (let py = 0; py < SIZE; py++) {
					for (let px = 0; px < SIZE; px++) {
						const index = image.pixels[py * SIZE + px];
						if (index !== 0) pixels[(top + py) * stride + left + px] = RGBA[index];
					}
				}
			} else {
				for (let py = 5; py < 11; py++) pixels.fill(OBJECT_MARK, (top + py) * stride + left + 5, (top + py) * stride + left + 11);
			}
			for (let i = 0; i < SIZE; i++) {
				pixels[top * stride + left + i] = OBJECT_MARK;
				pixels[(top + SIZE - 1) * stride + left + i] = OBJECT_MARK;
				pixels[(top + i) * stride + left] = OBJECT_MARK;
				pixels[(top + i) * stride + left + SIZE - 1] = OBJECT_MARK;
			}
		}
	});
}

export const clamp = (value, max) => Math.max(0, Math.min(max - 1, value));

/**
 * Call `plot(x, y)` for the cells of a rectangle between two corners.
 * @param {(x: number, y: number) => void} plot
 */
export function rectangle(plot, x0, y0, x1, y1, filled) {
	const [left, right] = [Math.min(x0, x1), Math.max(x0, x1)];
	const [top, bottom] = [Math.min(y0, y1), Math.max(y0, y1)];
	for (let y = top; y <= bottom; y++) {
		for (let x = left; x <= right; x++) {
			if (filled || x === left || x === right || y === top || y === bottom) plot(x, y);
		}
	}
}

/**
 * Call `plot(x, y)` for the cells of an ellipse that fits the box between two
 * corners.
 * @param {(x: number, y: number) => void} plot
 */
export function ellipse(plot, x0, y0, x1, y1, filled) {
	const [left, right] = [Math.min(x0, x1), Math.max(x0, x1)];
	const [top, bottom] = [Math.min(y0, y1), Math.max(y0, y1)];
	const centerX = (left + right + 1) / 2;
	const centerY = (top + bottom + 1) / 2;
	const radiusX = (right - left + 1) / 2;
	const radiusY = (bottom - top + 1) / 2;
	const inside = (x, y) => ((x + 0.5 - centerX) / radiusX) ** 2 + ((y + 0.5 - centerY) / radiusY) ** 2 <= 1;
	for (let y = top; y <= bottom; y++) {
		for (let x = left; x <= right; x++) {
			if (!inside(x, y)) continue;
			if (filled || !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1)) plot(x, y);
		}
	}
}

/**
 * Call `plot(x, y)` for each cell on a line, including both ends.
 * @param {(x: number, y: number) => void} plot
 */
export function line(x0, y0, x1, y1, plot) {
	const dx = Math.abs(x1 - x0);
	const dy = -Math.abs(y1 - y0);
	const sx = x0 < x1 ? 1 : -1;
	const sy = y0 < y1 ? 1 : -1;
	let error = dx + dy;
	for (;;) {
		plot(x0, y0);
		if (x0 === x1 && y0 === y1) return;
		const doubled = 2 * error;
		if (doubled >= dy) {
			error += dy;
			x0 += sx;
		}
		if (doubled <= dx) {
			error += dx;
			y0 += sy;
		}
	}
}

/**
 * Replace the connected cells that match the one at (x, y) with `value`.
 * @param {ArrayLike<number> & { [i: number]: number }} cells
 */
export function floodFill(cells, width, height, x, y, value) {
	const target = cells[y * width + x];
	if (target === value) return;
	const stack = [[x, y]];
	while (stack.length > 0) {
		const [cx, cy] = stack.pop();
		if (cx < 0 || cy < 0 || cx >= width || cy >= height || cells[cy * width + cx] !== target) continue;
		cells[cy * width + cx] = value;
		stack.push([cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]);
	}
}
