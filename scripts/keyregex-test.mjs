#!/usr/bin/env bun
// Validate the family-agnostic key-shape regex suite:
//   1. Recall: every ledger key in keys.json matches at least one shape.
//   2. Provenance corpus: every downloaded positive file is flagged.
//   3. Precision: foreign-shape decoys must stay clean in BOTH tiers;
//      same-shape decoys (dead/foreign keys whose shape IS a working
//      family's) may match and are reported per shape.
//
// Usage: bun scripts/keyregex-test.mjs [corpusdir]
import keysFile from "../keys.json";
import { STRICT, ALL, scan } from "../src/key-regex.js";

const CORPUS = process.argv[2] ?? "/tmp/opencode/keyregex-corpus";
const fs = await import("node:fs");

const STRICT_NAMES = new Set(STRICT.map(([n]) => n));

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => {
  if (ok) { pass++; console.log(`  PASS ${name}${detail ? " — " + detail : ""}`); }
  else { fail++; console.log(`  FAIL ${name}${detail ? " — " + detail : ""}`); }
};

console.log("--- 1. Ledger recall (every key matches at least one shape) ---");
const missing = [];
for (const [provider, info] of Object.entries(keysFile)) {
  for (const keyEntry of info.keys ?? []) {
    const k = String(keyEntry.value ?? "");
    if (!k) continue;
    if (!ALL.some(([, re]) => re.test(k))) missing.push(`${provider}:${k.slice(0, 8)}`);
  }
}
check(`all ${ALL.length} shapes, ledger keys all matched`, missing.length === 0,
  missing.length ? `unmatched: ${missing.join(", ")}` : "");

console.log("--- 2. Positive provenance corpus ---");
const posDir = `${CORPUS}/positive`;
const posFiles = fs.existsSync(posDir) ? fs.readdirSync(posDir) : [];
let flagged = 0, onlyLoose = 0;
const shapeCounts = new Map();
for (const fname of posFiles) {
  const text = fs.readFileSync(`${posDir}/${fname}`, "utf8");
  const hits = scan(text, "all");
  const shapes = [...new Set(hits.map((h) => h.shape))];
  for (const s of shapes) shapeCounts.set(s, (shapeCounts.get(s) ?? 0) + 1);
  if (hits.length > 0) {
    flagged++;
    if (!hits.some((h) => STRICT_NAMES.has(h.shape))) onlyLoose++;
  } else {
    check(`unflagged: ${fname.slice(0, 70)}`, false, "no shape fired");
  }
}
check(`positive files flagged (${flagged}/${posFiles.length})`, flagged === posFiles.length,
  `${posFiles.length - flagged} unflagged`);
check(`strict shapes cover corpus (${posFiles.length - onlyLoose}/${posFiles.length})`, onlyLoose <= 2,
  `${onlyLoose} files flagged only by loose shapes`);
console.log(`  shapes seen in corpus: ${[...shapeCounts.entries()].map(([s, n]) => `${s}(${n})`).join(" ")}`);

console.log("--- 3. Negative corpus ---");
const foreignDir = `${CORPUS}/negative/foreign`;
const sameDir = `${CORPUS}/negative/same-shape`;
const list = (dir) => fs.existsSync(dir) ? fs.readdirSync(dir) : [];

let foreignHits = 0;
for (const fname of list(foreignDir)) {
  const text = fs.readFileSync(`${foreignDir}/${fname}`, "utf8");
  const hits = scan(text, "all");
  if (hits.length) {
    foreignHits++;
    console.log(`  FP? ${fname}: ${hits.map((h) => h.shape).join(",")}`);
  }
}
check(`foreign decoys clean (${foreignHits}/${list(foreignDir).length} hit)`, foreignHits === 0,
  `${foreignHits} foreign decoys matched`);

for (const fname of list(sameDir)) {
  const text = fs.readFileSync(`${sameDir}/${fname}`, "utf8");
  const hits = scan(text, "all");
  console.log(`  same-shape ${fname}: ${hits.length ? hits.map((h) => h.shape).join(",") : "clean"}`);
}

console.log(`\n=== ${pass} passed, ${fail} failed ===`);
process.exit(fail ? 1 : 0);
