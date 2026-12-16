const WORDS = { id: "ID", xp: "XP" };

/**
 * Turn a field name into a label, such as `scale_x` into "Scale X". The field
 * itself keeps its name; this is only for showing it.
 * @param {string} field
 * @returns {string}
 */
export function titleCase(field) {
	return field
		.split("_")
		.map((word) => WORDS[word] ?? word.charAt(0).toUpperCase() + word.slice(1))
		.join(" ");
}
