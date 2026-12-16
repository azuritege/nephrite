// Checks on everything that is not a running game: saving and loading,
// validation, the problem checker, transitions and small helpers.

import { readFileSync } from "node:fs";
import { dumpWorld } from "./snapshot.js";
import { PLAY_SCENARIOS } from "./scenarios.js";

const errorOf = (fn) => {
	try {
		fn();
		return "no error";
	} catch (error) {
		return `${error.constructor.name}: ${error.message}`;
	}
};

/** A project with a bit of everything in it. */
export function sampleProject(core) {
	const project = core.project.createProject();
	["platformer", "topdown_camera_text", "projectiles_spawners_timers"].forEach((name, i) => {
		const part = core.project.createProject();
		PLAY_SCENARIOS[name].build(core, part);
		if (i === 0) Object.assign(project, { scenes: [part.scenes[0]], assets: part.assets });
		else project.scenes.push(part.scenes[0]);
		part.prefabs.forEach((prefab, slot) => (project.prefabs[slot] ??= prefab));
	});
	project.scenes[0].transition.out = { effect: "fade", time: 1.5, color: 12 };
	project.scenes[1].background = 5;
	project.active = 1;
	return project;
}

function messyScene(core) {
	const project = core.project.createProject();
	const s = project.scenes[0];
	const spawn = (name, c) => s.names.set(s.world.spawn(c), name);
	spawn("Lonely sprite", { Sprite: { id: 9 } });
	spawn("Bad map", { Transform: {}, TileMap: { id: 0 } });
	spawn("Animator only", { Animator: {} });
	spawn("Both", { Transform: {}, Platformer: {}, "Top-down": {} });
	spawn("Goal", { Transform: {}, Goal: { scene: 4, tag: "ghost" } });
	spawn("Spawner", { Transform: {}, Spawner: { prefab: 5 }, "Spawner 2": { prefab: 0 } });
	spawn("Hurt", { Tag: { name: "t" }, Health: { value: 5, max: 0 } });
	spawn("Cam", { Camera: {}, Shake: { on: "hurt", duration: 0 } });
	spawn("Cam2", { Tag: { name: "c2" }, Camera: {}, Shake: {}, Parallax: {}, Particles: { count: 0 } });
	spawn("Chaser", { Chase: {}, "Trigger 3": { tag: "nobody" }, Collectible: { tag: "t" } });
	spawn("Sender", { Hazard: { tag: "t", hit_target: "zzz,self" }, Sound: { on: "hit,bogus" }, "Particles 2": { images: "1,2,9", on: "wat" } });
	spawn("Door", { Door: { tag: "red" } });
	spawn("Key", { Key: { tag: "blue" } });
	return { project, scene: s };
}

export function runStatics(core) {
	const out = {};
	const { project, assets, check, hierarchy, scene: sceneApi, slots, parse, signals, transitions, labels, migrate } = core;

	// --- Saving and loading.
	const sample = sampleProject(core);
	const data = project.serializeProject(sample);
	out.serialized = data;
	const again = project.deserializeProject(JSON.parse(JSON.stringify(data)));
	out.reserialized = project.serializeProject(again);
	out.deserializedWorlds = again.scenes.map((s) => ({ world: dumpWorld(s.world), names: [...s.names], bg: s.background, transition: s.transition }));
	out.emptyProject = project.serializeProject(project.createProject());

	const bad = (mutate) => {
		const copy = JSON.parse(JSON.stringify(data));
		mutate(copy);
		return errorOf(() => project.deserializeProject(copy));
	};
	out.deserializeErrors = {
		notObject: errorOf(() => project.deserializeProject(null)),
		wrongVersion: bad((d) => (d.version = 9)),
		noScenes: bad((d) => (d.scenes = [])),
		tooManyScenes: bad((d) => (d.scenes = Array(65).fill(d.scenes[0]))),
		tooManyPrefabs: bad((d) => (d.prefabs = Array(33).fill(null))),
		badPrefab: bad((d) => (d.prefabs[0] = { name: 3 })),
		noEntities: bad((d) => (d.scenes[0].entities = 5)),
		badEntity: bad((d) => (d.scenes[0].entities[0] = { id: "x", components: {} })),
		badComponent: bad((d) => (d.scenes[0].entities[0].components.Transform = 4)),
		badValue: bad((d) => (d.scenes[0].entities[0].components.Transform.x = null)),
		unknownComponent: bad((d) => (d.scenes[0].entities[0].components.Nope = {})),
		unknownField: bad((d) => (d.scenes[0].entities[0].components.Transform.nope = 1)),
		badBackground: bad((d) => (d.scenes[0].background = 99)),
		badTransition: bad((d) => (d.scenes[0].transition.out.effect = "spin")),
		badTransitionTime: bad((d) => (d.scenes[0].transition.in.time = 11)),
		badTransitionColor: bad((d) => (d.scenes[0].transition.in.color = 0)),
		tooManyAssets: bad((d) => (d.assets = Array(257).fill(null))),
		badAsset: bad((d) => (d.assets[1] = { type: "sound" })),
		shortImage: bad((d) => (d.assets[1].pixels = "00")),
		badPixel: bad((d) => (d.assets[1].pixels = "Z".repeat(256))),
		badMapSize: bad((d) => (d.assets[3].width = 99)),
		badMapCells: bad((d) => (d.assets[3].cells = [1])),
		badMapCell: bad((d) => (d.assets[3].cells[0] = 400)),
		badMapObject: bad((d) => (d.assets[3].objects = [{ prefab: 0, x: 99, y: 0 }])),
	};
	out.v2Fixture = (() => {
		const v2 = JSON.parse(readFileSync(new URL("../fixtures/v2-project.json", import.meta.url), "utf8"));
		const loaded = project.deserializeProject(v2);
		return { version: v2.version, saved: project.serializeProject(loaded) };
	})();
	out.activeOutOfRange = project.deserializeProject({ ...JSON.parse(JSON.stringify(data)), active: 40 }).active;

	// --- Version 1 files.
	const v1 = {
		version: 1,
		active: 0,
		assets: ["1".repeat(256), null, "2".repeat(256)],
		prefabs: [{ name: "P", names: [], data: [{ id: 1, components: { Solid: {}, Sprite: { id: 2 }, Transform: {} } }] }, null],
		scenes: [
			{
				entities: [
					{ id: 1, name: "Floor", components: { Solid: {}, TileMap: { tiles: "0,2", data: "0,1,-1;1,,0", } , Transform: {} } },
					{ id: 2, name: "Block", components: { Solid: {}, Sprite: { id: 0 }, Transform: {} } },
					{ id: 3, name: "Free", components: { TileMap: { data: "9,9" }, Transform: {} } },
				],
			},
		],
	};
	out.migrated = migrate.migrateV1(v1);
	out.migratedProject = project.serializeProject(project.deserializeProject(v1));
	out.v1Untouched = JSON.stringify(v1).length;

	// --- Assets.
	const img = assets.createImage(Uint8Array.from({ length: 256 }, (_, i) => i % 32), true);
	const map = assets.createMap(5, 4);
	map.cells[3] = 7;
	map.objects.push({ prefab: 1, x: 2, y: 3 });
	out.assetRoundTrip = [img, map].map((a) => assets.serializeAsset(assets.cloneAsset(a)));
	out.assetSame = [assets.sameAsset(img, assets.cloneAsset(img)), assets.sameAsset(map, img), assets.sameAsset(null, null), assets.sameAsset(img, null)];
	const resized = assets.cloneAsset(map);
	assets.resizeMap(resized, 3, 6);
	out.resized = assets.serializeAsset(resized);
	out.assetKinds = [assets.isImage(img), assets.isMap(img), assets.isImage(null), assets.isMap(map), assets.cloneAsset(undefined)];
	out.assetLimits = [assets.MAX_ASSETS, assets.MAX_PREFABS, assets.ASSET_SIZE, assets.MAX_MAP_SIZE, assets.DEFAULT_MAP_WIDTH, assets.DEFAULT_MAP_HEIGHT, assets.EMPTY_CELL, assets.createAssets().length];

	// --- Problem checker.
	const { scene: messy } = messyScene(core);
	const checkOptions = (p) => ({
		isImage: (i) => i === 1 || i === 2,
		getMap: (i) => (i === 3 ? p.assets[3] : null),
		sceneCount: 2,
		hasPrefab: (i) => i === 0,
		label: (id) => messy.names.get(id) ?? `Entity ${id}`,
	});
	const messyProject = { assets: Array(256).fill(null) };
	messyProject.assets[3] = assets.createMap(3, 3);
	messyProject.assets[3].objects.push({ prefab: 7, x: 0, y: 0 });
	messy.world.spawn({ Transform: {}, TileMap: { id: 3 } });
	out.problems = check.checkWorld(messy.world, messy, checkOptions(messyProject));
	out.noProblems = check.checkWorld(core.project.createScene().world, core.project.createScene(), checkOptions(messyProject));
	const good = sample.scenes[0];
	out.sampleProblems = check.checkWorld(good.world, good, { ...checkOptions(sample), getMap: () => null, isImage: (i) => sample.assets[i]?.type === "image", hasPrefab: (i) => Boolean(sample.prefabs[i]), sceneCount: 3, label: (id) => good.names.get(id) ?? `Entity ${id}` });

	// --- Hierarchy and scene copying.
	const h = core.project.createScene();
	const mk = (parent) => h.world.spawn({ Transform: { x: 1, y: 2 }, ...(parent ? { Parent: { id: parent } } : {}) });
	const root = mk();
	const kidA = mk(root);
	const kidB = mk(root);
	const grand = mk(kidB);
	const other = mk();
	out.children = [hierarchy.childrenOf(h.world, h.Parent, 0), hierarchy.childrenOf(h.world, h.Parent, root), hierarchy.childrenOf(h.world, h.Parent, grand)];
	out.treeIds = hierarchy.treeIds(h.world, h.Parent, root);
	out.worldPosition = [grand, kidA, other, 0].map((id) => hierarchy.worldPosition(h.world, h, id));
	const copy = core.project.createScene();
	const mapping = sceneApi.cloneEntities(h.world, copy.world);
	out.clone = { map: [...mapping], world: dumpWorld(copy.world) };
	const serialized = sceneApi.serialize(h.world, [kidB, grand]);
	const inst = sceneApi.instantiate(copy.world, serialized);
	out.instantiate = { serialized, map: [...inst.map], roots: inst.roots };
	out.despawned = hierarchy.despawnTree(h.world, h.Parent, root);
	out.afterDespawn = dumpWorld(h.world);

	// --- World behavior.
	const w = core.project.createScene().world;
	out.worldErrors = {
		unknownComponent: errorOf(() => w.spawn({ Nope: {} })),
		unknownField: errorOf(() => w.spawn({ Transform: { z: 1 } })),
		dead: errorOf(() => w.despawn(5)),
		noComponent: (() => {
			const id = w.spawn();
			return errorOf(() => w.getComponent(id, "Transform"));
		})(),
		capacity: (() => {
			try {
				for (let i = 0; i < 1000; i++) w.spawn();
				return "no error";
			} catch (error) {
				return `${error.constructor.name}: ${error.message} after ${w.query([]).length}`;
			}
		})(),
	};
	out.componentNames = w.componentNames();

	// --- Slots, parsing, signals, labels.
	out.slots = { Sound: slots.slotNames("Sound"), Transform: slots.slotNames("Transform"), base: ["Sound 3", "Sound", "Top-down", "Text 4", "Text 5", "Door 2"].map(slots.baseName), multiple: slots.MULTIPLE };
	out.parse = {
		list: ["", "1,2, 3", " , 4,x,5 ", "1e2,-3"].map((t) => parse.parseList(t)),
		grid: ["", "1,2;3,,x", "1,2\n\n-1,4;"].map((t) => parse.parseGrid(t)),
	};
	out.signals = { SIGNALS: signals.SIGNALS, names: signals.SIGNAL_NAMES, self: signals.SELF, field: signals.targetField("hit"), parsed: signals.parseSignalNames(" a, ,b ,c") };
	out.labels = ["scale_x", "id", "xp", "respawn_delay", "on", "next_level"].map(labels.titleCase);

	// --- Transitions.
	const draws = {};
	for (const [name, effect] of Object.entries(transitions.TRANSITIONS)) {
		for (const mode of ["in", "out"]) {
			for (const progress of [0, 0.3, 0.77, 1, 1.5, -1]) {
				const calls = [];
				const gfx = { drawRect: (...a) => calls.push(a) };
				transitions.drawTransition(gfx, { effect: name, time: 1, color: 9 }, progress, mode);
				draws[`${name}/${mode}/${progress}`] = { label: effect.label, count: calls.length, calls: calls.slice(0, 25) };
			}
		}
	}
	out.transitionDraws = draws;
	out.transitionDefaults = [transitions.createTransitions(), transitions.DEFAULT_COLOR, transitions.MAX_TIME];
	out.transitionErrors = [null, { effect: "x" }, { effect: "fade", time: "1", color: 3 }, { effect: "fade", time: 1, color: 32 }, { effect: "fade", time: 11, color: 3 }].map((t) => errorOf(() => transitions.parseTransition(t)));
	out.transitionParsed = transitions.parseTransition({ effect: "circle", time: 2, color: 4, extra: 1 });

	// --- Graphics constants and the drawing systems' bookkeeping.
	out.graphics = [core.graphics.WIDTH, core.graphics.HEIGHT, core.graphics.PALETTE_SIZE, core.graphics.PALETTE];
	out.limits = [core.project.MAX_SCENES, core.project.MAX_PREFABS];
	out.hasSystems = typeof core.systems.registerSystems;
	return out;
}

export async function runZip(core) {
	const files = [
		{ name: "game.json", data: new TextEncoder().encode(JSON.stringify({ a: [1, 2, 3], text: "héllo ".repeat(200) })) },
		{ name: "empty.txt", data: new Uint8Array(0) },
	];
	const packed = await core.zip.zip(files);
	const unpacked = await core.zip.unzip(packed.buffer.slice(packed.byteOffset, packed.byteOffset + packed.byteLength));
	const sample = sampleProject(core);
	const neph = await core.project.exportNeph(sample);
	const imported = await core.project.importNeph(neph.buffer.slice(neph.byteOffset, neph.byteOffset + neph.byteLength));
	const fail = async (buffer) => {
		try {
			await core.project.importNeph(buffer);
			return "no error";
		} catch (error) {
			return error.message;
		}
	};
	const notJson = await core.zip.zip([{ name: "game.json", data: new TextEncoder().encode("{") }]);
	const wrongName = await core.zip.zip([{ name: "other.json", data: new TextEncoder().encode("{}") }]);
	return {
		names: [...unpacked.keys()],
		text: new TextDecoder().decode(unpacked.get("game.json")),
		emptyLength: unpacked.get("empty.txt").length,
		importedMatches: JSON.stringify(core.project.serializeProject(imported)) === JSON.stringify(core.project.serializeProject(sample)),
		errors: [
			await fail(new TextEncoder().encode("not a zip at all, definitely not").buffer),
			await fail(notJson.buffer.slice(notJson.byteOffset, notJson.byteOffset + notJson.byteLength)),
			await fail(wrongName.buffer.slice(wrongName.byteOffset, wrongName.byteOffset + wrongName.byteLength)),
		],
	};
}
