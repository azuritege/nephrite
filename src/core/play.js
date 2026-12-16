import { createAudio } from "./audio.js";
import { STEP } from "./ecs/behaviors/index.js";
import { slotNames } from "./ecs/slots.js";
import { loadScene } from "./play-scene.js";
import { DEFAULT_COLOR, drawTransition } from "./transitions.js";
import { drawText } from "./font.js";
import { HEIGHT, WIDTH } from "./graphics.js";
import { createInput } from "./input.js";

const MAX_STEPS_PER_FRAME = 5;
const MAX_FRAME_TIME = 0.25;

/**
 * Run a game from the scenes in the editor. Each scene is copied into a fresh
 * world, so playing never changes what is being edited. Behaviors run in fixed
 * steps of 1/60 s.
 */
export class Play {
	/**
	 * @param {object} options
	 * @param {{ world: World, transition?: { out: import("./transitions.js").Transition, in: import("./transitions.js").Transition } }[]} options.scenes The editor's scenes.
	 * @param {{ name: string, data: object[] }[]} options.prefabs
	 * @param {object[]} options.textures
	 * @param {(import("./assets.js").Asset | null)[]} options.assets
	 * @param {import("./graphics.js").Graphics} options.gfx
	 * @param {number} [options.start=0] Index of the scene to start in.
	 * @param {ReturnType<typeof createInput>} [options.input]
	 * @param {ReturnType<typeof createAudio>} [options.audio]
	 */
	constructor({
		scenes,
		prefabs,
		textures,
		assets,
		gfx,
		start = 0,
		input = createInput(),
		audio = createAudio(),
	}) {
		this.scenes = scenes;
		this.prefabs = prefabs;
		this.textures = textures;
		this.assets = assets;
		this.gfx = gfx;
		this.input = input;
		this.audio = audio;

		/** Recent game events, oldest first, for showing to the player. */
		this.log = [];
		this.checkpoints = new Map();
		this.index = -1;
		this.pending = null;
		this.restartIn = null;
		this.transition = null;
		this.leftover = 0;
		this.paused = false;
		this.wasStart = false;
		this.wasSelect = false;
		this._load(start, false);
		this._beginTransition("in");
	}

	/** The palette index the screen is cleared to in the current scene. */
	get background() {
		return this.scenes[this.index]?.background ?? DEFAULT_COLOR;
	}

	_beginTransition(phase, next = null) {
		const spec = this.scenes[this.index]?.transition?.[phase];
		if (!spec || spec.effect === "none" || spec.time <= 0) return false;
		this.transition = { phase, spec, elapsed: 0, next };
		this.leftover = 0;
		return true;
	}

	_advanceTransition(dt) {
		const t = this.transition;
		t.elapsed += dt;
		if (t.elapsed < t.spec.time) return;
		this.transition = null;
		if (t.phase === "out") {
			this._load(t.next.scene, t.next.restart);
			this._beginTransition("in");
		}
	}

	_changeScene(scene, restart) {
		if (this._beginTransition("out", { scene, restart })) return;
		this._load(scene, restart);
		this.leftover = 0;
		this._beginTransition("in");
	}

	_load(index, restart) {
		this.restartIn = null;
		if (index !== this.index) this.checkpoints.clear();
		this.index = index;
		const { world, c, ctx } = loadScene({
			source: this.scenes[index],
			shared: this,
			restarting: restart,
			goTo: (scene) => {
				if (this.scenes[scene]) this.pending = { scene, restart: false };
				else this.log.push(`goal: scene ${scene} does not exist`);
			},
			restart: (delay = 0) => {
				this.restartIn ??= delay;
			},
		});
		this.world = world;
		this.c = c;
		this.ctx = ctx;

		this.audio.stopMusic();
		for (const slot of slotNames("Music")) {
			for (const id of world.query([slot])) this.audio.music(c[slot].id[id], c[slot].loop[id] !== 0);
		}
	}

	/**
	 * Advance the game by real time, in whole steps.
	 * @param {number} dt Seconds since the last call.
	 */
	update(dt) {
		this._readMenuButtons();
		if (this.transition) {
			this._advanceTransition(Math.min(dt, MAX_FRAME_TIME));
			return;
		}
		if (this.paused) return;
		this.leftover += Math.min(dt, MAX_FRAME_TIME);
		for (let steps = 0; this.leftover >= STEP && steps < MAX_STEPS_PER_FRAME; steps++) {
			this.leftover -= STEP;
			this.world.run("update");
			if (this.restartIn !== null) {
				this.restartIn -= STEP;
				if (this.restartIn <= 0) this.pending = { scene: this.index, restart: true };
			}
			if (this.pending) {
				const { scene, restart } = this.pending;
				this.pending = null;
				this._changeScene(scene, restart);
				break;
			}
		}
	}

	_readMenuButtons() {
		const start = this.input.pressed("start");
		const select = this.input.pressed("select");
		if (start && !this.wasStart) {
			this.paused = !this.paused;
			this.log.push(this.paused ? "paused" : "resumed");
		}
		if (select && !this.wasSelect) {
			this.log.push("restarted");
			this.paused = false;
			this.leftover = 0;
			this.checkpoints.clear();
			this.transition = null;
			this._changeScene(this.index, false);
		}
		this.wasStart = start;
		this.wasSelect = select;
	}

	/** Draw the current frame. Call between `begin()` and `end()`. */
	draw() {
		this.world.run("draw");
		if (this.paused) {
			this.gfx.setCamera(0, 0);
			drawText(this.gfx, "PAUSED", (WIDTH - 46) / 2, HEIGHT / 2 - 5, 2);
		}
		if (this.transition) {
			const { spec, elapsed, phase } = this.transition;
			this.gfx.setCamera(0, 0);
			drawTransition(this.gfx, spec, elapsed / spec.time, phase);
		}
	}

	/** Stop listening for keys and silence the audio. */
	stop() {
		this.input.dispose();
		this.audio.close();
	}
}
