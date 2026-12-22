#!/usr/bin/env bun
// Summarise a sweeper findings.jsonl: shape hit rates, hosts found, NEW hosts
// (not in the ledger), and probe results. Prints a table that answers the
// objective's closing question: does the suite flag files with working keys,
// and does the sweeper find hosts the ledger does not know?
//
// Usage: bun scripts/keyregex-summary.mjs /tmp/opencode/gh-sweep/findings.jsonl
import sourcesFile from "../src/sources.js" with { type: "text" };

const path = process.argv[2] ?? "/tmp/opencode/gh-sweep/findings.jsonl";
const fs = await import("node:fs");

const KNOWN_HOSTS = new Set(
  [...sourcesFile.matchAll(/https:\/\/([a-z0-9.-]+)/g)].map((m) => m[1].toLowerCase())
);

const lines = fs.existsSync(path)
  ? fs.readFileSync(path, "utf8").split("\n").filter(Boolean)
  : [];
const findings = lines.map((l) => JSON.parse(l));

console.log(`findings: ${findings.length} files\n`);

const shapeCounts = new Map();
const hostCounts = new Map();
const newHosts = new Map();
for (const f of findings) {
  for (const s of f.shapes ?? []) shapeCounts.set(s, (shapeCounts.get(s) ?? 0) + 1);
  for (const h of f.hosts ?? []) hostCounts.set(h, (hostCounts.get(h) ?? 0) + 1);
  for (const h of f.newHosts ?? []) {
    const e = newHosts.get(h) ?? { files: [], keys: 0, probe: null };
    e.files.push(`${f.repo} ${f.path}`);
    e.keys += (f.keys ?? []).length;
    if (f.probe) e.probe = f.probe;
    newHosts.set(h, e);
  }
}

console.log("--- shapes that fired ---");
for (const [s, n] of [...shapeCounts].sort((a, b) => b[1] - a[1])) console.log(`  ${s.padEnd(20)} ${n} files`);

console.log("\n--- hosts referenced by downloaded files ---");
for (const [h, n] of [...hostCounts].sort((a, b) => b[1] - a[1]).slice(0, 20)) {
  console.log(`  ${h.padEnd(40)} ${n} files ${KNOWN_HOSTS.has(h) ? "" : " <- NEW"}`);
}

console.log(`\n--- NEW hosts (not in ledger): ${newHosts.size} ---`);
for (const [h, e] of newHosts) {
  console.log(`  ${h}`);
  for (const f of e.files.slice(0, 3)) console.log(`      ${f}`);
  console.log(`      keys: ${e.keys} | probe: ${e.probe ? `models=${e.probe.models} chat=${e.probe.chat}` : "not probed"}`);
}
