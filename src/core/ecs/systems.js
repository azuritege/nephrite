import { drawText } from "../font.js";
import { isMap } from "../assets.js";
import { WIDTH, HEIGHT } from "../graphics.js";
import { worldPosition } from "./hierarchy.js";
import { slotNames } from "./slots.js";

const CELL = 16;

/**
 * Draw one particle, or skip it if it is still waiting. A particle shrinks
 * over its life by `shrink` (0 to 1), steps through its colors if it has a
 * gradient, and fades out smoothly over the last `fade` (0 to 1) of its life.
 * @param {import("../graphics.js").Graphics} gfx
 * @param {{ textures: { texture: object }[] }} ctx
 * @param {object} p
 */
function drawParticle(gfx, ctx, p) {
	if (p.wait > 0) return;
	const left = p.life / p.span;
	const alpha = p.fade > 0 && left < p.fade ? left / p.fade : 1;
	const grow = 1 - Math.min(1, Math.max(0, p.shrink)) * (1 - left);
	const color = p.colors.length ? p.colors[Math.min(p.colors.length - 1, Math.floor((1 - left) * p.colors.length))] : p.color;
	const texture = p.image >= 0 ? ctx.textures[p.image] : null;
	if (texture) {
		const scale = p.scale * grow;
		if (scale <= 0) return;
		gfx.drawImage(texture, 0, 0, 16, 16, p.x - 8 * scale, p.y - 8 * scale, { scaleX: scale, scaleY: scale, alpha });
		return;
	}
	const size = Math.max(0, p.size * grow);
	if (size < 0.5) return;
	gfx.drawRect(p.x - size / 2, p.y - size / 2, size, size, color, alpha);
}

/**
 * Resolve a text binding to the value it names. `tag.Component.field`, such
 * as `player.Value.value`, is the value on the first object with that tag.
 * `Component.field`, such as `Health.value`, is the value on the first
 * object that has the component.
 * @param {import("./index.js").World} world
 * @param {Record<string, Record<string, ArrayLike<number | string>>>} c
 * @param {string} bind
 * @returns {string}
 */
function resolveBind(world, c, bind) {
	const parts = bind.split(".");
	const [tag, component, field] = parts.length === 2 ? ["", ...parts] : parts;
	if (parts.length > 3 || (parts.length === 3 && !tag) || !component || !field || !c[component]?.[field]) return "";
	for (const id of world.query(tag ? ["Tag", component] : [component])) {
		if (tag && c.Tag.name[id] !== tag) continue;
		const value = c[component][field][id];
		return typeof value === "number" ? String(Math.round(value * 100) / 100) : value;
	}
	return "";
}

/**
 * Register the drawing systems on a world, in the "draw" group. Sprites and
 * tile maps draw back to front by their `Z`, then particles and text. Children are
 * drawn relative to their parents, and text is drawn in screen space.
 * @param {import("./index.js").World} world
 * @param {{
 *   gfx: import("../graphics.js").Graphics,
 *   c: Record<string, Record<string, ArrayLike<number | string>>>,
 *   textures: { texture: WebGLTexture, width: number, height: number }[],
 *   assets: (import("../assets.js").Asset | null)[],
 *   camera: { x: number, y: number },
 *   shake?: { x: number, y: number },
 *   particles: { x: number, y: number, color: number }[],
 * }} ctx
 */
export function registerSystems(world, ctx) {
	const { gfx, c } = ctx;

	const shakeX = () => ctx.shake?.x ?? 0;
	const shakeY = () => ctx.shake?.y ?? 0;

	const useCamera = (id) => {
		if (!world.hasComponent(id, "Parallax")) return gfx.setCamera(ctx.camera.x + shakeX(), ctx.camera.y + shakeY());
		// A layer's own drift (see the `parallaxDrift` behavior) moves it the opposite way to the view.
		const drift = ctx.state?.get(id)?.drift;
		gfx.setCamera(
			ctx.camera.x * c.Parallax.factor_x[id] + shakeX() - (drift?.x ?? 0),
			ctx.camera.y * c.Parallax.factor_y[id] + shakeY() - (drift?.y ?? 0),
		);
	};

	/** Whether a Parallax layer repeats along `axis` ("x" or "y"). */
	const repeats = (id, axis) => world.hasComponent(id, "Parallax") && c.Parallax[`repeat_${axis}`][id] !== 0;

	/**
	 * The copies of something `period` px long, starting at `origin`, that the
	 * view (from `view` for `size` px) can see: copy numbers `first` to `last`.
	 * Without repeating, or with a period too small to be worth it, only copy 0.
	 */
	const copies = (repeating, origin, period, view, size) => {
		if (!repeating || period < 1) return { first: 0, last: 0 };
		return { first: Math.floor((view - origin) / period), last: Math.floor((view + size - origin) / period) };
	};

	const drawSprite = (id) => {
		const texture = ctx.textures[c.Sprite.id[id]];
		if (!texture) return;
		useCamera(id);
		const [x, y] = worldPosition(world, c, id);
		const sx = c.Transform.scale_x[id];
		const sy = c.Transform.scale_y[id];
		const width = CELL * Math.abs(sx);
		const height = CELL * Math.abs(sy);
		const across = copies(repeats(id, "x"), x, width, gfx.cameraX, WIDTH);
		const down = copies(repeats(id, "y"), y, height, gfx.cameraY, HEIGHT);
		for (let row = down.first; row <= down.last; row++) {
			for (let col = across.first; col <= across.last; col++) {
				gfx.drawImage(texture, 0, 0, 16, 16, x + col * width, y + row * height, {
					scaleX: Math.abs(sx),
					scaleY: Math.abs(sy),
					flipX: sx < 0,
					flipY: sy < 0,
				});
			}
		}
	};

	const drawTileMap = (id) => {
		useCamera(id);
		const map = ctx.assets[c.TileMap.id[id]];
		if (!isMap(map)) return;
		const [x0, y0] = worldPosition(world, c, id);
		const repeatX = repeats(id, "x");
		const repeatY = repeats(id, "y");
		// Columns and rows are counted from the map's corner and may go past the map's edges when repeating;
		// each one shows the cell at that position modulo the map's size.
		let firstX = Math.floor((gfx.cameraX - x0) / CELL);
		let lastX = Math.floor((gfx.cameraX + WIDTH - x0) / CELL);
		let firstY = Math.floor((gfx.cameraY - y0) / CELL);
		let lastY = Math.floor((gfx.cameraY + HEIGHT - y0) / CELL);
		if (!repeatX) [firstX, lastX] = [Math.max(0, firstX), Math.min(map.width - 1, lastX)];
		if (!repeatY) [firstY, lastY] = [Math.max(0, firstY), Math.min(map.height - 1, lastY)];
		const wrap = (n, size) => ((n % size) + size) % size;
		for (let ry = firstY; ry <= lastY; ry++) {
			for (let rx = firstX; rx <= lastX; rx++) {
				const cell = wrap(ry, map.height) * map.width + wrap(rx, map.width);
				const texture = ctx.textures[map.cells[cell]];
				if (texture) gfx.drawImage(texture, 0, 0, 16, 16, x0 + rx * CELL, y0 + ry * CELL);
			}
		}
	};

	/**
	 * Everything drawn in the world, back to front: by `Z` (lowest first, 0 if
	 * the object has none), and at the same Z, parallax sprites, then tile
	 * maps, then sprites, each in id order.
	 */
	world.system(
		[],
		() => {
			const items = [];
			const collect = (ids, layer, draw) => {
				for (const id of ids) items.push({ z: world.hasComponent(id, "Z") ? c.Z.z[id] : 0, layer, id, draw });
			};
			collect(world.query(["Transform", "Sprite", "Parallax"]), 0, drawSprite);
			collect(world.query(["Transform", "TileMap"]), 1, drawTileMap);
			collect(world.query(["Transform", "Sprite"], ["Parallax"]), 2, drawSprite);
			items.sort((a, b) => a.z - b.z || a.layer - b.layer);
			for (const { id, draw } of items) draw(id);
		},
		{ group: "draw" },
	);

	world.system(
		[],
		() => {
			gfx.setCamera(ctx.camera.x + shakeX(), ctx.camera.y + shakeY());
			for (const p of ctx.particles) drawParticle(gfx, ctx, p);
		},
		{ group: "draw" },
	);

	const textSlots = slotNames("Text");
	textSlots.forEach((slot, index) => {
		world.system(
			["Transform", slot],
			(ids) => {
				gfx.setCamera(0, 0);
				for (const id of ids) {
					const bound = c[slot].bind[id] ? resolveBind(world, c, c[slot].bind[id]) : "";
					const template = c[slot].text[id];
					const text = template.includes("{}")
						? template.replace("{}", bound)
						: [template, bound].filter(Boolean).join(" ");
					const scale = Math.max(1, Math.round(Math.abs(c.Transform.scale_x[id])));
					const line = textSlots.slice(0, index).filter((earlier) => world.hasComponent(id, earlier)).length;
					drawText(gfx, text, c.Transform.x[id], c.Transform.y[id] + line * 8 * scale, scale);
				}
			},
			{ group: "draw" },
		);
	});
}
