import { titleCase } from "../labels.js";
import { parseList } from "./parse.js";
import { SELF, SIGNALS, SIGNAL_NAMES, parseSignalNames, targetField } from "./signals.js";
import { slotNames } from "./slots.js";

/** Components that look for objects by a tag field. An empty tag means the player. */
const TAG_REFERENCES = [
	["Chase", "tag"],
	["Hazard", "tag"],
	["Collectible", "tag"],
	["Checkpoint", "tag"],
	["Goal", "tag"],
	["Trigger", "tag"],
	["Camera", "target_tag"],
];

/** Components that react to signals, listed by their `on` field. */
const LISTENERS = [...slotNames("Sound"), ...slotNames("Particles"), "Shake"];

/**
 * Look for problems in a world, such as sprites with nothing to draw or tags
 * that nothing has. Each rule below looks at one object and reports what is
 * wrong with it, so a new rule is one new function in `RULES`.
 * @param {import("./index.js").World} world
 * @param {Record<string, Record<string, ArrayLike<number | string>>>} components Component arrays by name.
 * @param {{ isImage: (index: number) => boolean, getMap: (index: number) => import("../assets.js").MapAsset | null, sceneCount: number, hasPrefab: (index: number) => boolean, label: (id: number) => string }} options
 * @returns {{ level: "error" | "warning", message: string }[]}
 */
export function checkWorld(world, components, { isImage, getMap, sceneCount, hasPrefab, label }) {
	const problems = [];
	const report = (level, id, message) =>
		problems.push({ level, message: id == null ? message : `${label(id)}: ${message}` });
	const has = (id, name) => world.hasComponent(id, name);

	const ids = [...world.query([])].sort((a, b) => a - b);
	const tags = new Set(ids.filter((id) => has(id, "Tag")).map((id) => components.Tag.name[id]));
	const keyTags = new Set(ids.filter((id) => has(id, "Key")).map((id) => components.Key.tag[id]));
	const doorTags = new Set(ids.filter((id) => has(id, "Door")).map((id) => components.Door.tag[id]));
	const cameras = ids.filter((id) => has(id, "Camera"));
	const hasPlayer = ids.some((id) => has(id, "Platformer") || has(id, "Top-down"));
	const c = components;
	const scene = { c, has, tags, keyTags, doorTags, cameras, hasPlayer, report, isImage, getMap, sceneCount, hasPrefab };

	for (const id of ids) for (const rule of RULES) rule(id, scene);
	if (cameras.length > 1) report("warning", null, `There are ${cameras.length} Cameras; only one is expected.`);
	return problems;
}

/** Each rule is `(id, scene) => void` and calls `scene.report(level, id, message)`. They run in this order for every object. */
const RULES = [
	function sprites(id, { c, has, report, isImage }) {
		if (!has(id, "Sprite")) return;
		if (!has(id, "Transform")) report("error", id, "has a Sprite but no Transform, so it is never drawn.");
		if (!isImage(c.Sprite.id[id])) report("error", id, `Sprite id ${c.Sprite.id[id]} is not an image.`);
	},

	function tileMaps(id, { c, has, report, getMap, hasPrefab }) {
		if (!has(id, "TileMap")) return;
		if (!has(id, "Transform")) report("error", id, "has a TileMap but no Transform, so it is never drawn.");
		const map = getMap(c.TileMap.id[id]);
		if (!map) report("error", id, `TileMap id ${c.TileMap.id[id]} is not a map.`);
		const missing = new Set((map?.objects ?? []).map((object) => object.prefab).filter((index) => !hasPrefab(index)));
		for (const prefab of missing) report("error", id, `its map places prefab ${prefab}, which does not exist.`);
	},

	function depth(id, { has, report }) {
		if (has(id, "Z") && !has(id, "Sprite") && !has(id, "TileMap")) {
			report("warning", id, "has a Z, but only a Sprite or TileMap is drawn by it.");
		}
	},

	function animators(id, { has, report }) {
		if (has(id, "Animator") && !has(id, "Sprite")) report("error", id, "has an Animator but no Sprite.");
	},

	function movement(id, { has, report }) {
		if (has(id, "Platformer") && has(id, "Top-down")) report("error", id, "has both Platformer and Top-down movement.");
	},

	function goals(id, { c, has, report, sceneCount }) {
		if (has(id, "Goal") && c.Goal.scene[id] >= sceneCount) {
			report("error", id, `Goal scene ${c.Goal.scene[id]} does not exist; the project has ${sceneCount}.`);
		}
	},

	function spawners(id, { c, has, report, hasPrefab }) {
		for (const slot of slotNames("Spawner")) {
			if (has(id, slot) && !hasPrefab(c[slot].prefab[id])) {
				report("error", id, `${slot} prefab ${c[slot].prefab[id]} does not exist.`);
			}
		}
	},

	function health(id, { c, has, report }) {
		if (!has(id, "Health")) return;
		if (c.Health.value[id] > c.Health.max[id]) report("warning", id, "Health value is above its max.");
		if (c.Health.max[id] <= 0) report("warning", id, "Health max is 0, so it is destroyed as soon as the game starts.");
	},

	function shakes(id, { c, has, report }) {
		if (has(id, "Shake") && (c.Shake.strength[id] <= 0 || c.Shake.duration[id] <= 0)) {
			report("warning", id, "Shake needs both Strength and Duration above 0, or it never shakes.");
		}
	},

	function particleEmitters(id, { c, has, report }) {
		for (const slot of slotNames("Particles")) {
			if (has(id, slot) && c[slot].count[id] === 0) report("warning", id, `${slot} has a Count of 0, so it makes no particles.`);
			if (has(id, slot) && c[slot].interval[id] > 0 && !has(id, "Transform")) {
				report("warning", id, `${slot} has an Interval but the object has no Transform, so it never emits.`);
			}
		}
	},

	function parallax(id, { has, report, cameras }) {
		if (has(id, "Parallax") && cameras.length === 0) report("warning", id, "has Parallax, but there is no Camera.");
	},

	function parallaxRepeat(id, { c, has, report }) {
		if (!has(id, "Parallax") || (c.Parallax.repeat_x[id] === 0 && c.Parallax.repeat_y[id] === 0)) return;
		if (!has(id, "Sprite") && !has(id, "TileMap")) report("warning", id, "Parallax repeats, but there is no Sprite or TileMap to repeat.");
	},

	function tagReferences(id, { c, has, report, tags, hasPlayer }) {
		for (const [name, field] of TAG_REFERENCES.flatMap(([base, f]) => slotNames(base).map((slot) => [slot, f]))) {
			if (!has(id, name)) continue;
			const tag = c[name][field][id];
			if (tag === "") {
				if (!hasPlayer) report("warning", id, `${name} looks for the player, but nothing has Platformer or Top-down movement.`);
			} else if (!tags.has(tag)) {
				report("warning", id, `${name} looks for the tag "${tag}", but no object has it.`);
			}
		}
	},

	function signalTargets(id, { c, has, report, tags }) {
		for (const [name, signals] of Object.entries(SIGNALS).flatMap(([base, list]) => slotNames(base).map((slot) => [slot, list]))) {
			if (!has(id, name)) continue;
			for (const signal of signals) {
				for (const tag of parseSignalNames(c[name][targetField(signal)][id])) {
					if (tag !== SELF && !tags.has(tag)) {
						report("warning", id, `${name} sends "${signal}" to the tag "${tag}", but no object has it.`);
					}
				}
			}
		}
	},

	function listeners(id, { c, has, report }) {
		for (const name of LISTENERS) {
			if (!has(id, name)) continue;
			for (const signal of parseSignalNames(c[name].on[id])) {
				if (!SIGNAL_NAMES.includes(signal)) report("warning", id, `${name} listens for "${signal}", which no component sends.`);
			}
		}
	},

	function particleImages(id, { c, has, report, isImage }) {
		for (const slot of slotNames("Particles")) {
			if (!has(id, slot)) continue;
			for (const image of parseList(c[slot].images[id])) {
				if (!isImage(image)) report("error", id, `${slot} image ${image} is not an image.`);
			}
		}
	},

	function doorsAndKeys(id, { c, has, report, keyTags, doorTags }) {
		if (has(id, "Door") && !keyTags.has(c.Door.tag[id])) report("warning", id, `Door "${c.Door.tag[id]}" has no matching Key.`);
		if (has(id, "Key") && !doorTags.has(c.Key.tag[id])) report("warning", id, `Key "${c.Key.tag[id]}" has no matching Door.`);
	},
];
