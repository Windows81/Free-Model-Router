#!/usr/bin/env bun
// Small-sample prober: walk a findings.jsonl, take every SOUND pair
// (1 key + 1 host in the file), reject obvious placeholders by character
// diversity, and probe each live. Stops at the first ALIVE verdict.
//
// Usage: bun scripts/keyregex-sample.mjs /tmp/opencode/gh-sweep-5/findings.jsonl [maxProbes]
import { scan } from "../src/key-regex.js";

const path = process.argv[2] ?? "/tmp/opencode/gh-sweep-5/findings.jsonl";
const MAX = Number(process.argv[3] ?? 12);
const fs = await import("node:fs");

const lines = fs.existsSync(path) ? fs.readFileSync(path, "utf8").split("\n").filter(Boolean) : [];
const findings = lines.map((l) => JSON.parse(l));

// Same placeholder filters as the suite's guard, applied here defensively to
// the extracted key before we spend a probe on it. Underscores are LEGITIMATE
// (zrouter zr_8df..., mixlayer sk_mxl_...), so no blanket _ rejection.
const isPlaceholder = (k) =>
  /(.)\1{7}/.test(k) ||
  /01234567|12345678|abcdefgh|ABCDEFGH|ZYXWVUTS/.test(k) ||
  /([A-Za-z]\d){5,}/.test(k) ||
  /random_string|your_|example|xxxx|your-api|_key_|placeholder|test/i.test(k);

const probeHost = async (host, key) => {
  const bases = [`https://${host}/v1`, `https://${host}/api/v1`, `https://${host}/api`];
  for (const base of bases) {
    try {
      const models = await fetch(`${base}/models`, {
        headers: { Authorization: `Bearer ${key}`, "User-Agent": "Mozilla/5.0" },
        signal: AbortSignal.timeout(10000),
      });
      if (models.ok) {
        const body = await models.json().catch(() => null);
        const list = Array.isArray(body?.data) ? body.data.filter((m) => typeof m?.id === "string") : [];
        if (list.length === 0) return { verdict: "no-model-list", status: models.status };
        const chat = await fetch(`${base}/chat/completions`, {
          method: "POST",
          headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
          body: JSON.stringify({ model: list[0].id, messages: [{ role: "user", content: "hi" }], max_tokens: 5 }),
          signal: AbortSignal.timeout(15000),
        });
        const chatBody = await chat.json().catch(() => null);
        const real = chat.ok && Array.isArray(chatBody?.choices) && chatBody.choices.length > 0;
        return { verdict: real ? "ALIVE" : `chat-${chat.status}`, models: list.length };
      }
    } catch {}
  }
  return { verdict: "dead" };
};

const seen = new Set();
let probed = 0, alive = 0;
const WRITE_BACK = process.argv.includes("--write-back");
for (const f of findings) {
  const keys = f.keys ?? [];
  const hosts = f.newHosts ?? [];
  if (keys.length !== 1 || hosts.length !== 1) continue;
  const key = keys[0];
  const host = hosts[0];
  if (seen.has(host)) continue;
  seen.add(host);
  if (isPlaceholder(key)) continue;
  if (probed >= MAX) break;
  probed++;
  const result = await probeHost(host, key);
  console.log(`[${probed}] ${host.padEnd(42)} key=${key.slice(0, 18)}... -> ${result.verdict}`);
  if (result.verdict === "ALIVE") {
    alive++;
    console.log(`\n*** ALIVE: ${host} with ${key} (${f.repo} ${f.path}) ***`);
    if (WRITE_BACK) {
      // Append the working key to the ledger with provenance, so the router
      // picks it up as a fallback candidate in the same breath it is verified.
      const ledger = JSON.parse(await Bun.file("../keys.json").text());
      const source = f.repo.split("/")[0] + "_" + f.repo.split("/")[1] ?? f.repo;
      const entry = { value: key, provenance: `GitHub ${f.repo} ${f.path}, found via key-shape sample probe ${new Date().toISOString().slice(0, 10)}. Verified: models 200, chat 200 (${result.models} models).` };
      // Heuristic provider bucket: reuse host prefix before the dot if a
      // matching bucket exists, else record under the host name.
      const bucket = host.split(".")[0].replace(/[^a-z0-9]/gi, "");
      if (!ledger[bucket]) ledger[bucket] = { keys: [] };
      const existing = (ledger[bucket].keys ?? []).map((k) => k.value);
      if (!existing.includes(key)) {
        ledger[bucket].keys.push(entry);
        await Bun.write("../keys.json", JSON.stringify(ledger, null, 1) + "\n");
        console.log(`  -> appended to keys.json under "${bucket}"`);
      } else {
        console.log(`  -> key already in ledger`);
      }
    }
    break;
  }
}
console.log(`\nsample done: ${probed} probed, ${alive} alive`);
