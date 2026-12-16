import { registerComponents } from "./ecs/components.js";
import { World } from "./ecs/index.js";
import { instantiate, serialize } from "./ecs/scene.js";
import { MAX_ASSETS, MAX_PREFABS, createAssets, deserializeAsset, serializeAsset } from "./assets.js";
import { PALETTE } from "./graphics.js";
import { migrateV1, migrateV2 } from "./migrate.js";
import { DEFAULT_COLOR, createTransitions, parseTransition } from "./transitions.js";
import { unzip, zip } from "./zip.js";

export const MAX_SCENES = 64;
export { MAX_PREFABS };

const ENTITY_CAPACITY = 256;

const FORMAT_VERSION = 3;
const STORAGE_KEY = "nephrite.project";
const GAME_FILE = "game.json";

/**
 * Create an empty scene: a world with the built-in components registered,
 * plus the editor's names for its entities.
 */
export function createScene() {
	const world = new World(ENTITY_CAPACITY);
	const components = registerComponents(world);
	return { world, ...components, names: new Map(), transition: createTransitions(), background: DEFAULT_COLOR };
}

/**
 * Create a project with one empty scene.
 * @returns {{ scenes: ReturnType<typeof createScene>[], active: number, prefabs: (object | null)[], assets: (import("./assets.js").Asset | null)[] }}
 */
export function createProject() {
	return { scenes: [createScene()], active: 0, prefabs: [], assets: createAssets() };
}

function serializeScene(scene) {
	const ids = [...scene.world.query([])].sort((a, b) => a - b);
	return {
		entities: serialize(scene.world, ids).map((entity) => ({
			...entity,
			name: scene.names.get(entity.id) ?? null,
		})),
		transition: { out: { ...scene.transition.out }, in: { ...scene.transition.in } },
		background: scene.background,
	};
}

function deserializeScene(data) {
	if (!Array.isArray(data?.entities)) throw new Error("A scene has no entity list");
	const scene = createScene();
	const entities = data.entities.map(({ id, components }) => {
		if (!Number.isInteger(id) || typeof components !== "object" || components === null) {
			throw new Error("An entity is malformed");
		}
		for (const [name, values] of Object.entries(components)) {
			if (typeof values !== "object" || values === null) throw new Error(`Component "${name}" is malformed`);
			for (const value of Object.values(values)) {
				if (typeof value !== "number" && typeof value !== "string") {
					throw new Error(`Component "${name}" has a value that is not a number or text`);
				}
			}
		}
		return { id, components };
	});

	const { map } = instantiate(scene.world, entities);
	for (const { id, name } of data.entities) {
		scene.names.set(map.get(id), typeof name === "string" && name !== "" ? name : `Entity ${map.get(id)}`);
	}
	if (data.background !== undefined) {
		if (!Number.isInteger(data.background) || data.background < 0 || data.background >= PALETTE.length) {
			throw new Error(`A scene background must be a palette index from 0 to ${PALETTE.length - 1}`);
		}
		scene.background = data.background;
	}
	if (data.transition !== undefined) {
		scene.transition = { out: parseTransition(data.transition?.out), in: parseTransition(data.transition?.in) };
	}
	return scene;
}

function checkPrefab(prefab) {
	if (prefab === null) return null;
	if (typeof prefab?.name !== "string" || !Array.isArray(prefab.data) || !Array.isArray(prefab.names)) {
		throw new Error("A prefab is malformed");
	}
	return prefab;
}

/**
 * Turn a project into plain data that can be written as JSON.
 * @param {ReturnType<typeof createProject>} project
 */
export function serializeProject({ scenes, active, prefabs, assets }) {
	return {
		version: FORMAT_VERSION,
		active,
		scenes: scenes.map(serializeScene),
		prefabs,
		assets: assets.slice(0, assets.findLastIndex(Boolean) + 1).map((asset) => (asset ? serializeAsset(asset) : null)),
	};
}

function deserializeAssets(data) {
	if (data === undefined) return createAssets();
	if (!Array.isArray(data) || data.length > MAX_ASSETS) {
		throw new Error(`A project can have at most ${MAX_ASSETS} assets`);
	}
	return Array.from({ length: MAX_ASSETS }, (_, i) => (data[i] ? deserializeAsset(data[i]) : null));
}

/**
 * Rebuild a project from data made by `serializeProject`. Throws an Error
 * with a readable message if the data isn't a valid project.
 * @param {unknown} data
 * @returns {ReturnType<typeof createProject>}
 */
export function deserializeProject(data) {
	if (data?.version === 1) data = migrateV1(data);
	if (data?.version === 2) data = migrateV2(data);
	if (data?.version !== FORMAT_VERSION) throw new Error("This project was made by a different version");
	if (!Array.isArray(data.scenes) || data.scenes.length === 0 || data.scenes.length > MAX_SCENES) {
		throw new Error(`A project needs between 1 and ${MAX_SCENES} scenes`);
	}
	if (!Array.isArray(data.prefabs) || data.prefabs.length > MAX_PREFABS) {
		throw new Error(`A project can have at most ${MAX_PREFABS} prefabs`);
	}
	const scenes = data.scenes.map(deserializeScene);
	const prefabs = data.prefabs.map(checkPrefab);
	const active = Number.isInteger(data.active) && data.active >= 0 && data.active < scenes.length ? data.active : 0;
	return { scenes, active, prefabs, assets: deserializeAssets(data.assets) };
}

/**
 * Save a project to the browser's local storage. Returns false if it couldn't
 * be saved, such as when the storage is full.
 * @param {ReturnType<typeof createProject>} project
 * @returns {boolean}
 */
export function saveToStorage(project) {
	try {
		localStorage.setItem(STORAGE_KEY, JSON.stringify(serializeProject(project)));
		return true;
	} catch {
		return false;
	}
}

/**
 * Load the project saved in local storage, or null if there is none or it
 * can't be read.
 * @returns {ReturnType<typeof createProject> | null}
 */
export function loadFromStorage() {
	try {
		const text = localStorage.getItem(STORAGE_KEY);
		return text === null ? null : deserializeProject(JSON.parse(text));
	} catch {
		return null;
	}
}

/**
 * Write a project as a .neph file: a zip archive holding `game.json`.
 * @param {ReturnType<typeof createProject>} project
 * @returns {Promise<Uint8Array>}
 */
export function exportNeph(project) {
	const json = JSON.stringify(serializeProject(project));
	return zip([{ name: GAME_FILE, data: new TextEncoder().encode(json) }]);
}

/**
 * Read a project from the contents of a .neph file.
 * @param {ArrayBuffer} buffer
 * @returns {Promise<ReturnType<typeof createProject>>}
 */
export async function importNeph(buffer) {
	const files = await unzip(buffer);
	const game = files.get(GAME_FILE);
	if (!game) throw new Error(`There is no ${GAME_FILE} in this file`);
	let data;
	try {
		data = JSON.parse(new TextDecoder().decode(game));
	} catch {
		throw new Error(`${GAME_FILE} is not valid JSON`);
	}
	return deserializeProject(data);
}
