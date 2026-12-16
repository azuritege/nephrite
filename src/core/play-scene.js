import { isMap } from "./assets.js";
import { registerBehaviors } from "./ecs/behaviors/index.js";
import { registerComponents } from "./ecs/components.js";
import { worldPosition } from "./ecs/hierarchy.js";
import { World } from "./ecs/index.js";
import { cloneEntities, instantiate } from "./ecs/scene.js";
import { registerSystems } from "./ecs/systems.js";
import { SIZE } from "./ecs/behaviors/constants.js";

/**
 * Spawn the prefabs an editor map places on its cells. Each lands at its cell,
 * relative to the TileMap object.
 */
function placeMapObjects({ world, c }, { assets, prefabs, log }) {
	for (const id of Array.from(world.query(["Transform", "TileMap"]))) {
		const map = assets[c.TileMap.id[id]];
		if (!isMap(map)) continue;
		const [x0, y0] = worldPosition(world, c, id);
		for (const { prefab, x, y } of map.objects) {
			const data = prefabs[prefab]?.data;
			if (!data) {
				log.push(`map: prefab ${prefab} does not exist`);
				continue;
			}
			try {
				for (const root of instantiate(world, data).roots) {
					if (!world.hasComponent(root, "Transform")) world.addComponent(root, "Transform");
					c.Transform.x[root] = x0 + x * SIZE;
					c.Transform.y[root] = y0 + y * SIZE;
				}
			} catch (error) {
				if (!(error instanceof RangeError)) throw error;
				log.push("map: the scene is full, so some objects were not placed");
				return;
			}
		}
	}
}

/** Put each object that has reached a checkpoint back on it. Objects are found by tag, or by `#id`. */
function moveToCheckpoints({ world, c }, checkpoints) {
	for (const [who, spot] of checkpoints) {
		const ids = who.startsWith("#")
			? [Number(who.slice(1))].filter((id) => world.isAlive(id) && world.hasComponent(id, "Transform"))
			: Array.from(world.query(["Transform", "Tag"])).filter((id) => c.Tag.name[id] === who);
		for (const id of ids) {
			const parent = world.hasComponent(id, "Parent") ? c.Parent.id[id] : 0;
			const offset =
				parent && world.hasComponent(parent, "Transform") ? [c.Transform.x[parent], c.Transform.y[parent]] : [0, 0];
			c.Transform.x[id] = spot.x - offset[0];
			c.Transform.y[id] = spot.y - offset[1];
		}
	}
}

/**
 * Build a playable copy of an editor scene: a fresh world holding the same
 * entities, with the behaviors and drawing systems registered, map objects
 * placed, and (when restarting) objects moved to their checkpoints.
 * @param {object} options
 * @param {{ world: World }} options.source The editor's scene. It is never changed.
 * @param {object} options.shared What lasts across scenes: gfx, textures, assets, prefabs, input, audio, checkpoints, log.
 * @param {(scene: number) => void} options.goTo Called when a Goal is reached.
 * @param {(delay: number) => void} options.restart Called when an object dies and the scene should restart.
 * @param {boolean} options.restarting Whether this load is a restart after dying.
 * @returns {{ world: World, c: ReturnType<typeof registerComponents>, ctx: object }}
 */
export function loadScene({ source, shared, goTo, restart, restarting }) {
	const world = new World(source.world.capacity);
	const c = registerComponents(world);
	cloneEntities(source.world, world);

	const ctx = {
		world,
		c,
		gfx: shared.gfx,
		textures: shared.textures,
		assets: shared.assets,
		prefabs: shared.prefabs,
		input: shared.input,
		audio: shared.audio,
		camera: { x: 0, y: 0 },
		shake: { x: 0, y: 0 },
		shakes: new Map(),
		particles: [],
		state: new Map(),
		solids: [],
		checkpoints: shared.checkpoints,
		log: shared.log,
		time: 0,
		goTo,
		restart,
	};
	placeMapObjects(ctx, shared);
	registerBehaviors(world, ctx);
	registerSystems(world, ctx);
	if (restarting) moveToCheckpoints(ctx, shared.checkpoints);
	return { world, c, ctx };
}
