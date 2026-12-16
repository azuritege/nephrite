/**
 * Components an object can have several of, and how many. The extra ones are
 * named "Sound 2", "Sound 3" and so on, and work like the first.
 */
export const MULTIPLE = {
	Sound: 4,
	Particles: 4,
	Music: 4,
	Timer: 4,
	Spawner: 4,
	Trigger: 4,
	Text: 4,
};

/**
 * Every name a component can be added under, the first one first.
 * @param {string} base
 * @returns {string[]}
 */
export function slotNames(base) {
	const count = MULTIPLE[base] ?? 1;
	return [base, ...Array.from({ length: count - 1 }, (_, i) => `${base} ${i + 2}`)];
}

/**
 * The component a slot name belongs to: "Sound 2" is a "Sound".
 * @param {string} name
 * @returns {string}
 */
export function baseName(name) {
	const base = name.replace(/ \d+$/, "");
	return base in MULTIPLE ? base : name;
}
