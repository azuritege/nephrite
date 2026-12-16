import { HEIGHT, WIDTH } from "../../graphics.js";
import { parseList } from "../parse.js";

/** The Camera follows an object; shaking is separate and works without a Camera. */

/** Moves `ctx.camera` toward the target (the player, if no tag is set), within `bounds`, with optional smoothing. */
export function cameraFollow({ c, ctx, system, state, box, tagged }) {
	system(["Camera"], (ids) => {
		for (const id of ids) {
			const s = state(id);
			const [target] = tagged(c.Camera.target_tag[id]);
			if (target === undefined) continue;
			const { x, y, w, h } = box(target);
			let goalX = x + w / 2 - WIDTH / 2;
			let goalY = y + h / 2 - HEIGHT / 2;
			const bounds = parseList(c.Camera.bounds[id]);
			if (bounds.length === 4) {
				const [bx, by, bw, bh] = bounds;
				goalX = Math.max(bx, Math.min(goalX, bx + bw - WIDTH));
				goalY = Math.max(by, Math.min(goalY, by + bh - HEIGHT));
			}
			const follow = s.placed ? 1 - Math.min(1, Math.max(0, c.Camera.smoothing[id])) : 1;
			ctx.camera.x += (goalX - ctx.camera.x) * follow;
			ctx.camera.y += (goalY - ctx.camera.y) * follow;
			s.placed = true;
		}
	});
}

/**
 * Sets `ctx.shake`, the offset drawn on top of the camera, from every shake
 * that is running. A shake is started by a Shake component reacting to a signal.
 */
export function cameraShake({ ctx, system }) {
	system([], () => {
		let x = 0;
		let y = 0;
		for (const [source, shake] of ctx.shakes) {
			const progress = 1 - shake.left / shake.total;
			const decay = Math.min(1, Math.max(0, shake.decay));
			const strength = shake.strength * (1 - decay * progress);
			x += (Math.random() * 2 - 1) * strength;
			y += (Math.random() * 2 - 1) * strength;
			if (--shake.left <= 0) ctx.shakes.delete(source);
		}
		ctx.shake.x = Math.round(x);
		ctx.shake.y = Math.round(y);
	});
}

/** Moves a Parallax layer on its own by `speed_x` and `speed_y` px per step; drawing adds it to the layer's position. */
export function parallaxDrift({ c, system, state }) {
	system(["Parallax"], (ids) => {
		for (const id of ids) {
			const { speed_x, speed_y } = c.Parallax;
			if (speed_x[id] === 0 && speed_y[id] === 0) continue;
			const drift = (state(id).drift ??= { x: 0, y: 0 });
			drift.x += speed_x[id];
			drift.y += speed_y[id];
		}
	});
}
