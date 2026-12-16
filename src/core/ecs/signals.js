/**
 * The signals each component can send, by component name. When something
 * happens (a coin is collected, a hazard hits, an object dies), the component
 * sends the matching signal. The signal goes to its target, which is set in
 * the component's `<signal>_target` field: Tag names separated by commas, or
 * empty for the object the component is on. The word `self` in the list means
 * the object the component is on, so `self,camera` reaches both. A target is looked up among the object's own
 * children first, then among every object in the scene. A Sound or Particles
 * on the target reacts if its `on` field lists the signal, or is empty.
 */
export const SIGNALS = {
	Platformer: ["jumped", "landed"],
	Health: ["hurt", "died"],
	XP: ["level_up"],
	Hazard: ["hit"],
	Projectile: ["hit", "expired"],
	Spawner: ["spawned"],
	Collectible: ["collected"],
	Checkpoint: ["activated"],
	Goal: ["reached"],
	Trigger: ["entered", "exited"],
	Door: ["opened"],
	Key: ["taken"],
	Timer: ["fired"],
};

/** The word in a target list that means the object the signal comes from. */
export const SELF = "self";

/** Every signal name, once. */
export const SIGNAL_NAMES = [...new Set(Object.values(SIGNALS).flat())];

/**
 * The field that holds the target of a signal.
 * @param {string} signal
 */
export const targetField = (signal) => `${signal}_target`;

/**
 * Split the `on` field of a Sound or Particles into signal names.
 * @param {string} text
 * @returns {string[]}
 */
export function parseSignalNames(text) {
	return text
		.split(",")
		.map((name) => name.trim())
		.filter((name) => name !== "");
}
