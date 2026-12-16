import { worldPosition } from "../hierarchy.js";
import { parseList } from "../parse.js";
import { instantiate } from "../scene.js";
import { STEP } from "./constants.js";

/** Timer, Spawner, Animator and continuous Particles. */

/** One system per Timer slot: fires after `seconds`, then loops or removes the object. */
export function timers({ world, c, system, state, emit, signal, destroy, slots }) {
	for (const slot of slots("Timer")) {
		system([slot], (ids) => {
			for (const id of ids) {
				if (!world.isAlive(id)) continue;
				const s = state(id);
				s[slot] = (s[slot] ?? 0) + STEP;
				if (s[slot] < c[slot].seconds[id]) continue;
				s[slot] = 0;
				emit("timer");
				signal(id, slot, "fired");
				if (!c[slot].loop[id]) destroy(id);
			}
		});
	}
}

/** One system per Spawner slot: copies a prefab to its own position every `interval` seconds. */
export function spawners({ world, c, ctx, system, has, state, signal, slots }) {
	for (const slot of slots("Spawner")) {
		system(["Transform", slot], (ids) => {
			for (const id of ids) {
				const s = state(id);
				s[slot] = (s[slot] ?? 0) + STEP;
				if (c[slot].interval[id] <= 0 || s[slot] < c[slot].interval[id]) continue;
				s[slot] = 0;
				const prefab = ctx.prefabs[c[slot].prefab[id]];
				if (!prefab) continue;
				try {
					const { roots } = instantiate(world, prefab.data);
					const [x, y] = worldPosition(world, c, id);
					for (const root of roots) {
						if (!has(root, "Transform")) world.addComponent(root, "Transform");
						c.Transform.x[root] = x;
						c.Transform.y[root] = y;
					}
					signal(id, slot, "spawned");
				} catch (error) {
					if (!(error instanceof RangeError)) throw error;
				}
			}
		});
	}
}

/** Cycles a Sprite's image through the frames at `speed` frames per second. */
export function animators({ c, system, state }) {
	system(["Animator", "Sprite"], (ids) => {
		for (const id of ids) {
			const frames = parseList(c.Animator.frames[id]);
			if (frames.length === 0) continue;
			const s = state(id);
			s.frame = (s.frame ?? 0) + STEP * c.Animator.speed[id];
			c.Sprite.id[id] = frames[Math.floor(s.frame) % frames.length];
		}
	});
}

/** One system per Particles slot with an `interval`: bursts again and again, with no signal needed. */
export function emitters({ c, system, state, burst, slots }) {
	for (const slot of slots("Particles")) {
		system(["Transform", slot], (ids) => {
			for (const id of ids) {
				const interval = c[slot].interval[id];
				if (interval <= 0) continue;
				const s = state(id);
				const key = `${slot}:emit`;
				s[key] = (s[key] ?? interval) + STEP;
				if (s[key] < interval) continue;
				s[key] = 0;
				burst(id, slot);
			}
		});
	}
}
