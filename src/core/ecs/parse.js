const lists = new Map();
const grids = new Map();

/**
 * Parse comma-separated numbers, such as `0,1,2`. Anything that isn't a number
 * is skipped.
 * @param {string} text
 * @returns {number[]}
 */
export function parseList(text) {
	let list = lists.get(text);
	if (!list) {
		list = text
			.split(",")
			.map((part) => part.trim())
			.filter((part) => part !== "")
			.map(Number)
			.filter(Number.isFinite);
		lists.set(text, list);
	}
	return list;
}

/**
 * Parse rows of comma-separated cells. Rows are separated by `;` or a new
 * line. A cell that is empty or negative becomes `null`.
 * @param {string} text
 * @returns {(number | null)[][]}
 */
export function parseGrid(text) {
	let grid = grids.get(text);
	if (!grid) {
		grid = text
			.split(/[\n;]/)
			.filter((row) => row.trim() !== "")
			.map((row) =>
				row.split(",").map((part) => {
					const cell = Number(part.trim());
					return part.trim() === "" || !Number.isFinite(cell) || cell < 0 ? null : cell;
				}),
			);
		grids.set(text, grid);
	}
	return grid;
}
