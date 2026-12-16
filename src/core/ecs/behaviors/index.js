import { slotNames } from "../slots.js";
import { cameraFollow, cameraShake, parallaxDrift } from "./camera.js";
import { STEP } from "./constants.js";
import { checkpoints, collectibles, doors, goals, hazards, keys, triggers } from "./interactions.js";
import { createKit } from "./kit.js";
import { animators, emitters, spawners, timers } from "./logic.js";
import { chase, movingPlatforms, patrol, platformers, projectiles, topDown } from "./movement.js";
import { particleStep } from "./particles.js";
import { health, xp } from "./stats.js";

export { STEP };

/**
 * The behaviors in the order they run each step. The order matters: for
 * example, solids are refreshed after platforms move and before anything
 * else moves, and Health is checked after hazards have hurt it.
 * Add a new behavior here, in the right place.
 */
export const BEHAVIORS = [
	/** Advance the game clock and find the solid things. */
	({ ctx, system, physics }) =>
		system([], () => {
			ctx.time += STEP;
			physics.refreshSolids();
		}),
	timers,
	movingPlatforms,
	({ system, physics }) => system([], physics.refreshSolids),
	platformers,
	topDown,
	patrol,
	chase,
	projectiles,
	spawners,
	animators,
	emitters,
	collectibles,
	keys,
	doors,
	checkpoints,
	hazards,
	health,
	xp,
	triggers,
	goals,
	cameraFollow,
	cameraShake,
	parallaxDrift,
	particleStep,
];

/**
 * Register the game behaviors on a world, in the "update" group. Call
 * `world.run("update")` once per game step (see `STEP`).
 *
 * - Movement and physics: Platformer, Top-down, Patrol, Chase, Projectile,
 *   MovingPlatform, Door. Objects whose image is marked solid block too.
 * - Interactions between tagged objects: Collectible, Key, Hazard, Health,
 *   XP, Checkpoint, Trigger, Goal.
 * - Logic: Timer, Spawner, Animator, Camera.
 * - Signals: when something happens (is collected, hurts something, dies,
 *   ...), the component sends a signal to its target, whose Sound and
 *   Particles react. See `SIGNALS`.
 * @param {import("../index.js").World} world
 * @param {object} ctx Shared state for this run; see `Play`.
 */
export function registerBehaviors(world, ctx) {
	const kit = createKit(world, ctx);
	kit.slots = slotNames;
	for (const register of BEHAVIORS) register(kit);
}
