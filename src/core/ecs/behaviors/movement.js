import { FALL_LIMIT, GRAVITY, LANDING_SPEED, MAX_FALL, STEP } from "./constants.js";

/**
 * Things that move: MovingPlatform, Platformer, Top-down, Patrol, Chase and
 * Projectile. Each export registers one system.
 */

/** Slides between where it started and `offset` px away, carrying objects standing on it. */
export function movingPlatforms({ c, system, state, box, physics: { moveBody, movers } }) {
	system(["Transform", "MovingPlatform", "Sprite"], (ids) => {
		for (const id of ids) {
			const s = state(id);
			const T = c.Transform;
			const { offset, speed } = c.MovingPlatform;
			s.origin ??= T.x[id];
			s.dir ??= offset[id] >= 0 ? 1 : -1;
			const lo = Math.min(s.origin, s.origin + offset[id]);
			const hi = Math.max(s.origin, s.origin + offset[id]);
			const before = box(id);
			const riders = movers().filter((rider) => {
				const b = box(rider);
				return Math.abs(b.y + b.h - before.y) <= 1 && b.x < before.x + before.w && b.x + b.w > before.x;
			});
			let next = T.x[id] + s.dir * speed[id];
			if (next >= hi) {
				next = hi;
				s.dir = -1;
			} else if (next <= lo) {
				next = lo;
				s.dir = 1;
			}
			const dx = next - T.x[id];
			T.x[id] = next;
			for (const rider of riders) moveBody(rider, dx, 0);
		}
	});
}

/** Left and right move; A or Up jumps from the ground; gravity pulls down. */
export function platformers({ world, c, input, has, system, state, signal, kill, physics: { moveBody } }) {
	system(["Transform", "Platformer"], (ids) => {
		const left = input.pressed("left");
		const right = input.pressed("right");
		const jump = input.pressed("jump");
		for (const id of ids) {
			if (!world.isAlive(id)) continue;
			const s = state(id);
			s.vy ??= 0;
			moveBody(id, ((right ? 1 : 0) - (left ? 1 : 0)) * c.Platformer.speed[id], 0);
			if (s.grounded && jump) {
				s.vy = -c.Platformer.jump[id];
				signal(id, "Platformer", "jumped");
			}
			s.vy = Math.min(s.vy + GRAVITY, MAX_FALL);
			const falling = s.vy;
			const { hitY } = moveBody(id, 0, s.vy);
			const wasGrounded = s.grounded;
			s.grounded = hitY && s.vy > 0;
			if (s.grounded && !wasGrounded && falling > LANDING_SPEED) signal(id, "Platformer", "landed");
			if (hitY) s.vy = 0;
			if (c.Transform.y[id] > FALL_LIMIT) {
				if (has(id, "Health")) c.Health.value[id] = 0;
				else kill(id);
			}
		}
	});
}

/** Four-way movement, blocked by solids, with diagonals at the same speed. */
export function topDown({ c, input, system, physics: { moveBody } }) {
	system(["Transform", "Top-down"], (ids) => {
		let dx = (input.pressed("right") ? 1 : 0) - (input.pressed("left") ? 1 : 0);
		let dy = (input.pressed("down") ? 1 : 0) - (input.pressed("up") ? 1 : 0);
		if (dx !== 0 && dy !== 0) {
			dx *= Math.SQRT1_2;
			dy *= Math.SQRT1_2;
		}
		for (const id of ids) {
			const speed = c["Top-down"].speed[id];
			moveBody(id, dx * speed, 0);
			moveBody(id, 0, dy * speed);
		}
	});
}

/** Walks right `distance` px from where it started and back, turning at solids. */
export function patrol({ c, system, state, physics: { moveBody } }) {
	system(["Transform", "Patrol"], (ids) => {
		for (const id of ids) {
			const s = state(id);
			s.origin ??= c.Transform.x[id];
			s.dir ??= 1;
			const { hitX } = moveBody(id, s.dir * c.Patrol.speed[id], 0);
			const x = c.Transform.x[id];
			if (hitX) s.dir = -s.dir;
			else if (x >= s.origin + c.Patrol.distance[id]) s.dir = -1;
			else if (x <= s.origin) s.dir = 1;
		}
	});
}

/** Moves toward the nearest object with the tag, within range. */
export function chase({ c, system, box, tagged, physics: { moveBody } }) {
	system(["Transform", "Chase"], (ids) => {
		for (const id of ids) {
			const me = box(id);
			let nearest = null;
			let best = c.Chase.range[id];
			for (const target of tagged(c.Chase.tag[id])) {
				if (target === id) continue;
				const other = box(target);
				const distance = Math.hypot(other.x - me.x, other.y - me.y);
				if (distance <= best) {
					best = distance;
					nearest = other;
				}
			}
			if (!nearest || best === 0) continue;
			const speed = Math.min(c.Chase.speed[id], best);
			moveBody(id, ((nearest.x - me.x) / best) * speed, 0);
			moveBody(id, 0, ((nearest.y - me.y) / best) * speed);
		}
	});
}

/** Flies in a direction until it hits a solid or its lifetime ends. */
export function projectiles({ world, c, system, state, signal, destroy, physics: { moveBody } }) {
	system(["Transform", "Projectile"], (ids) => {
		for (const id of ids) {
			if (!world.isAlive(id)) continue;
			const s = state(id);
			s.age = (s.age ?? 0) + STEP;
			const angle = (c.Projectile.direction[id] * Math.PI) / 180;
			const speed = c.Projectile.speed[id];
			const { hitX } = moveBody(id, Math.cos(angle) * speed, 0);
			const { hitY } = moveBody(id, 0, Math.sin(angle) * speed);
			const struck = hitX || hitY;
			if (struck || s.age >= c.Projectile.lifetime[id]) {
				signal(id, "Projectile", struck ? "hit" : "expired");
				destroy(id);
			}
		}
	});
}
