import { createMap, MAX_ASSETS, MAX_MAP_SIZE, serializeAsset } from "./assets.js";
import { parseGrid, parseList } from "./ecs/parse.js";

const CAMERA_SHAKE = ["shake_strength", "shake_duration", "shake_decay", "on"];

/**
 * Convert the data of a version 2 project to version 3. In version 2 a Camera
 * shook when a signal reached it, with its shake settings on the Camera. In
 * version 3 shaking is its own Shake component, which works on any object.
 * A camera that was set up to shake gets a Shake with the same settings, and
 * since it still receives the same signals, it shakes as before.
 * @param {object} old Version 2 project data. It isn't changed.
 * @returns {object} Version 3 project data.
 */
export function migrateV2(old) {
	const data = structuredClone(old);
	const migrateEntity = ({ components }) => {
		const camera = components.Camera;
		if (!camera) return;
		const { shake_strength = 0, shake_duration = 0, shake_decay = 0, on = "" } = camera;
		const configured = shake_strength > 0 || shake_duration > 0 || on !== "";
		for (const field of CAMERA_SHAKE) delete camera[field];
		if (configured) {
			components.Shake = { on, strength: shake_strength, duration: shake_duration, decay: shake_decay };
		}
	};
	for (const scene of data.scenes ?? []) scene.entities?.forEach(migrateEntity);
	for (const prefab of data.prefabs ?? []) prefab?.data?.forEach(migrateEntity);
	data.version = 3;
	return data;
}

/**
 * Convert the data of a version 1 project to version 2. Version 1 had a
 * `Solid` component and kept a tile map's cells as text in the component.
 * Version 2 has a Solid flag on each image and keeps tile maps as assets, and
 * its assets are objects with a type.
 * @param {object} old Version 1 project data. It isn't changed.
 * @returns {object} Version 2 project data.
 */
export function migrateV1(old) {
	const data = structuredClone(old);
	const listed = data.assets ?? [];
	const assets = Array.from({ length: MAX_ASSETS }, (_, i) => {
		const asset = listed[i];
		return typeof asset === "string" ? { type: "image", pixels: asset, solid: false } : (asset ?? null);
	});

	const markSolid = (id) => {
		if (assets[id]?.type === "image") assets[id].solid = true;
	};

	const convertTileMap = (tileMap) => {
		const tiles = parseList(tileMap.tiles ?? "");
		const grid = parseGrid(tileMap.data ?? "");
		const idOf = (cell) => {
			const id = tiles.length > 0 ? tiles[cell] : cell;
			return Number.isInteger(id) && id >= 0 && id < MAX_ASSETS ? id : null;
		};
		const slot = assets.findIndex((asset) => !asset);
		if (slot < 0) return { ids: [], slot };

		const width = Math.min(MAX_MAP_SIZE, Math.max(1, ...grid.map((row) => row.length)));
		const height = Math.min(MAX_MAP_SIZE, Math.max(1, grid.length));
		const map = createMap(width, height);
		const ids = [];
		grid.slice(0, height).forEach((row, y) =>
			row.slice(0, width).forEach((cell, x) => {
				const id = cell === null ? null : idOf(cell);
				if (id === null) return;
				map.cells[y * width + x] = id;
				ids.push(id);
			}),
		);
		assets[slot] = serializeAsset(map);
		return { ids, slot };
	};

	const migrateEntity = ({ components }) => {
		const solid = "Solid" in components;
		delete components.Solid;
		const ids = [];
		if (solid && components.Sprite) ids.push(components.Sprite.id ?? 0);

		const tileMap = components.TileMap;
		if (tileMap && ("data" in tileMap || "tiles" in tileMap)) {
			const converted = convertTileMap(tileMap);
			if (converted.slot < 0) delete components.TileMap;
			else {
				components.TileMap = { id: converted.slot };
				if (solid) ids.push(...converted.ids);
			}
		}
		ids.forEach(markSolid);
	};

	for (const scene of data.scenes ?? []) scene.entities?.forEach(migrateEntity);
	for (const prefab of data.prefabs ?? []) prefab?.data?.forEach(migrateEntity);

	data.assets = assets.slice(0, assets.findLastIndex(Boolean) + 1);
	data.version = 2;
	return data;
}
