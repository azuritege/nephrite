export const MAX_ASSETS = 256;
export const MAX_PREFABS = 32;
export const ASSET_SIZE = 16;
export const MAX_MAP_SIZE = 64;
export const DEFAULT_MAP_WIDTH = 20;
export const DEFAULT_MAP_HEIGHT = 15;

/** A map cell that holds no image. */
export const EMPTY_CELL = -1;

const DIGITS = "0123456789ABCDEFGHIJKLMNOPQRSTUV";
const IMAGE_LENGTH = ASSET_SIZE * ASSET_SIZE;

/**
 * @typedef {{ type: "image", pixels: Uint8Array, solid: boolean }} ImageAsset
 * 16x16 palette indices, row by row. A solid image blocks movement wherever
 * it is used, by a Sprite or in a map.
 *
 * @typedef {{ prefab: number, x: number, y: number }} MapObject
 * A prefab placed at a cell. It is spawned when the scene starts.
 *
 * @typedef {{ type: "map", width: number, height: number, cells: Int16Array, objects: MapObject[] }} MapAsset
 * A grid of cells, row by row. Each cell is the slot of an image, or
 * `EMPTY_CELL`. A cell can also have a prefab placed on it.
 *
 * @typedef {ImageAsset | MapAsset} Asset
 */

/**
 * @param {Uint8Array} [pixels] 256 palette indices. Defaults to a transparent image.
 * @param {boolean} [solid]
 * @returns {ImageAsset}
 */
export function createImage(pixels = new Uint8Array(IMAGE_LENGTH), solid = false) {
	return { type: "image", pixels, solid };
}

/**
 * @param {number} [width]
 * @param {number} [height]
 * @returns {MapAsset}
 */
export function createMap(width = DEFAULT_MAP_WIDTH, height = DEFAULT_MAP_HEIGHT) {
	return { type: "map", width, height, cells: new Int16Array(width * height).fill(EMPTY_CELL), objects: [] };
}

/** @returns {asset is ImageAsset} */
export const isImage = (asset) => asset?.type === "image";

/** @returns {asset is MapAsset} */
export const isMap = (asset) => asset?.type === "map";

/**
 * Copy an asset so later edits don't change the copy.
 * @param {Asset | null | undefined} asset
 * @returns {Asset | null}
 */
export function cloneAsset(asset) {
	if (isImage(asset)) return createImage(Uint8Array.from(asset.pixels), asset.solid);
	if (isMap(asset)) {
		return { ...asset, cells: Int16Array.from(asset.cells), objects: asset.objects.map((object) => ({ ...object })) };
	}
	return null;
}

/**
 * @param {Asset | null | undefined} a
 * @param {Asset | null | undefined} b
 */
export function sameAsset(a, b) {
	if (!a || !b) return !a && !b;
	if (a.type !== b.type) return false;
	if (isImage(a)) return a.solid === b.solid && a.pixels.every((value, i) => value === b.pixels[i]);
	return (
		a.width === b.width &&
		a.height === b.height &&
		a.cells.every((value, i) => value === b.cells[i]) &&
		a.objects.length === b.objects.length &&
		a.objects.every((o, i) => o.prefab === b.objects[i].prefab && o.x === b.objects[i].x && o.y === b.objects[i].y)
	);
}

/**
 * Change a map's size, keeping the cells and objects that still fit at the top left.
 * @param {MapAsset} map Changed in place.
 * @param {number} width
 * @param {number} height
 */
export function resizeMap(map, width, height) {
	const cells = new Int16Array(width * height).fill(EMPTY_CELL);
	for (let y = 0; y < Math.min(height, map.height); y++) {
		for (let x = 0; x < Math.min(width, map.width); x++) cells[y * width + x] = map.cells[y * map.width + x];
	}
	map.width = width;
	map.height = height;
	map.cells = cells;
	map.objects = map.objects.filter((object) => object.x < width && object.y < height);
}

function imageToText(pixels) {
	let text = "";
	for (const index of pixels) text += DIGITS[index];
	return text;
}

function textToImage(text) {
	if (typeof text !== "string" || text.length !== IMAGE_LENGTH) {
		throw new Error(`An image needs ${IMAGE_LENGTH} pixels`);
	}
	const pixels = new Uint8Array(IMAGE_LENGTH);
	for (let i = 0; i < IMAGE_LENGTH; i++) {
		const index = DIGITS.indexOf(text[i].toUpperCase());
		if (index < 0) throw new Error(`"${text[i]}" is not a palette index`);
		pixels[i] = index;
	}
	return pixels;
}

/**
 * Turn an asset into plain data that can be written as JSON. An image's
 * pixels are 256 base-32 digits, the same as a text sprite.
 * @param {Asset} asset
 */
export function serializeAsset(asset) {
	if (isImage(asset)) return { type: "image", pixels: imageToText(asset.pixels), solid: asset.solid };
	return {
		type: "map",
		width: asset.width,
		height: asset.height,
		cells: Array.from(asset.cells),
		objects: asset.objects.map(({ prefab, x, y }) => ({ prefab, x, y })),
	};
}

/**
 * Rebuild an asset from data made by `serializeAsset`. Throws an Error with a
 * readable message if the data isn't a valid asset.
 * @param {unknown} data
 * @returns {Asset}
 */
export function deserializeAsset(data) {
	if (data?.type === "image") return createImage(textToImage(data.pixels), data.solid === true);
	if (data?.type === "map") {
		const { width, height, cells } = data;
		const validSize = (n) => Number.isInteger(n) && n >= 1 && n <= MAX_MAP_SIZE;
		if (!validSize(width) || !validSize(height)) {
			throw new Error(`A map must be between 1 and ${MAX_MAP_SIZE} cells wide and tall`);
		}
		if (!Array.isArray(cells) || cells.length !== width * height) throw new Error("A map has the wrong number of cells");
		if (!cells.every((cell) => Number.isInteger(cell) && cell >= EMPTY_CELL && cell < MAX_ASSETS)) {
			throw new Error("A map has a cell that is not an asset slot");
		}
		const objects = data.objects ?? [];
		const placed = (o) =>
			Number.isInteger(o?.prefab) && o.prefab >= 0 && o.prefab < MAX_PREFABS &&
			Number.isInteger(o.x) && o.x >= 0 && o.x < width &&
			Number.isInteger(o.y) && o.y >= 0 && o.y < height;
		if (!Array.isArray(objects) || !objects.every(placed)) throw new Error("A map has an object that is not on the map");
		return {
			type: "map",
			width,
			height,
			cells: Int16Array.from(cells),
			objects: objects.map(({ prefab, x, y }) => ({ prefab, x, y })),
		};
	}
	throw new Error("An asset is neither an image nor a map");
}

/**
 * Create the starting assets: 256 empty slots.
 * @returns {(Asset | null)[]}
 */
export function createAssets() {
	return Array(MAX_ASSETS).fill(null);
}
