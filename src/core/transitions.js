import { HEIGHT, PALETTE, WIDTH } from "./graphics.js";

const DISSOLVE_CELL = 4;
const LONGEST_DISTANCE = Math.hypot(WIDTH / 2, HEIGHT / 2);

/** The darkest palette color, used to cover the screen unless set otherwise. */
export const DEFAULT_COLOR = 26;

/** Longest time a transition can take, in seconds. */
export const MAX_TIME = 10;

const covered = (progress, mode) => (mode === "out" ? progress : 1 - progress);

function hash(n) {
	let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
	h ^= h >>> 13;
	h = Math.imul(h, 0xc2b2ae35);
	h ^= h >>> 16;
	return (h >>> 0) / 0x100000000;
}

const thresholds = new Map();

function dissolveThresholds() {
	let list = thresholds.get("dissolve");
	if (!list) {
		const cols = Math.ceil(WIDTH / DISSOLVE_CELL);
		const rows = Math.ceil(HEIGHT / DISSOLVE_CELL);
		list = Array.from({ length: cols * rows }, (_, i) => hash(i + 1));
		thresholds.set("dissolve", list);
	}
	return list;
}

function drawRuns(gfx, cell, cols, rows, color, isCovered) {
	for (let row = 0; row < rows; row++) {
		let start = -1;
		for (let col = 0; col <= cols; col++) {
			const on = col < cols && isCovered(col, row);
			if (on && start < 0) start = col;
			if (!on && start >= 0) {
				const x = start * cell;
				gfx.drawRect(x, row * cell, Math.min(WIDTH, col * cell) - x, Math.min(cell, HEIGHT - row * cell), color);
				start = -1;
			}
		}
	}
}

/**
 * The effects a scene can use to leave or enter. Each one draws over the
 * finished frame, in a palette color. `progress` goes from 0 to 1 over the
 * transition's time, and `mode` says whether the screen is being covered
 * ("out", when leaving a scene) or uncovered ("in", when entering one).
 */
export const TRANSITIONS = {
	none: {
		label: "None",
		draw() {},
	},
	fade: {
		label: "Fade",
		draw(gfx, progress, mode, color) {
			const amount = covered(progress, mode);
			if (amount > 0) gfx.drawRect(0, 0, WIDTH, HEIGHT, color, amount);
		},
	},
	dissolve: {
		label: "Dissolve",
		draw(gfx, progress, mode, color) {
			const amount = covered(progress, mode);
			if (amount <= 0) return;
			const cols = Math.ceil(WIDTH / DISSOLVE_CELL);
			const rows = Math.ceil(HEIGHT / DISSOLVE_CELL);
			const list = dissolveThresholds();
			drawRuns(gfx, DISSOLVE_CELL, cols, rows, color, (col, row) => list[row * cols + col] < amount);
		},
	},
	wipe_x: {
		label: "Wipe horizontal",
		draw(gfx, progress, mode, color) {
			const edge = Math.round(progress * WIDTH);
			if (mode === "out" && edge > 0) gfx.drawRect(0, 0, edge, HEIGHT, color);
			if (mode === "in" && edge < WIDTH) gfx.drawRect(edge, 0, WIDTH - edge, HEIGHT, color);
		},
	},
	wipe_y: {
		label: "Wipe vertical",
		draw(gfx, progress, mode, color) {
			const edge = Math.round(progress * HEIGHT);
			if (mode === "out" && edge > 0) gfx.drawRect(0, 0, WIDTH, edge, color);
			if (mode === "in" && edge < HEIGHT) gfx.drawRect(0, edge, WIDTH, HEIGHT - edge, color);
		},
	},
	circle: {
		label: "Circle",
		draw(gfx, progress, mode, color) {
			const radius = LONGEST_DISTANCE * (1 - covered(progress, mode));
			const centerX = WIDTH / 2;
			const centerY = HEIGHT / 2;
			// A pixel is covered when its center is farther than `radius` from the
			// screen's center. Each row is covered outside a span, found directly.
			for (let row = 0; row < HEIGHT; row++) {
				const dy = row + 0.5 - centerY;
				const rest = radius * radius - dy * dy;
				if (rest < 0) {
					gfx.drawRect(0, row, WIDTH, 1, color);
					continue;
				}
				const half = Math.sqrt(rest);
				const left = Math.min(WIDTH, Math.ceil(centerX - half - 0.5));
				const right = Math.max(0, Math.floor(centerX + half - 0.5) + 1);
				if (left > 0) gfx.drawRect(0, row, left, 1, color);
				if (right < WIDTH) gfx.drawRect(right, row, WIDTH - right, 1, color);
			}
		},
	},
};

/**
 * A transition setting: which effect, how long it takes in seconds, and the
 * palette index it covers the screen with.
 * @typedef {{ effect: keyof typeof TRANSITIONS, time: number, color: number }} Transition
 */

/**
 * A scene's two transitions: `out` plays when the game leaves the scene, and
 * `in` when it enters it. They start with no effect.
 * @returns {{ out: Transition, in: Transition }}
 */
export function createTransitions() {
	return {
		out: { effect: "none", time: 0.5, color: DEFAULT_COLOR },
		in: { effect: "none", time: 0.5, color: DEFAULT_COLOR },
	};
}

/**
 * Check a transition read from a file and return a clean copy.
 * @param {unknown} data
 * @returns {Transition}
 */
export function parseTransition(data) {
	const { effect, time, color } = data ?? {};
	if (!Object.hasOwn(TRANSITIONS, effect)) throw new Error(`Transition effect "${effect}" does not exist`);
	if (typeof time !== "number" || !(time >= 0 && time <= MAX_TIME)) {
		throw new Error(`A transition time must be 0 to ${MAX_TIME} seconds`);
	}
	if (!Number.isInteger(color) || color < 1 || color >= PALETTE.length) {
		throw new Error(`A transition color must be a palette index from 1 to ${PALETTE.length - 1}`);
	}
	return { effect, time, color };
}

/**
 * Draw a transition over the frame. The camera must be at 0, 0.
 * @param {import("./graphics.js").Graphics} gfx
 * @param {Transition} spec
 * @param {number} progress 0 to 1 through the transition.
 * @param {"in" | "out"} mode
 */
export function drawTransition(gfx, spec, progress, mode) {
	TRANSITIONS[spec.effect].draw(gfx, Math.min(1, Math.max(0, progress)), mode, spec.color);
}
