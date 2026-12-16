import { HURT_STEPS } from "./constants.js";

/**
 * Behaviors between tagged objects: Collectible, Key, Door, Checkpoint,
 * Hazard, Trigger and Goal.
 */

/** Adds its value to the Value (or XP) of a tagged object that touches it, then disappears. */
export function collectibles({ world, c, system, has, emit, box, tagged, signal, destroy, physics: { overlaps } }) {
	system(["Transform", "Collectible"], (ids) => {
		for (const id of ids) {
			if (!world.isAlive(id)) continue;
			const item = box(id);
			for (const target of tagged(c.Collectible.tag[id])) {
				if (!overlaps(item, box(target))) continue;
				const into = has(target, "Value") ? c.Value : has(target, "XP") ? c.XP : null;
				if (!into) continue;
				into.value[target] += c.Collectible.value[id];
				emit(`collected ${c.Collectible.value[id]}`);
				signal(id, "Collectible", "collected");
				destroy(id);
				break;
			}
		}
	});
}

/** Picked up by any Platformer or Top-down object, which then holds the key. */
export function keys({ world, c, system, state, emit, box, signal, destroy, physics: { overlaps, movers } }) {
	system(["Transform", "Key"], (ids) => {
		for (const id of ids) {
			if (!world.isAlive(id)) continue;
			const key = box(id);
			const holder = movers().find((mover) => overlaps(key, box(mover)));
			if (holder === undefined) continue;
			(state(holder).keys ??= new Set()).add(c.Key.tag[id]);
			emit(`picked up key ${c.Key.tag[id]}`);
			signal(id, "Key", "taken");
			destroy(id);
		}
	});
}

/** Opens (is removed) when an object holding a Key with the same tag touches it. */
export function doors({ c, system, state, emit, box, signal, destroy, physics: { overlaps, movers } }) {
	system(["Transform", "Door"], (ids) => {
		for (const id of ids) {
			const door = box(id);
			const near = { x: door.x - 1, y: door.y - 1, w: door.w + 2, h: door.h + 2 };
			const holder = movers().find(
				(mover) => state(mover).keys?.has(c.Door.tag[id]) && overlaps(near, box(mover)),
			);
			if (holder === undefined) continue;
			if (c.Door.consume[id]) state(holder).keys.delete(c.Door.tag[id]);
			emit(`opened door ${c.Door.tag[id]}`);
			signal(id, "Door", "opened");
			destroy(id);
		}
	});
}

/** Remembers its position for the object that touches it, which restarts there after it dies. */
export function checkpoints({ c, ctx, system, emit, box, tagged, identity, signal, physics: { overlaps } }) {
	system(["Transform", "Checkpoint"], (ids) => {
		for (const id of ids) {
			const spot = box(id);
			for (const target of tagged(c.Checkpoint.tag[id])) {
				if (!overlaps(spot, box(target))) continue;
				const who = identity(target);
				const known = ctx.checkpoints.get(who);
				if (known && known.x === spot.x && known.y === spot.y) break;
				ctx.checkpoints.set(who, { x: spot.x, y: spot.y });
				emit(`checkpoint for ${who.startsWith("#") ? "player" : who}`);
				signal(id, "Checkpoint", "activated");
				break;
			}
		}
	});
}

/** Takes 1 from the Health of a tagged object that touches it, then that object is safe for a moment. */
export function hazards({ c, system, has, state, emit, box, tagged, signal, physics: { overlaps } }) {
	system(["Transform", "Hazard"], (ids) => {
		for (const id of ids) {
			const hazard = box(id);
			for (const target of tagged(c.Hazard.tag[id])) {
				if (!has(target, "Health") || !overlaps(hazard, box(target))) continue;
				const s = state(target);
				if ((s.hurt ?? 0) > 0) continue;
				c.Health.value[target] -= 1;
				s.hurt = HURT_STEPS;
				emit(c.Hazard.tag[id] ? `${c.Hazard.tag[id]} hazard hit` : "hazard hit");
				signal(id, "Hazard", "hit");
				signal(target, "Health", "hurt");
			}
		}
	});
}

/**
 * Register a system that tells which tagged objects are inside a zone, and
 * calls `onEnter(id, target)` when one comes in and `onExit` when one leaves.
 */
function watchZone({ c, system, state, box, tagged, physics: { overlaps } }, component, onEnter, onExit) {
	system(["Transform", component], (ids) => {
		for (const id of ids) {
			const s = state(id);
			const zone = box(id);
			const inside = new Set(tagged(c[component].tag[id]).filter((target) => overlaps(zone, box(target))));
			const before = s[component] ?? new Set();
			for (const target of inside) if (!before.has(target)) onEnter(id, target);
			for (const target of before) if (!inside.has(target) && onExit) onExit(id, target);
			s[component] = inside;
		}
	});
}

/** One system per Trigger slot: logs an event when a tagged object enters or leaves. */
export function triggers(kit) {
	const { c, emit, signal } = kit;
	for (const slot of kit.slots("Trigger")) {
		watchZone(
			kit,
			slot,
			(id) => {
				emit(`${c[slot].event[id] || "trigger"} (enter)`);
				signal(id, slot, "entered");
			},
			(id) => {
				emit(`${c[slot].event[id] || "trigger"} (exit)`);
				signal(id, slot, "exited");
			},
		);
	}
}

/** Takes the game to another scene when a tagged object enters it. */
export function goals(kit) {
	const { c, ctx, signal } = kit;
	watchZone(kit, "Goal", (id) => {
		signal(id, "Goal", "reached");
		ctx.goTo(c.Goal.scene[id]);
	});
}
