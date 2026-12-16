import { SIGNALS, targetField } from "./signals.js";
import { slotNames } from "./slots.js";

/*
 * The built-in components, as one table.
 *
 * To add a component: add an entry here, then give it a behavior in
 * `behaviors/` or a drawing system in `systems.js`, and a line in the
 * "Components" list of CLAUDE.md. The editor's inspector shows its fields
 * automatically, and the order here is the order they are saved in.
 *
 * A component should do something useful the moment it is added, so fields
 * start at a sensible value: `[type, value]`. A bare type starts at 0 (or
 * empty text). A field is a typed array (numbers) or `text` (strings).
 * Fields named `<signal>_target` are added by `targets()` for every signal a
 * component sends; leave them empty to reach the object itself.
 */

const f32 = Float32Array;
const u8 = Uint8Array;
const u16 = Uint16Array;
const text = [Array, ""];

/** The `<signal>_target` text fields for a component, from the signals it sends. */
const targets = (component) => Object.fromEntries(SIGNALS[component].map((signal) => [targetField(signal), text]));

/**
 * The components, in sections. A section's name and order are what the editor
 * shows in its "Add component" menu, and the order here is the order
 * components are listed and saved in.
 */
export const SECTIONS = {
	// Identity, position and structure.
	"Core": {
		Transform: { x: f32, y: f32, scale_x: [f32, 1], scale_y: [f32, 1] },
		Z: { z: f32 },
		Tag: { name: text },
		Parent: { id: u16 },
	},

	// What is drawn.
	"Graphics": {
		Sprite: { id: u8 },
		Animator: { frames: text, speed: [f32, 8] },
		TileMap: { id: u8 },
		Parallax: { factor_x: f32, factor_y: f32, speed_x: f32, speed_y: f32, repeat_x: u8, repeat_y: u8 },
		Text: { text, bind: text },
	},

	// The view, and feedback when things happen.
	"Camera and Effects": {
		Camera: { target_tag: text, bounds: text, smoothing: [f32, 0.5] },
		Shake: { on: text, strength: [f32, 3], duration: [f32, 0.3], decay: [f32, 1] },
		Particles: {
			colors: text,
			images: text,
			count: [u8, 8],
			interval: f32,
			lifetime: [f32, 0.5],
			lifetime_variation: [f32, 0.3],
			size: [f32, 3],
			scale: f32,
			speed: [f32, 1.5],
			speed_variation: [f32, 0.3],
			angle: f32,
			spread: f32,
			even: u8,
			radius: f32,
			gravity: f32,
			bursts: u8,
			burst_interval: f32,
			shrink: [f32, 0.5],
			fade: [f32, 0.5],
			gradient: u8,
			on: text,
		},
	},

	// Sound and music.
	"Audio": {
		Sound: { id: u8, pitch_variation: f32, volume_variation: f32, on: text },
		Music: { id: u8, loop: u8 },
	},

	// Numbers that other components change.
	"Stats": {
		Value: { value: f32 },
		Health: { value: [f32, 3], max: [f32, 3], respawn: u8, respawn_delay: f32, ...targets("Health") },
		XP: { value: f32, next_level: [f32, 10], level: u8, ...targets("XP") },
	},

	// How objects move.
	"Movement": {
		Platformer: { speed: [f32, 1.5], jump: [f32, 5], ...targets("Platformer") },
		"Top-down": { speed: [f32, 1.5] },
		Patrol: { speed: [f32, 0.5], distance: [f32, 48] },
		Chase: { tag: text, speed: [f32, 0.7], range: [f32, 120] },
		Projectile: { direction: f32, speed: [f32, 2], lifetime: [f32, 2], ...targets("Projectile") },
		MovingPlatform: { speed: [f32, 0.5], offset: [f32, 64] },
	},

	// What happens when objects meet.
	"Interaction": {
		Collectible: { tag: text, value: [f32, 1], ...targets("Collectible") },
		Hazard: { tag: text, ...targets("Hazard") },
		Key: { tag: text, ...targets("Key") },
		Door: { tag: text, consume: u8, ...targets("Door") },
		Checkpoint: { tag: text, ...targets("Checkpoint") },
		Goal: { tag: text, scene: u8, ...targets("Goal") },
		Trigger: { tag: text, event: text, ...targets("Trigger") },
	},

	// Things that happen over time.
	"Logic": {
		Timer: { seconds: [f32, 1], loop: u8, ...targets("Timer") },
		Spawner: { prefab: u8, interval: [f32, 1], ...targets("Spawner") },
	},
};

/** Every component and its fields, in section order. */
export const COMPONENTS = Object.assign({}, ...Object.values(SECTIONS));

/** The component names in each section, such as `{ Core: ["Transform", ...] }`. */
export const COMPONENT_SECTIONS = Object.fromEntries(
	Object.entries(SECTIONS).map(([section, components]) => [section, Object.keys(components)]),
);

/**
 * Register the built-in components on a world. A component that can be added
 * several times (see `MULTIPLE`) is registered once per slot, such as `Sound`,
 * `Sound 2`, `Sound 3` and `Sound 4`, each with its own fields.
 * @param {import("./index.js").World} world
 * @returns {Record<string, Record<string, ArrayLike<number | string>>>} The field arrays of each component, by name.
 */
export function registerComponents(world) {
	const arrays = {};
	for (const [name, fields] of Object.entries(COMPONENTS)) {
		for (const slot of slotNames(name)) arrays[slot] = world.registerComponent(slot, fields);
	}
	return arrays;
}
