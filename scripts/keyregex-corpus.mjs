#!/usr/bin/env bun
// Build a local key-regex corpus from the provenance ledger in keys.json.
// Positive files: every public repo path that yielded a working key.
// Negative files: decoys written locally, split into two classes:
//   foreign/    keys of shapes NO working family uses (must stay clean)
//   same-shape/ dead or foreign keys whose shape IS a working family's
//               (expected to match; the suite identifies shape, not balance)
//
// Usage: bun scripts/keyregex-corpus.mjs [outdir]
import keysFile from "../keys.json";

const OUT = process.argv[2] ?? "/tmp/opencode/keyregex-corpus";
const POS = `${OUT}/positive`;
const NEG_FOREIGN = `${OUT}/negative/foreign`;
const NEG_SAME = `${OUT}/negative/same-shape`;

const BASE = "https://raw.githubusercontent.com";
const stripAnchor = (p) => p.split("#")[0];
const splitRepo = (r) => {
  const [owner, name] = r.split("/");
  return { owner, name };
};

const SOURCES = [];
for (const [provider, info] of Object.entries(keysFile)) {
  for (const keyEntry of info.keys ?? []) {
    const prov = String(keyEntry.provenance ?? "");
    if (!prov) continue;
    for (const chunk of prov.split(";")) {
      const m = chunk.match(/([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)(?:,|$)/);
      if (!m) continue;
      const repo = m[1];
      const pathMatch = prov.match(
        /([A-Za-z0-9_./() +-]+\.(?:json|js|ts|py|env|md|txt|conf|sh|yml|yaml|cjs|html))#?L?\d*/i
      );
      const path = pathMatch ? stripAnchor(pathMatch[1]).trim() : null;
      SOURCES.push({ provider, repo, path, provenance: prov.slice(0, 90) });
    }
  }
}

const seen = new Set();
const UNIQUE = SOURCES.filter((s) => {
  const k = `${s.repo}|${s.path}`;
  if (seen.has(k)) return false;
  seen.add(k);
  return true;
});

async function tryFetch(url, tries = 0) {
  try {
    const res = await fetch(url, { redirect: "follow", headers: { "User-Agent": "Mozilla/5.0" } });
    if (res.ok) return await res.text();
    if (res.status === 404 && tries === 0) return "GITHUB_404";
  } catch { /* network blip, retry once */ }
  return null;
}

const branchFor = async (repo) => {
  const { owner, name } = splitRepo(repo);
  for (const branch of ["main", "master"]) {
    const t = await tryFetch(`${BASE}/${owner}/${name}/${branch}/README.md`, 1);
    if (t && t !== "GITHUB_404" && t !== null) return branch;
  }
  return "main";
};

const fs = await import("node:fs");
fs.mkdirSync(POS, { recursive: true });
fs.mkdirSync(NEG_FOREIGN, { recursive: true });
fs.mkdirSync(NEG_SAME, { recursive: true });

let ok = 0, miss = 0, noPath = 0;
for (const s of UNIQUE) {
  if (!s.path) { noPath++; continue; }
  const { owner, name } = splitRepo(s.repo);
  const branch = await branchFor(s.repo);
  const url = `${BASE}/${owner}/${name}/${branch}/${s.path.split("/").map(encodeURIComponent).join("/")}`;
  const body = await tryFetch(url);
  const fname = `${s.provider}-${name}-${s.path.replace(/[^A-Za-z0-9.-]+/g, "_")}`.slice(0, 120);
  if (body && body !== "GITHUB_404" && body !== null) {
    fs.writeFileSync(`${POS}/${fname}`, body);
    ok++;
  } else {
    miss++;
  }
}
console.log(`positive: ${ok} fetched, ${miss} missed, ${noPath} had no path (user-supplied keys)`);

// --- negative corpus: written locally, no network ---
const foreign = {
  "placeholder_dotenv.env": "OPENAI_API_KEY=sk-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx\nANTHROPIC_API_KEY=sk-ant-xxxxxxxx\n",
  "placeholder_seq_digits.env": "API_KEY=sk-12345678901234567890123456789012\n",
  "placeholder_seq_alpha.env": "API_KEY=sk-abcdefghijklmnopqrstuvwxyzabcdefgh\n",
  "placeholder_seq_rev.env": "API_KEY=sk-ZYXWVUTSRQPONMLKJIHGFEDCBA98765432\n",
  "placeholder_alt.env": "API_KEY=sk-a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6\n",
  "placeholder_keyboard.env": "API_KEY=sk-q1w2e3r4t5y6u7i8o9p0a1s2d3f4g5h6j7\n",
  "google_format.env": "GEMINI_API_KEY=AIzaSyDP38x7w6v5u4t3s2r1q0p9o8n7m6l5k4j3h2g1f0e\n",
  "masked_dashscope.json": '{"value": "Bearer sk-8365f48a47b84500b69512312h131"}',
  "masked_dashscope2.json": '{"value": "Bearer sk-8365f48a47b8450012312noin3213"}',
  "random_hex.txt": "deadbeefcafebabef00dface1234567890abcdef1234567890abcdef12345678\n",
  "random_base62.txt": "K3hJ9xQ2wL8mV5nB4cZ7aS6dF1gH0jY2uI3oT4pR5eW6qU7yT8iE9oP0\n",
  "no_keys_code.js": "const token = process.env.MY_TOKEN || 'default';\nexport const handler = async (event) => ({ statusCode: 200 });\n",
};
const sameShape = {
  "uuid_only.txt": "42741ebe-68b9-4080-8d50-b7b2f6cc9461\n",
  "dead_bigmodel.env": "ZHIPU_API_KEY=645bd25a9633f4d741ee63df1c58f6a7.1K343aZI29goWWqh\n",
  "dead_thehive.json": '{"authorization": "Bearer T4L0n9mDcWPPlaXbPCZK23Xg4v0vY7gu"}',
  "dead_jina.txt": "jina_4d7b031504254851b1cc023e9f01c2a1gGY_owcDEXzV7Nw9lenMQzP3ZrXs\n",
  "dead_groq.txt": "gsk_7FqWGdyb3FY8h3j2k1l0z9y8x7w6v5u4t3s2r1q0p9o8n7m6l5k4j3h2\n",
  "openai_format.env": "OPENAI_API_KEY=sk-9f8h3j2k1l0z9y8x7w6v5u4t3s2r1q0p9o8n7m6l5k4j\n",
  "anthropic_format.env": "ANTHROPIC_API_KEY=sk-ant-api03-8h3j2k1l0z9y8x7w6v5u4t3s2r1q0p9o8n7m6l5k4j3h2g1f\n",
  "hf_format.env": "HUGGINGFACE_TOKEN=hf_8f9h3j2k1l0z9y8x7w6v5u4t3s2r1q0p9o8n7m6l5k4j\n",
};
for (const [name, content] of Object.entries(foreign)) fs.writeFileSync(`${NEG_FOREIGN}/${name}`, content);
for (const [name, content] of Object.entries(sameShape)) fs.writeFileSync(`${NEG_SAME}/${name}`, content);
console.log(`negative: ${Object.keys(foreign).length} foreign + ${Object.keys(sameShape).length} same-shape decoys written`);
