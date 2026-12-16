// Compares the core against tests/golden.json, which was recorded from the
// original implementation. Run with `npm test`. If a change to behavior is
// intended, re-record with `node tests/record.mjs src/core`.
import { deepStrictEqual, strictEqual } from "node:assert";
import { readFileSync } from "node:fs";
import { describe, it, before } from "node:test";
import { fileURLToPath } from "node:url";
import { runAll } from "./support/run-all.js";

const golden = JSON.parse(readFileSync(new URL("./golden.json", import.meta.url), "utf8"));
const root = fileURLToPath(new URL("../src/core", import.meta.url));

let actual;
before(async () => {
	actual = await runAll(root);
});

describe("games play exactly as before", () => {
	for (const name of Object.keys(golden.plays)) {
		it(name, () => {
			const want = golden.plays[name];
			const got = actual.plays[name];
			const frame = want.frames.findIndex((hash, i) => hash !== got.frames[i]);
			if (frame >= 0) {
				const near = Object.keys(want.keep).map(Number).filter((f) => f >= frame).sort((a, b) => a - b)[0];
				strictEqual(frame, -1, `first difference at frame ${frame} (compare to the kept snapshot at frame ${near})`);
			}
			deepStrictEqual(got, want);
		});
	}
});

describe("everything else behaves as before", () => {
	for (const key of Object.keys(golden.statics)) {
		it(key, () => deepStrictEqual(actual.statics[key], golden.statics[key]));
	}
	it("zip and .neph files", () => deepStrictEqual(actual.zip, golden.zip));
	it("has no extra results", () => deepStrictEqual(Object.keys(actual.statics), Object.keys(golden.statics)));
});
