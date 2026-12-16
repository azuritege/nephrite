import { despawnTree, worldPosition } from "../hierarchy.js";
import { LOG_LIMIT, SIZE } from "./constants.js";
import { createEffects } from "./effects.js";
import { createPhysics } from "./physics.js";

/**
 * Everything a behavior needs, in one object: shortcuts for the world, and
 * helpers for state, boxes, tags, signals and movement. Each behavior file
 * receives it as `kit`.
 *
 * - World access: `world`, `c` (component arrays by name), `ctx` (the game's
 *   shared state, see `Play`), `has`, `tagged`, `identity`, `destroy`.
 * - Per-object memory: `state(id)` is a plain object kept while the object lives.
 * - Logging: `emit(text)` adds a line to the game log.
 * - Space: `box(id)` is an object's rectangle in the world.
 * - Systems: `system(names, fn, options)` registers a behavior that gets a
 *   snapshot array of the matching ids, so objects can be destroyed safely
 *   while looping.
 * - `physics` and `effects`: see those files.
 * @param {import("../index.js").World} world
 * @param {object} ctx
 */
export function createKit(world, ctx) {
	const { c } = ctx;
	const has = (id, name) => world.hasComponent(id, name);

	const state = (id) => {
		let s = ctx.state.get(id);
		if (!s) ctx.state.set(id, (s = {}));
		return s;
	};

	const system = (names, fn, options) => world.system(names, (ids) => fn(Array.from(ids)), options);

	const emit = (text) => {
		ctx.log.push(`${ctx.time.toFixed(1)}s ${text}`);
		if (ctx.log.length > LOG_LIMIT) ctx.log.shift();
	};

	const box = (id) => {
		const [x, y] = worldPosition(world, c, id);
		const scaleX = has(id, "Transform") ? Math.abs(c.Transform.scale_x[id]) : 1;
		const scaleY = has(id, "Transform") ? Math.abs(c.Transform.scale_y[id]) : 1;
		return { id, x, y, w: SIZE * scaleX, h: SIZE * scaleY };
	};

	/**
	 * Ids of every object with a Transform whose Tag is `tag`. An empty tag
	 * means "the player": every object with Platformer or Top-down movement.
	 */
	const tagged = (tag) =>
		tag === ""
			? kit.physics.movers()
			: Array.from(world.query(["Transform", "Tag"])).filter((id) => c.Tag.name[id] === tag);

	/**
	 * What checkpoints remember an object by: its Tag, or for an object
	 * without one, its id. Ids are the same every time a scene restarts.
	 */
	const identity = (id) => (has(id, "Tag") && c.Tag.name[id] !== "" ? c.Tag.name[id] : `#${id}`);

	/** Remove an object, everything nested under it, and their remembered state. */
	const destroy = (id) => {
		for (const removed of despawnTree(world, c.Parent, id)) ctx.state.delete(removed);
	};

	const kit = { world, c, ctx, input: ctx.input, audio: ctx.audio, has, state, system, emit, box, tagged, identity, destroy };
	kit.physics = createPhysics(kit);
	Object.assign(kit, createEffects(kit));
	return kit;
}
