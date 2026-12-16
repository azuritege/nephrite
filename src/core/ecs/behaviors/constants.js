/** Seconds per game step. Movement is in pixels per step. */
export const STEP = 1 / 60;

/** Width and height of a sprite or zone at scale 1, in pixels. */
export const SIZE = 16;

/** Platformer physics, in pixels per step. */
export const GRAVITY = 0.25;
export const MAX_FALL = 6;
/** A fall faster than this makes a "landed" signal. */
export const LANDING_SPEED = 1;
/** Below this y a platformer has fallen out of the world. */
export const FALL_LIMIT = 600;

/** Steps an object is safe from hazards after being hurt. */
export const HURT_STEPS = 30;

export const DEFAULT_PARTICLE_SIZE = 2;
export const DEFAULT_PARTICLE_COLOR = 20;
export const MAX_PARTICLES = 1024;

/** Events kept in the game's log. */
export const LOG_LIMIT = 8;
