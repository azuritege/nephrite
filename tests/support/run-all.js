import { loadCore } from "./core.js";
import * as fakes from "./fakes.js";
import { dumpWorld, hash } from "./snapshot.js";
import { PLAY_SCENARIOS, runPlay } from "./scenarios.js";
import { runStatics, runZip } from "./statics.js";

/** Run every check against the core in `root` and return plain, comparable data. */
export async function runAll(root) {
	const core = await loadCore(root);
	const plays = {};
	for (const [name, spec] of Object.entries(PLAY_SCENARIOS)) {
		plays[name] = runPlay(core, spec, { hash, dumpWorld, fakes });
	}
	return JSON.parse(JSON.stringify({ plays, statics: runStatics(core), zip: await runZip(core) }, (_, v) => (typeof v === "number" && !Number.isFinite(v) ? String(v) : v)));
}
