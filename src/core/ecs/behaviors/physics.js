import { isImage, isMap } from "../../assets.js";
import { SIZE } from "./constants.js";

/** Whether two `{ x, y, w, h }` rectangles overlap. Touching edges do not count. */
export const overlaps = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

/**
 * Solid things and movement. Objects block when their image is marked Solid
 * (as a Sprite or in a TileMap), or when they are a Door or MovingPlatform.
 * `refreshSolids` rebuilds the list in `ctx.solids`, and `moveBody` moves an
 * object one axis at a time, pushing it out of whatever it hits.
 * @param {ReturnType<typeof import("./kit.js").createKit>} kit
 */
export function createPhysics({ world, c, ctx, has, box }) {
	const isSolid = (index) => {
		const asset = ctx.assets[index];
		return isImage(asset) && asset.solid;
	};

	const refreshSolids = () => {
		const solids = [];
		const add = (id) => {
			if (has(id, "Transform")) solids.push(box(id));
		};
		for (const id of world.query(["Sprite"])) {
			if (isSolid(c.Sprite.id[id])) add(id);
		}
		for (const id of world.query(["Door"])) add(id);
		for (const id of world.query(["MovingPlatform"])) add(id);
		for (const id of world.query(["Transform", "TileMap"])) {
			const map = ctx.assets[c.TileMap.id[id]];
			if (!isMap(map)) continue;
			const { x, y } = box(id);
			for (let row = 0; row < map.height; row++) {
				for (let col = 0; col < map.width; col++) {
					if (!isSolid(map.cells[row * map.width + col])) continue;
					solids.push({ id, x: x + col * SIZE, y: y + row * SIZE, w: SIZE, h: SIZE });
				}
			}
		}
		ctx.solids = solids;
	};

	/** Move along one axis by `delta`, then push back out of any solid. Returns whether it hit one. */
	const slide = (id, axis, delta) => {
		const pos = c.Transform[axis];
		const [start, size] = axis === "x" ? ["x", "w"] : ["y", "h"];
		let hit = false;
		pos[id] += delta;
		for (const solid of ctx.solids) {
			const b = box(id);
			if (solid.id === id || !overlaps(b, solid)) continue;
			pos[id] += delta > 0 ? solid[start] - (b[start] + b[size]) : solid[start] + solid[size] - b[start];
			hit = true;
		}
		return hit;
	};

	/**
	 * Move an object by `dx`, then by `dy`, stopping at solids.
	 * @returns {{ hitX: boolean, hitY: boolean }}
	 */
	const moveBody = (id, dx, dy) => ({
		hitX: dx !== 0 ? slide(id, "x", dx) : false,
		hitY: dy !== 0 ? slide(id, "y", dy) : false,
	});

	/** Objects the player can control: anything with Platformer or Top-down. */
	const movers = () =>
		Array.from(world.query(["Transform"])).filter((id) => has(id, "Platformer") || has(id, "Top-down"));

	return { overlaps, refreshSolids, moveBody, movers };
}
