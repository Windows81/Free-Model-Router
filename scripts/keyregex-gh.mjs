#!/usr/bin/env bun
// Launch the key-shape suite on GitHub code search and harvest NEW hosts.
//
// Pipeline per shape query:
//   1. ghcs search, parse rows (repo, path)
//   2. download each promising file
//   3. guarded suite (scan) extracts the matched key token(s)
//   4. host extractor pulls baseURL/api/url values out of the same file
//   5. diff hosts against the known ledger list -> NEW hosts
//   6. probe each new host with the file's own key: GET /v1/models, then a
//      tiny chat completion (max_tokens 5) if models answers
//   7. record working key+host pairs in findings.jsonl
//
// A file that points at a gateway we have never seen is exactly the lead this
// is for: the suite matched the key SHAPE, the file names the HOST, and the
// probe decides whether the pair works.
//
// Usage: bun scripts/keyregex-gh.mjs [outdir] [--limit N] [--probe]
import { GH, gh_query, scan } from "../src/key-regex.js";
import sourcesFile from "../src/sources.js" with { type: "text" };

const OUT = process.argv[2] ?? "/tmp/opencode/gh-sweep";
const LIMIT = 8; // files to download per shape
const PROBE = process.argv.includes("--probe");
const fs = await import("node:fs");
fs.mkdirSync(OUT, { recursive: true });

// Known hosts from the ledger, for the NEW-host diff.
const KNOWN_HOSTS = new Set(
  [...sourcesFile.matchAll(/https:\/\/([a-z0-9.-]+)/g)].map((m) => m[1].toLowerCase())
);

const spawn = async (cmd, args) => {
  const p = Bun.spawn([cmd, ...args], { stdout: "pipe", stderr: "pipe" });
  const [stdout, stderr] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text()]);
  return { code: await p.exited, stdout, stderr };
};

const parseGhcs = (out) => {
  const rows = [];
  const lines = out.split("\n");
  let cur = null;
  for (const line of lines) {
    const m = line.match(/^\s*(\d+)\.\s+([^\s]+)\s+\(([^)]*)\)\s*$/);
    if (m) { cur = { repo: m[2], lang: m[3], path: null }; rows.push(cur); continue; }
    const pm = line.match(/^\s{3}([^|].+)$/);
    if (pm && cur && cur.path === null) cur.path = pm[1].trim();
  }
  return rows;
};

// Host extractor: any URL in the file, plus any value that sits next to a
// base-url-ish key name. Returns hostnames, most-plausible first.
const extractHosts = (text) => {
  const hosts = [];
  const urlRe = /(?:baseURL|base_url|baseUrl|apiUrl|api_url|api|url|endpoint|host|domain|gateway)\s*[:=]\s*["'](?:https?:\/\/)?([a-z0-9.-]+\.[a-z]{2,}(?::\d+)?)["']/gi;
  let m;
  while ((m = urlRe.exec(text))) {
    const h = m[1].toLowerCase().replace(/\/.*$/, "");
    if (h.includes(".") && !h.includes("localhost") && !hosts.includes(h)) hosts.push(h);
  }
  // bare https:// hosts not already caught
  for (const m of text.matchAll(/https?:\/\/([a-z0-9.-]+\.[a-z]{2,}(?::\d+)?)/gi)) {
    const h = m[1].toLowerCase().replace(/\/.*$/, "");
    if (h.includes(".") && !h.includes("localhost") && !hosts.includes(h)) hosts.push(h);
  }
  return hosts;
};

const probeHost = async (host, key) => {
  const bases = [`https://${host}/v1`, `https://${host}/api/v1`, `https://${host}/api`];
  for (const base of bases) {
    try {
      const models = await fetch(`${base}/models`, {
        headers: { Authorization: `Bearer ${key}`, "User-Agent": "Mozilla/5.0" },
        signal: AbortSignal.timeout(12000),
      });
      if (models.ok) {
        const list = (await models.json().catch(() => ({})))?.data;
        const n = Array.isArray(list) ? list.length : "?";
        const chat = await fetch(`${base}/chat/completions`, {
          method: "POST",
          headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
          body: JSON.stringify({ model: list?.[0]?.id ?? "auto", messages: [{ role: "user", content: "hi" }], max_tokens: 5 }),
          signal: AbortSignal.timeout(20000),
        });
        return { status: chat.status, models: n, chat: chat.ok ? "200" : `${chat.status}` };
      }
    } catch {}
  }
  return null;
};

const findings = [];
const newHostPairs = new Map(); // host -> { keys: Set, repos: Set }
const findingsPath = `${OUT}/findings.jsonl`;
const appendFinding = (f) => {
  findings.push(f);
  fs.appendFileSync(findingsPath, JSON.stringify(f) + "\n");
};

for (const [shape, re] of GH) {
  const query = gh_query(shape);
  const { stdout } = await spawn("ghcs", ["--limit", "10", query]);
  const countMatch = stdout.match(/result_count=(\d+)/);
  const count = countMatch ? countMatch[1] : "?";
  console.log(`\n=== ${shape}: ${count} results`);
  const rows = parseGhcs(stdout);
  if (!rows.length) { console.log("  (no rows)"); continue; }
  for (const row of rows.slice(0, LIMIT)) {
    const path = row.path ?? "";
    // No file-type filter: GitHub code search only returns textual files, so
    // every result is a candidate. scan() decides whether it holds a key.
    const raw = `https://raw.githubusercontent.com/${row.repo}/main/${path.split("/").map(encodeURIComponent).join("/")}`;
    let body = null;
    try { const r = await fetch(raw); if (r.ok) body = await r.text(); } catch {}
    if (!body) {
      const raw2 = raw.replace("/main/", "/master/");
      try { const r = await fetch(raw2); if (r.ok) body = await r.text(); } catch {}
    }
    if (!body) continue;
    const guarded = scan(body, "all");
    const keys = [...new Set(guarded.map((h) => h.match))];
    const hosts = extractHosts(body);
    const fname = `${shape}-${row.repo.replace("/", "_")}-${path.replace(/[^A-Za-z0-9.-]+/g, "_")}`.slice(0, 120);
    fs.writeFileSync(`${OUT}/${fname}`, body);
    const newHosts = hosts.filter((h) => !KNOWN_HOSTS.has(h));
    console.log(`  ${row.repo} ${path} | shapes=${[...new Set(guarded.map(h=>h.shape))].join(",") || "clean"} | keys=${keys.length} | hosts=${hosts.join(",") || "-"} | NEW=${newHosts.join(",") || "-"}`);
    for (const host of newHosts) {
      const pair = newHostPairs.get(host) ?? { keys: new Set(), repos: new Set() };
      keys.forEach((k) => pair.keys.add(k));
      pair.repos.add(`${row.repo} ${path}`);
      newHostPairs.set(host, pair);
    }
    findings.push({ shape, repo: row.repo, path, shapes: guarded.map((h) => h.shape), keys, hosts, newHosts, count });
    appendFinding(findings[findings.length - 1]);
  }
}

if (PROBE) {
  console.log(`\n=== probing ${newHostPairs.size} new hosts ===`);
  for (const [host, pair] of newHostPairs) {
    const key = [...pair.keys][0];
    const result = await probeHost(host, key);
    console.log(`  ${host} (${pair.repos.size} file(s)): ${result ? `ALIVE models=${result.models} chat=${result.chat}` : "dead/closed"}`);
    if (result) {
      const f = findings.find((x) => x.newHosts.includes(host));
      if (f) f.probe = result;
    }
  }
}

fs.writeFileSync(`${OUT}/findings.jsonl`, findings.map((f) => JSON.stringify(f)).join("\n") + (findings.length ? "\n" : ""));
console.log(`\nfindings written to ${OUT}/findings.jsonl (${findings.length} files, ${newHostPairs.size} new hosts)`);
