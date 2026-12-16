/**
 * Read entities and their components into plain data. Parents are referred to
 * by the ids in `ids`.
 * @param {import("./index.js").World} world
 * @param {number[]} ids
 * @returns {{ id: number, components: Record<string, Record<string, number | string>> }[]}
 */
export function serialize(world, ids) {
	return ids.map((id) => ({
		id,
		components: Object.fromEntries(
			world
				.componentNames()
				.filter((name) => world.hasComponent(id, name))
				.map((name) => [name, world.getComponent(id, name)]),
		),
	}));
}

/**
 * Create entities from serialized data. A parent that is not part of the data
 * is dropped, so that entity becomes a root. Both the source and target worlds
 * need the same components registered.
 * @param {import("./index.js").World} world
 * @param {ReturnType<typeof serialize>} data
 * @returns {{ map: Map<number, number>, roots: number[] }} Old id to new id, and the new root ids.
 */
export function instantiate(world, data) {
	const map = new Map();
	for (const entity of data) map.set(entity.id, world.spawn());
	const roots = [];
	for (const entity of data) {
		const id = map.get(entity.id);
		let root = true;
		for (const [name, original] of Object.entries(entity.components)) {
			let values = original;
			if (name === "Parent") {
				if (!map.has(values.id)) continue;
				values = { id: map.get(values.id) };
				root = false;
			}
			world.addComponent(id, name, values);
		}
		if (root) roots.push(id);
	}
	return { map, roots };
}

/**
 * Copy every entity and component from one world to another, keeping the
 * nesting intact. Ids in the target are new; the returned map translates them.
 * @param {import("./index.js").World} source
 * @param {import("./index.js").World} target
 * @returns {Map<number, number>} Source id to target id.
 */
export function cloneEntities(source, target) {
	const ids = [...source.query([])].sort((a, b) => a - b);
	return instantiate(target, serialize(source, ids)).map;
}
