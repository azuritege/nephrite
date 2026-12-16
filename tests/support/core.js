import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

/** Load the public modules of a core folder, so the same tests can run on two versions of it. */
export async function loadCore(root) {
	const load = (file) => import(pathToFileURL(resolve(root, file)).href);
	const [project, assets, play, check, hierarchy, scene, slots, parse, signals, transitions, labels, migrate, zip, systems, graphics] =
		await Promise.all([
			"project.js",
			"assets.js",
			"play.js",
			"ecs/check.js",
			"ecs/hierarchy.js",
			"ecs/scene.js",
			"ecs/slots.js",
			"ecs/parse.js",
			"ecs/signals.js",
			"transitions.js",
			"labels.js",
			"migrate.js",
			"zip.js",
			"ecs/systems.js",
			"graphics.js",
		].map(load));
	return { project, assets, play, check, hierarchy, scene, slots, parse, signals, transitions, labels, migrate, zip, systems, graphics };
}
