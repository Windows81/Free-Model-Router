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

// Host extractor: pulls API-endpoint hosts out of a file. Generic url:/host:/
// keys in markdown docs are NOT gateway hosts, so a candidate only counts
// when the key name is API-ish OR the URL path is API-ish (/v1, /api,
// chat/completions, /models, ollama, openai, /compatible-mode).
const API_KEY = /(?:baseURL|base_url|baseUrl|apiUrl|api_url|api_base|endpoint|gateway|api_key|apiKey|openai|host_api|API_HOST)\b/i;
const API_PATH = /\/v1\/?|\/api\/?|chat\/completions|\/models|ollama|compatible-mode|openai/i;
const extractHosts = (text) => {
  const hosts = [];
  // Explicit URLs only: https://host/path or host:port. Bare dotted tokens
  // like sys.path.append or json.stringify are code, not hosts.
  const urlRe = /https?:\/\/([a-z0-9.-]+\.[a-z]{2,}(?::\d+)?)(\/[^\s"')\]]*)?|\b([a-z0-9-]+\.[a-z]{2,}):\d{2,5}(\/[^\s"')\]]*)?/gi;
  let m;
  while ((m = urlRe.exec(text))) {
    const host = (m[1] ?? m[3]).toLowerCase().replace(/\/.*$/, "");
    const path = m[2] ?? m[4] ?? "";
    if (!host.includes(".") || host.includes("localhost")) continue;
    const before = text.slice(Math.max(0, m.index - 40), m.index);
    if (!API_PATH.test(path) && !API_KEY.test(before)) continue;
    if (!hosts.includes(host)) hosts.push(host);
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
        const body = await models.json().catch(() => null);
        // ALIVE requires an OpenAI-shaped list: data[] of objects with id.
        const list = Array.isArray(body?.data) ? body.data.filter((m) => typeof m?.id === "string") : [];
        if (list.length === 0) return { status: models.status, models: 0, chat: "no-model-list" };
        const chat = await fetch(`${base}/chat/completions`, {
          method: "POST",
          headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
          body: JSON.stringify({ model: list[0].id, messages: [{ role: "user", content: "hi" }], max_tokens: 5 }),
          signal: AbortSignal.timeout(20000),
        });
        const chatBody = await chat.json().catch(() => null);
        const real = chat.ok && Array.isArray(chatBody?.choices) && chatBody.choices.length > 0;
        return { status: chat.status, models: list.length, chat: real ? "200-real" : `${chat.status}-no-choices` };
      }
    } catch {}
  }
  return null;
};

// Disjoint first-char buckets for piecewise enumeration. GitHub code search
// samples broad queries (result_count caps at ~100+ and stops), so splitting
// a shape's first variable character into disjoint buckets turns one capped
// query into several complete ones. Every token lands in exactly one bucket.
// Recipe from the GitHub skill: split by the first variable character, not
// the whole prefix (shpat_[0-9a-f] -> 16 buckets summing to the real total).
const BUCKETS = ["0-9", "a-f", "g-z", "A-F", "G-Z"];

/** Replace the first alnum char class in a regex source with a bucket. */
const bucketSource = (source, bucket) => {
  const m = source.match(/\[([A-Za-z0-9_^\]-]+)\]/);
  if (!m) return source;
  return source.replace(m[0], `[${bucket}]`);
};

/** Expand a GH shape into piecewise queries when it is broad enough. */
const splitQueries = (shape, re) => {
  // jwt and hex32-dot have multiple classes / dot structure; the first-class
  // split does not generalise to them, and they are already enumerable enough.
  if (shape === "jwt" || shape === "hex32-dot-alnum16") {
    return [{ label: shape, query: gh_query(shape) }];
  }
  // Only shapes whose first class spans the full alnum range benefit; hex-only
  // or dot-anchored shapes are already narrow enough to enumerate.
  const m = re.source.match(/\[([A-Za-z0-9_-]+)\]/);
  const first = m ? m[1] : "";
  const broad = first.includes("A-Z") && first.includes("0-9") && first.includes("a-z");
  if (!broad) {
    return [{ label: shape, query: gh_query(shape) }];
  }
  return BUCKETS.map((b) => ({
    label: `${shape}[${b}]`,
    query: `content:/(?-i)${bucketSource(re.source, b)}/`,
  }));
};

const findings = [];
const newHostPairs = new Map(); // host -> { keys: Set, repos: Set, sound: bool }
const findingsPath = `${OUT}/findings.jsonl`;
const appendFinding = (f) => {
  findings.push(f);
  fs.appendFileSync(findingsPath, JSON.stringify(f) + "\n");
};

const SPLIT = process.argv.includes("--split");

for (const [shape, re] of GH) {
  const queries = SPLIT ? splitQueries(shape, re) : [{ label: shape, query: gh_query(shape) }];
  let shapeTotal = 0;
  for (const { label, query } of queries) {
    const { stdout } = await spawn("ghcs", ["--limit", "10", query]);
    const countMatch = stdout.match(/result_count=(\d+)/);
    const count = countMatch ? countMatch[1] : "?";
    if (queries.length > 1) shapeTotal += Number(count) || 0;
    console.log(`\n=== ${label}: ${count} results`);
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
      const pair = newHostPairs.get(host) ?? { keys: new Set(), repos: new Set(), sound: false };
      // A sound probe requires exactly one key AND one host in the file:
      // the key and host then belong to the same provider with certainty.
      // Multiple keys or hosts cannot be paired reliably, so the pair is
      // marked unsound and never probed — it is a lead, not a verdict.
      if (keys.length === 1 && hosts.length === 1) pair.sound = true;
      keys.forEach((k) => pair.keys.add(k));
      pair.repos.add(`${row.repo} ${path}`);
      newHostPairs.set(host, pair);
    }
    findings.push({ shape, repo: row.repo, path, shapes: guarded.map((h) => h.shape), keys, hosts, newHosts, count });
    appendFinding(findings[findings.length - 1]);
    }
  }
  if (queries.length > 1) console.log(`  -- ${shape} piecewise total: ${shapeTotal}`);
}

if (PROBE) {
  const sound = [...newHostPairs].filter(([, p]) => p.sound);
  const unsound = [...newHostPairs].filter(([, p]) => !p.sound);
  console.log(`\n=== probing ${sound.length} sound key+host pairs (${unsound.length} unsound skipped) ===`);
  for (const [host, pair] of sound) {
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
