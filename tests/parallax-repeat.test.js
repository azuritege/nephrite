// A repeating Parallax layer must cover the whole screen at any camera position.
import { ok, strictEqual } from "node:assert";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { loadCore } from "./support/core.js";
import * as fakes from "./support/fakes.js";

const core = await loadCore(fileURLToPath(new URL("../src/core", import.meta.url)));
const { WIDTH, HEIGHT } = core.graphics;

/** Run a scene for some steps with the camera following a player that runs right, and return the last frame's draw calls. */
function lastFrame(build, frames = 90) {
	const project = core.project.createProject();
	const s = project.scenes[0];
	const { createImage, createMap } = core.assets;
	project.assets[1] = createImage(new Uint8Array(256).fill(5));
	const map = createMap(3, 2);
	map.cells.fill(1);
	map.cells[0] = -1;
	project.assets[2] = map;
	for (let x = 0; x < 640; x += 16) s.world.spawn({ Transform: { x, y: 200 }, Sprite: { id: 1 } });
	s.world.spawn({ Transform: { x: 100, y: 150 }, Tag: { name: "p" }, Platformer: { speed: 2 }, Sprite: { id: 1 } });
	s.world.spawn({ Camera: { target_tag: "p", smoothing: 0 } });
	build(s.world);
	const gfx = fakes.fakeGfx();
	const input = fakes.fakeInput();
	input.set("right", true);
	const textures = project.assets.map((a, slot) => (a?.type === "image" ? { slot } : undefined));
	const play = new core.play.Play({ scenes: project.scenes, prefabs: [], textures, assets: project.assets, gfx, input, audio: fakes.fakeAudio() });
	for (let i = 0; i < frames; i++) {
		gfx.calls.length = 0;
		play.update(1 / 60);
		play.draw();
	}
	// Screen position of each image drawn, from the camera set before it.
	let camera = [0, 0];
	const drawn = [];
	for (const call of gfx.calls) {
		if (call[0] === "camera") camera = [call[1], call[2]];
		else if (call[0] === "image") drawn.push({ slot: call[1], x: call[6] - camera[0], y: call[7] - camera[1], scale: call[8] });
	}
	return drawn;
}

const covers = (boxes, size, axis, step) => {
	for (let at = 0; at < size; at += step) {
		if (!boxes.some((b) => b[axis] <= at && at < b[axis] + (axis === "x" ? b.w : b.h))) return false;
	}
	return true;
};

describe("repeating parallax layers", () => {
	it("a sprite repeating in x covers the screen's width, and only once without repeat", () => {
		const layer = (repeat) => (world) =>
			world.spawn({ Transform: { x: 30, y: 40 }, Sprite: { id: 1 }, Parallax: { factor_x: 0.37, repeat_x: repeat } });
		const on = lastFrame(layer(1)).filter((d) => d.y === 40 && d.slot === 1);
		ok(covers(on.map((d) => ({ x: d.x, w: 16 })), WIDTH, "x", 1), "uncovered columns");
		const off = lastFrame(layer(0)).filter((d) => d.y === 40 && d.slot === 1);
		strictEqual(off.length, 1);
	});

	it("a scaled sprite repeats every 16 px times its scale, in both directions", () => {
		const boxes = lastFrame((world) =>
			world.spawn({ Transform: { x: -5, y: 7, scale_x: 2.5, scale_y: 3 }, Sprite: { id: 1 }, Parallax: { factor_x: 0.2, factor_y: 0.5, repeat_x: 1, repeat_y: 1 } }),
		)
			.filter((d) => d.scale && d.scale.scaleX === 2.5)
			.map((d) => ({ x: d.x, y: d.y, w: 40, h: 48 }));
		ok(covers(boxes, WIDTH, "x", 1) && covers(boxes, HEIGHT, "y", 1));
	});

	it("a tile map repeats every width of the map and wraps its cells", () => {
		const draws = lastFrame((world) =>
			world.spawn({ Transform: { x: 11, y: 5 }, TileMap: { id: 2 }, Parallax: { factor_x: 0.5, factor_y: 0, repeat_x: 1, repeat_y: 1 } }),
		).filter((d) => d.slot === 1 && d.scale === undefined);
		ok(draws.length > 0);
		// Every tile sits on the same 16 px grid, and the layer reaches both edges of the screen.
		const phases = new Set(draws.map((d) => Math.round((((d.x % 16) + 16) % 16) * 1000) / 1000));
		strictEqual(phases.size, 1);
		strictEqual(draws.some((d) => d.x < 0), true);
		strictEqual(draws.some((d) => d.x + 16 > WIDTH), true);
	});

	it("a tile map without repeat is drawn once, inside its own size", () => {
		const draws = lastFrame((world) =>
			world.spawn({ Transform: { x: 0, y: 0 }, TileMap: { id: 2 }, Parallax: { factor_x: 1, factor_y: 1 } }),
		).filter((d) => d.slot === 1 && d.scale === undefined);
		ok(draws.length <= 5);
	});
});
