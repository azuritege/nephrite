/**
 * Return the ids of an entity's direct children, in id order. Pass 0 for the
 * entities with no parent.
 * @param {import("./index.js").World} world
 * @param {Record<string, ArrayLike<number>>} Parent
 * @param {number} id
 * @returns {number[]}
 */
export function childrenOf(world, Parent, id) {
	const children = [];
	for (const entity of world.query([])) {
		const parent = world.hasComponent(entity, "Parent") ? Parent.id[entity] : 0;
		if (parent === id) children.push(entity);
	}
	return children.sort((a, b) => a - b);
}

/**
 * Despawn an entity and everything nested under it.
 * @param {import("./index.js").World} world
 * @param {Record<string, ArrayLike<number>>} Parent
 * @param {number} id
 * @returns {number[]} The ids that were despawned.
 */
export function despawnTree(world, Parent, id) {
	const removed = [];
	for (const child of childrenOf(world, Parent, id)) {
		removed.push(...despawnTree(world, Parent, child));
	}
	world.despawn(id);
	removed.push(id);
	return removed;
}

/**
 * Return an entity's position in the world: its own Transform position plus
 * those of all its ancestors.
 * @param {import("./index.js").World} world
 * @param {{ Transform: Record<string, ArrayLike<number>>, Parent: Record<string, ArrayLike<number>> }} components
 * @param {number} id
 * @returns {[number, number]}
 */
export function worldPosition(world, { Transform, Parent }, id) {
	let x = 0;
	let y = 0;
	for (let depth = 0; id && depth < 64; depth++) {
		if (world.hasComponent(id, "Transform")) {
			x += Transform.x[id];
			y += Transform.y[id];
		}
		id = world.hasComponent(id, "Parent") ? Parent.id[id] : 0;
	}
	return [x, y];
}

/**
 * Return an entity and everything nested under it, parents before children.
 * @param {import("./index.js").World} world
 * @param {Record<string, ArrayLike<number>>} Parent
 * @param {number} id
 * @returns {number[]}
 */
export function treeIds(world, Parent, id) {
	const ids = [id];
	for (const child of childrenOf(world, Parent, id)) {
		ids.push(...treeIds(world, Parent, child));
	}
	return ids;
}
