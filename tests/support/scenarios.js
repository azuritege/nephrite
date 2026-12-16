// Scripted games that exercise every behavior. They only use the core's public
// API, so they run unchanged on any version of it.

const f = (n) => Math.round(n * 1000) / 1000;

/** Add an entity to a scene, with an editor name. */
function add(scene, name, components, parent) {
	const id = scene.world.spawn({ ...components, ...(parent ? { Parent: { id: parent } } : {}) });
	scene.names.set(id, name);
	return id;
}

function ground(scene, y = 200, from = 0, to = 320) {
	for (let x = from; x < to; x += 16) add(scene, "Ground", { Transform: { x, y }, Sprite: { id: 1 } });
}

/** Image 1 is solid, image 2 is not, and map 3 has a floor and a wall. */
function standardAssets(core, project) {
	const { createImage, createMap } = core.assets;
	project.assets[1] = createImage(new Uint8Array(256).fill(5), true);
	project.assets[2] = createImage(new Uint8Array(256).fill(9), false);
	project.assets[4] = createImage(new Uint8Array(256).fill(12), false);
	const map = createMap(20, 15);
	for (let x = 0; x < 20; x++) map.cells[14 * 20 + x] = 1;
	for (let y = 8; y < 14; y++) map.cells[y * 20 + 19] = 1;
	project.assets[3] = map;
}

function textures(project) {
	return project.assets.map((asset, slot) => (asset?.type === "image" ? { slot } : undefined));
}

const hold = (...actions) => () => new Set(actions);
const pulse = (action, every, length = 2) => (frame) => (frame % every < length ? new Set([action]) : new Set());
const mix = (...scripts) => (frame) => new Set(scripts.flatMap((s) => [...s(frame)]));

/**
 * A game made only of defaults: no Tags, signal targets, Timers or
 * Checkpoints are needed for the player to be hurt, die, shake the screen,
 * burst into particles and respawn. `withFlag` adds a Checkpoint.
 */
function simpleGame(core, project, withFlag) {
	standardAssets(core, project);
	const s = project.scenes[0];
	ground(s, 200, 0, 480);
	add(s, "Player", {
		Transform: { x: 20, y: 150 },
		Sprite: { id: 2 },
		Platformer: {},
		Value: {},
		Health: { respawn: 1 },
		Particles: { on: "died", colors: "9,10" },
		Shake: { on: "died,hurt" },
		Sound: { id: 4, on: "died" },
	});
	add(s, "Spikes", { Transform: { x: 100, y: 120, scale_x: 12, scale_y: 5 }, Hazard: {} });
	add(s, "Coin", { Transform: { x: 60, y: 120, scale_y: 5 }, Sprite: { id: 4 }, Collectible: {} });
	add(s, "Torch", { Transform: { x: 200, y: 100 }, Sprite: { id: 4 }, Particles: { interval: 0.25, angle: 270, spread: 60, gravity: -0.02 } });
	add(s, "Cam", { Camera: {} });
	if (withFlag) add(s, "Flag", { Transform: { x: 80, y: 120, scale_y: 5 }, Sprite: { id: 4 }, Checkpoint: {} });
	add(s, "Hud", { Transform: { x: 2, y: 2 }, Text: { text: "HP", bind: "Health.value" }, "Text 2": { text: "{}", bind: "Value.value" } });
	add(s, "Walker", { Transform: { x: 400, y: 184 }, Sprite: { id: 2 }, Patrol: {}, Chase: {}, Value: {} });
	add(s, "Zone", { Transform: { x: 460, y: 100, scale_y: 6 }, Trigger: {}, Goal: { scene: 0 } });
}

export const PLAY_SCENARIOS = {
	platformer: {
		frames: 400,
		input: mix(hold("right"), pulse("a", 70)),
		build(core, project) {
			standardAssets(core, project);
			const s = project.scenes[0];
			add(s, "Player", {
				Transform: { x: 40, y: 100 },
				Tag: { name: "player" },
				Sprite: { id: 2 },
				Platformer: { speed: 2, jump: 5 },
				Health: { value: 3, max: 3 },
				Value: {},
				Sound: { id: 5, on: "jumped" },
				"Sound 2": { id: 9, pitch_variation: 0.5, volume_variation: 0.5, on: "landed" },
				Particles: { colors: "9,10,11", count: 6, lifetime: 0.4, speed: 1, speed_variation: 0.5, gravity: 0.1, shrink: 0.5, fade: 0.3, size: 3, on: "landed" },
			});
			add(s, "Cam", { Camera: { target_tag: "player", smoothing: 0.8, bounds: "0,0,640,240" }, Tag: { name: "cam" } });
			ground(s, 200, 0, 640);
			add(s, "Wall", { Transform: { x: 200, y: 168 }, Sprite: { id: 1 }, Tag: { name: "wall" } });
			add(s, "Hills", { Transform: { x: 0, y: 0 }, TileMap: { id: 3 } });
		},
	},

	topdown_camera_text: {
		frames: 300,
		input: (frame) => new Set(frame < 100 ? ["right", "down"] : frame < 200 ? ["left"] : ["up"]),
		build(core, project) {
			standardAssets(core, project);
			const s = project.scenes[0];
			s.background = 3;
			const hero = add(s, "Hero", {
				Transform: { x: 100, y: 100 },
				Tag: { name: "hero" },
				Sprite: { id: 2 },
				"Top-down": { speed: 1.5 },
				Value: { value: 7 },
				XP: { value: 1, next_level: 5 },
				Health: { value: 2, max: 2 },
			});
			add(s, "Sword", { Transform: { x: 10, y: -4 }, Sprite: { id: 4 }, Tag: { name: "sword" } }, hero);
			add(s, "Wall", { Transform: { x: 150, y: 100, scale_x: 1, scale_y: 3 }, Sprite: { id: 1 } });
			add(s, "Camera", {
				Tag: { name: "cam" },
				Camera: { target_tag: "hero", smoothing: 0.5, bounds: "0,0,480,360" },
				Shake: { on: "hurt", strength: 4, duration: 0.3, decay: 0.5 },
			});
			add(s, "Spike", { Transform: { x: 112, y: 100 }, Sprite: { id: 4 }, Hazard: { tag: "hero", hit_target: "cam,self" } });
			add(s, "Sky", { Transform: { x: 0, y: 0 }, Sprite: { id: 4 }, Parallax: { factor_x: 0.5, factor_y: 0.25 } });
			add(s, "Score", { Transform: { x: 4, y: 4, scale_x: 2 }, Text: { text: "SCORE", bind: "hero.Value.value" }, "Text 2": { text: "HP {}!", bind: "hero.Health.value" } });
			add(s, "Coin", { Transform: { x: 130, y: 110 }, Sprite: { id: 4 }, Collectible: { tag: "hero", value: 6, collected_target: "self,cam" } });
			add(s, "Static", { Transform: { x: 200, y: 20 } });
		},
	},

	enemies_and_respawn: {
		frames: 600,
		input: mix(hold("right"), pulse("a", 55)),
		build(core, project) {
			standardAssets(core, project);
			const s = project.scenes[0];
			ground(s, 200, 0, 480);
			add(s, "Player", {
				Transform: { x: 20, y: 150 },
				Tag: { name: "player" },
				Sprite: { id: 2 },
				Platformer: { speed: 1.5, jump: 5 },
				Health: { value: 3, max: 3, respawn_delay: 0.5, hurt_target: "self", died_target: "self" },
				Sound: { id: 3 },
			});
			add(s, "Flag", { Transform: { x: 100, y: 184 }, Sprite: { id: 4 }, Checkpoint: { tag: "player", activated_target: "self" } });
			add(s, "Patroller", { Transform: { x: 150, y: 184 }, Sprite: { id: 2 }, Patrol: { speed: 1, distance: 40 }, Hazard: { tag: "player" }, Tag: { name: "enemy" } });
			add(s, "Chaser", { Transform: { x: 300, y: 184 }, Sprite: { id: 2 }, Chase: { tag: "player", speed: 0.7, range: 150 }, Hazard: { tag: "player" } });
			add(s, "Pit", { Transform: { x: 400, y: 300 } });
		},
	},

	projectiles_spawners_timers: {
		frames: 500,
		input: hold(),
		build(core, project) {
			standardAssets(core, project);
			const s = project.scenes[0];
			// A prefab with a projectile that expires.
			const shot = s.world.spawn({ Transform: {}, Sprite: { id: 4 }, Projectile: { direction: 20, speed: 2, lifetime: 1, hit_target: "self", expired_target: "self" }, Tag: { name: "shot" } });
			project.prefabs[0] = { name: "Shot", data: core.scene.serialize(s.world, [shot]), names: [[shot, "Shot"]] };
			s.world.despawn(shot);
			const blob = s.world.spawn({ Transform: {}, Sprite: { id: 2 }, Timer: { seconds: 0.7 } });
			project.prefabs[1] = { name: "Blob", data: core.scene.serialize(s.world, [blob]), names: [] };
			s.world.despawn(blob);

			add(s, "Gun", { Transform: { x: 20, y: 40 }, Spawner: { prefab: 0, interval: 0.4, spawned_target: "self" }, "Spawner 2": { prefab: 1, interval: 0.55 }, Sound: { id: 12 } });
			add(s, "Rain", { Transform: { x: 60, y: 10 }, Spawner: { prefab: 1, interval: 0.02 } });
			add(s, "Wall", { Transform: { x: 100, y: 0, scale_y: 6 }, Sprite: { id: 1 } });
			add(s, "Ticker", {
				Timer: { seconds: 0.5, loop: 1, fired_target: "self" },
				"Timer 2": { seconds: 6 },
				Sound: { id: 1, on: "fired" },
			});
			add(s, "Doomed", { Timer: { seconds: 2 }, Sprite: { id: 2 }, Transform: {} });
			add(s, "Broken", { Spawner: { prefab: 9, interval: 0.1 }, Transform: {} });
		},
	},

	platform_key_door_animator: {
		frames: 420,
		input: mix(hold("right"), pulse("a", 90)),
		build(core, project) {
			standardAssets(core, project);
			const s = project.scenes[0];
			ground(s, 200, 0, 400);
			add(s, "Player", { Transform: { x: 150, y: 150 }, Tag: { name: "p" }, Sprite: { id: 2 }, Platformer: { speed: 1, jump: 6 } });
			add(s, "Lift", { Transform: { x: 140, y: 190 }, Sprite: { id: 2 }, MovingPlatform: { speed: 0.7, offset: 80 } });
			add(s, "Lift back", { Transform: { x: 300, y: 120 }, Sprite: { id: 2 }, MovingPlatform: { speed: 0.5, offset: -60 } });
			add(s, "Key", { Transform: { x: 180, y: 184 }, Sprite: { id: 4 }, Key: { tag: "red", taken_target: "self" }, Animator: { frames: "2,4", speed: 6 } });
			add(s, "Door", { Transform: { x: 240, y: 168, scale_y: 2 }, Sprite: { id: 2 }, Door: { tag: "red", consume: 1, opened_target: "self" } });
			add(s, "Door2", { Transform: { x: 360, y: 168 }, Sprite: { id: 2 }, Door: { tag: "blue" } });
			add(s, "Zone", { Transform: { x: 200, y: 150, scale_x: 3, scale_y: 3 }, Trigger: { tag: "p", event: "zone", entered_target: "self" }, "Trigger 2": { tag: "p" } });
		},
	},

	scenes_goals_transitions: {
		frames: 500,
		input: mix(hold("right"), pulse("a", 60)),
		build(core, project) {
			standardAssets(core, project);
			const [a] = project.scenes;
			a.background = 7;
			a.transition = { out: { effect: "dissolve", time: 0.3, color: 10 }, in: { effect: "circle", time: 0.4, color: 5 } };
			ground(a, 200, 0, 320);
			add(a, "Player", { Transform: { x: 20, y: 150 }, Tag: { name: "p" }, Sprite: { id: 2 }, Platformer: { speed: 2, jump: 5 } });
			add(a, "Exit", { Transform: { x: 250, y: 60, scale_y: 9 }, Sprite: { id: 4 }, Goal: { tag: "p", scene: 1, reached_target: "self" } });
			add(a, "Hymn", { Music: { id: 3, loop: 1 } });
			const b = core.project.createScene();
			project.scenes.push(b);
			b.transition = { out: { effect: "wipe_x", time: 0.2, color: 3 }, in: { effect: "wipe_y", time: 0.25, color: 4 } };
			ground(b, 200, 0, 320);
			add(b, "Player", { Transform: { x: 20, y: 150 }, Tag: { name: "p" }, Sprite: { id: 2 }, Platformer: { speed: 2, jump: 5 } });
			add(b, "Fade", { Transform: { x: 200, y: 60, scale_y: 9 }, Goal: { tag: "p", scene: 0 } });
			add(b, "Nowhere", { Transform: { x: 100, y: 60, scale_y: 9 }, Goal: { tag: "p", scene: 33 } });
			const c = core.project.createScene();
			project.scenes.push(c);
			c.transition = { out: { effect: "fade", time: 0.2, color: 8 }, in: { effect: "fade", time: 0.2, color: 8 } };
		},
	},

	pause_restart_map_objects: {
		frames: 360,
		// Start pauses at 60 and resumes at 100; Select restarts at 200.
		input: (frame) => new Set([...(frame >= 60 && frame < 62 ? ["start"] : []), ...(frame >= 100 && frame < 102 ? ["start"] : []), ...(frame >= 200 && frame < 203 ? ["select"] : []), "right"]),
		build(core, project) {
			standardAssets(core, project);
			const s = project.scenes[0];
			const coin = s.world.spawn({ Transform: {}, Sprite: { id: 4 }, Collectible: { tag: "player", value: 1 } });
			project.prefabs[0] = { name: "Coin", data: core.scene.serialize(s.world, [coin]), names: [[coin, "Coin"]] };
			s.world.despawn(coin);
			const noTransform = s.world.spawn({ Sprite: { id: 4 } });
			project.prefabs[2] = { name: "Bare", data: core.scene.serialize(s.world, [noTransform]), names: [] };
			s.world.despawn(noTransform);
			project.assets[3].objects.push({ prefab: 0, x: 3, y: 12 }, { prefab: 0, x: 6, y: 12 }, { prefab: 1, x: 7, y: 7 }, { prefab: 2, x: 8, y: 8 });
			add(s, "World", { Transform: { x: 0, y: 0 }, TileMap: { id: 3 } });
			add(s, "Nested world", { Transform: { x: 8, y: 8 }, TileMap: { id: 3 } }, undefined);
			add(s, "Player", { Transform: { x: 20, y: 150 }, Tag: { name: "player" }, Sprite: { id: 2 }, Platformer: { speed: 1, jump: 5 }, Value: {} });
			add(s, "Score", { Transform: { x: 2, y: 2 }, Text: { text: "COINS: {}", bind: "player.Value.value" } });
		},
	},

	simple_defaults: {
		frames: 420,
		input: mix(hold("right"), pulse("a", 50)),
		build: (core, project) => simpleGame(core, project, false),
	},

	simple_checkpoint: {
		frames: 420,
		input: mix(hold("right"), pulse("a", 50)),
		build: (core, project) => simpleGame(core, project, true),
	},

	parallax_drift: {
		frames: 120,
		input: hold("right"),
		build(core, project) {
			standardAssets(core, project);
			const s = project.scenes[0];
			ground(s, 200, 0, 640);
			add(s, "Player", { Transform: { x: 100, y: 150 }, Tag: { name: "p" }, Sprite: { id: 2 }, Platformer: { speed: 2, jump: 5 } });
			add(s, "Cam", { Camera: { target_tag: "p", smoothing: 0 } });
			add(s, "Clouds", { Transform: { x: 20, y: 30 }, Sprite: { id: 4 }, Parallax: { factor_x: 0.5, speed_x: 0.25, speed_y: -0.1, repeat_x: 1 } });
			add(s, "Hills", { Transform: { x: 0, y: 60 }, Sprite: { id: 4 }, Parallax: { factor_x: 0.5, factor_y: 1 } });
		},
	},

	z_order: {
		frames: 5,
		input: hold(),
		build(core, project) {
			standardAssets(core, project);
			const s = project.scenes[0];
			// Created in this order, drawn by Z instead: images 1, 2, 4 are told apart by slot in the draw log.
			add(s, "Front", { Transform: { x: 10, y: 10 }, Sprite: { id: 1 }, Z: { z: 5 } });
			add(s, "Middle", { Transform: { x: 10, y: 10 }, Sprite: { id: 2 } });
			add(s, "Back", { Transform: { x: 10, y: 10 }, Sprite: { id: 4 }, Z: { z: -3 } });
			add(s, "Map", { Transform: {}, TileMap: { id: 3 }, Z: { z: 1 } });
			add(s, "Far", { Transform: {}, Sprite: { id: 4 }, Parallax: { factor_x: 0.5, factor_y: 0.5 }, Z: { z: 2 } });
			add(s, "Tied", { Transform: { x: 3 }, Sprite: { id: 1 }, Z: { z: 5 } });
		},
	},

	particles_variants: {
		frames: 240,
		input: hold(),
		build(core, project) {
			standardAssets(core, project);
			const s = project.scenes[0];
			const base = { count: 12, lifetime: 0.6, speed: 1.5, size: 3 };
			const tick = { Timer: { seconds: 0.5, loop: 1, fired_target: "self" } };
			add(s, "Ring", { ...tick, Transform: { x: 60, y: 60 }, Particles: { ...base, even: 1, spread: 360, colors: "9,10,11,12", gradient: 1, radius: 4, fade: 0.5, on: "" } });
			add(s, "Fan", { ...tick, Transform: { x: 160, y: 60 }, Particles: { ...base, even: 1, spread: 90, angle: 270, bursts: 3, burst_interval: 0.3, gravity: 0.05, lifetime_variation: 0.4, on: "" } });
			add(s, "Fan1", { ...tick, Transform: { x: 160, y: 120 }, Particles: { ...base, count: 1, even: 1, spread: 90, on: "" } });
			add(s, "Sprites", { ...tick, Transform: { x: 240, y: 60 }, Particles: { ...base, images: "2,4", scale: 0.5, shrink: 1, speed_variation: 1, on: "" } });
			add(s, "Flood", { ...tick, Transform: { x: 100, y: 150 }, Particles: { ...base, count: 200, bursts: 10, lifetime: 3, on: "" }, "Particles 2": { ...base, count: 200, bursts: 4, on: "" } });
			add(s, "Idle", { Transform: { x: 100, y: 150 }, Particles: { count: 5, lifetime: 1, on: "never" } });
		},
	},
};

/** Run one scripted game and record, per frame, a fingerprint of the world and the frame's drawing. */
export function runPlay(core, spec, { hash, dumpWorld, fakes }) {
	const project = core.project.createProject();
	spec.build(core, project);
	const gfx = fakes.fakeGfx();
	const input = fakes.fakeInput();
	const audio = fakes.fakeAudio();
	const random = fakes.seededRandom(1234);
	const realRandom = Math.random;
	Math.random = random;
	try {
		const play = new core.play.Play({
			scenes: project.scenes,
			prefabs: project.prefabs,
			textures: textures(project),
			assets: project.assets,
			gfx,
			start: project.active,
			input,
			audio,
		});
		const frames = [];
		const keep = new Map();
		for (let frame = 0; frame < spec.frames; frame++) {
			input.held.clear();
			for (const action of spec.input(frame)) input.held.add(action);
			gfx.calls.length = 0;
			play.update(1 / 60);
			play.draw();
			const state = {
				scene: play.index,
				paused: play.paused,
				transition: play.transition && { phase: play.transition.phase, elapsed: f(play.transition.elapsed) },
				world: dumpWorld(play.world),
				log: [...play.log],
				camera: { ...play.ctx.camera },
				shake: { ...play.ctx.shake },
				particles: play.ctx.particles.map((p) => ({ ...p })),
				checkpoints: [...play.checkpoints],
				audio: [...audio.calls],
				background: play.background,
			};
			const drawn = gfx.calls.map((call) => [...call]);
			frames.push(hash([state, drawn]));
			if (frame % 100 === 0 || frame === spec.frames - 1) keep.set(frame, { state, drawn: drawn.slice(0, 40), drawnCount: drawn.length });
		}
		play.stop();
		return { frames, keep: Object.fromEntries(keep), audioTail: audio.calls.slice(-5) };
	} finally {
		Math.random = realRandom;
	}
}
