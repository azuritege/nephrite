// Record the expected results from a core folder:  node tests/record.mjs <core folder>
// The result is saved as tests/golden.json, which core.test.js compares against.
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { runAll } from "./support/run-all.js";

const root = process.argv[2];
if (!root) throw new Error("Pass the core folder to record");
const result = await runAll(root);
writeFileSync(fileURLToPath(new URL("./golden.json", import.meta.url)), JSON.stringify(result));
console.log("recorded", Object.keys(result.plays).length, "games");
