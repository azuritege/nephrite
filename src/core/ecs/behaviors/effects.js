import { childrenOf } from "../hierarchy.js";
import { parseList } from "../parse.js";
import { SELF, parseSignalNames, targetField } from "../signals.js";
import { slotNames } from "../slots.js";
import { DEFAULT_PARTICLE_COLOR, DEFAULT_PARTICLE_SIZE, MAX_PARTICLES, STEP } from "./constants.js";

/** A random factor around 1, up to `amount` (0 to 1) either way. */
const vary = (amount) => 1 + (Math.random() * 2 - 1) * Math.min(1, Math.max(0, amount));

/**
 * Signals and what they cause. A component that has something happen calls
 * `signal(id, "Health", "hurt")`; the signal goes to the objects named in the
 * component's `<signal>_target` field, whose Sound, Particles and Shake
 * react if their `on` field lists it. Also `kill`, which ends an object.
 * @param {ReturnType<typeof import("./kit.js").createKit>} kit
 */
export function createEffects({ world, c, ctx, audio, has, emit, box, identity, destroy }) {
	/** Make a Particles slot's burst on an object, as particles added to `ctx.particles`. */
	const burst = (id, slot) => {
		const p = c[slot];
		const { x, y, w, h } = box(id);
		const colors = parseList(p.colors[id]);
		const images = parseList(p.images[id]);
		const count = p.count[id];
		const sets = Math.max(1, p.bursts[id]);
		const arc = p.spread[id] > 0 && p.spread[id] < 360 ? p.spread[id] : 360;
		const closed = arc === 360;
		const size = p.size[id] > 0 ? p.size[id] : DEFAULT_PARTICLE_SIZE;
		const scale = p.scale[id] > 0 ? p.scale[id] : 1;
		/** Where along the arc particle `i` goes, 0 to 1. */
		const position = (i) => {
			if (!p.even[id]) return Math.random();
			if (closed) return i / count;
			return count > 1 ? i / (count - 1) : 0.5;
		};
		for (let set = 0; set < sets; set++) {
			const wait = Math.round((set * p.burst_interval[id]) / STEP);
			for (let i = 0; i < count; i++) {
				if (ctx.particles.length >= MAX_PARTICLES) return;
				const angle = ((p.angle[id] - arc / 2 + position(i) * arc) * Math.PI) / 180;
				const speed = p.speed[id] * vary(p.speed_variation[id]);
				const life = Math.max(1, Math.round((p.lifetime[id] / STEP) * vary(p.lifetime_variation[id])));
				ctx.particles.push({
					x: x + w / 2 + Math.cos(angle) * p.radius[id],
					y: y + h / 2 + Math.sin(angle) * p.radius[id],
					vx: Math.cos(angle) * speed,
					vy: Math.sin(angle) * speed,
					gravity: p.gravity[id],
					wait,
					age: 0,
					life,
					span: life,
					colors: p.gradient[id] ? colors : [],
					color: colors.length ? colors[i % colors.length] : DEFAULT_PARTICLE_COLOR,
					image: images.length ? images[i % images.length] : -1,
					size,
					scale,
					shrink: p.shrink[id],
					fade: p.fade[id],
				});
			}
		}
	};

	const descendants = (id) => {
		const found = [];
		const queue = [id];
		while (queue.length > 0) {
			for (const child of childrenOf(world, c.Parent, queue.shift())) {
				found.push(child);
				queue.push(child);
			}
		}
		return found;
	};

	/**
	 * The objects a target list reaches. Empty means the source itself, `self`
	 * means the source, and a tag name means the source's descendants with that
	 * tag, or if none, every object in the scene with it.
	 */
	const targetsOf = (source, list) => {
		const names = parseSignalNames(list);
		if (names.length === 0) return [source];
		const found = new Set();
		for (const tag of names) {
			if (tag === SELF) {
				found.add(source);
				continue;
			}
			const named = (id) => has(id, "Tag") && c.Tag.name[id] === tag;
			const inside = descendants(source).filter(named);
			for (const id of inside.length > 0 ? inside : Array.from(world.query(["Tag"])).filter(named)) found.add(id);
		}
		return [...found];
	};

	/** Whether an `on` filter lets a signal through. Empty lets everything through. */
	const listens = (filter, name) => filter === "" || parseSignalNames(filter).includes(name);

	/** Make an object's Sounds, Particles and Shake react to a signal. */
	const react = (id, name) => {
		for (const slot of slotNames("Sound")) {
			if (has(id, slot) && listens(c[slot].on[id], name)) {
				audio.blip(c[slot].id[id], c[slot].pitch_variation[id], c[slot].volume_variation[id]);
			}
		}
		for (const slot of slotNames("Particles")) {
			if (has(id, slot) && listens(c[slot].on[id], name)) burst(id, slot);
		}
		if (has(id, "Shake") && listens(c.Shake.on[id], name)) {
			const steps = Math.max(1, Math.round(c.Shake.duration[id] / STEP));
			// Kept in the context, not on the object, so a shake outlives an object that dies.
			ctx.shakes.set(id, { left: steps, total: steps, strength: c.Shake.strength[id], decay: c.Shake.decay[id] });
		}
	};

	/**
	 * Send the signal `name` from `component` (a slot name such as "Timer 2")
	 * on `source` to the targets that component names for it.
	 */
	const signal = (source, component, name) => {
		const list = has(source, component) ? c[component][targetField(name)][source] : "";
		for (const id of targetsOf(source, list)) {
			if (world.isAlive(id)) react(id, name);
		}
	};

	/**
	 * End an object because its health ran out or it fell out of the world.
	 * It is destroyed, unless its Health has `respawn` on or it has reached a
	 * Checkpoint: then the scene restarts, with it at the checkpoint if there
	 * is one.
	 */
	const kill = (id) => {
		const who = identity(id);
		const label = has(id, "Tag") && c.Tag.name[id] !== "" ? c.Tag.name[id] : "";
		const respawn = has(id, "Health") && c.Health.respawn[id] !== 0;
		signal(id, "Health", "died");
		if (respawn || ctx.checkpoints.has(who)) {
			const delay = has(id, "Health") ? c.Health.respawn_delay[id] : 0;
			emit(`${label || "object"} died, ${ctx.checkpoints.has(who) ? "restarting at checkpoint" : "restarting"}`);
			ctx.restart(delay);
		} else {
			emit(`${label || "object"} destroyed`);
		}
		destroy(id);
	};

	return { burst, signal, kill };
}
