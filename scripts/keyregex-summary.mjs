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

// Sound-pair verdict: only hosts whose file had exactly 1 key + 1 host are
// legitimate probe candidates. Everything else is a lead, not a verdict.
const sound = new Map();
for (const f of findings) {
  const keys = f.keys ?? [];
  const hosts = f.hosts ?? [];
  if (keys.length === 1 && hosts.length === 1) {
    const e = sound.get(hosts[0]) ?? { keys: [], repos: [] };
    e.keys.push(keys[0]);
    e.repos.push(`${f.repo} ${f.path}`);
    if (f.probe) e.probe = f.probe;
    sound.set(hosts[0], e);
  }
}
console.log(`\n--- SOUND pairs (1 key + 1 host, probeable): ${sound.size} ---`);
for (const [h, e] of sound) {
  const key = e.keys[0] ?? "";
  console.log(`  ${h.padEnd(44)} key=${key.slice(0, 16)}... probe=${e.probe ? `models=${e.probe.models} chat=${e.probe.chat}` : "not probed"}`);
  for (const r of e.repos.slice(0, 2)) console.log(`      ${r}`);
}

// Machine-readable verdict: write the sound pairs with probe results next to
// the findings file so downstream tooling can consume the yield directly.
const verdict = [...sound].map(([host, e]) => ({
  host,
  key: e.keys[0] ?? null,
  probe: e.probe ?? null,
  repos: e.repos.slice(0, 3),
}));
const verdictPath = path.replace(/findings\.jsonl$/, "verdict.json");
fs.writeFileSync(verdictPath, JSON.stringify(verdict, null, 1));
console.log(`\nverdict written to ${verdictPath} (${verdict.length} sound pairs)`);
