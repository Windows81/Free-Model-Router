#!/usr/bin/env node
// Headless test script for the free-model-catalog plugin.
// Runs without OpenCode: tests pure functions, catalog loading, adapter,
// and optionally makes a live inference probe.
//
// Usage:
//   node scripts/headless-test.mjs           # offline tests only
//   node scripts/headless-test.mjs --live    # include live inference probe
//   node scripts/headless-test.mjs --verbose # show detailed output

import { prime_catalog, active_model_list, routes_for_model } from "./../src/catalog.js";
import { reasoning_history_adapter } from "./../src/reasoning-history-adapter.js";
import { canonical_key } from "./../src/merge.js";

const verbose = process.argv.includes("--verbose");
const live = process.argv.includes("--live");
let passed = 0;
let failed = 0;

function check(name, fn) {
  try {
    fn();
    passed++;
    console.log(`  PASS: ${name}`);
  } catch (e) {
    failed++;
    console.log(`  FAIL: ${name} — ${e.message}`);
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg || "assertion failed");
}

console.log("=== Headless Plugin Tests ===\n");

// --- Test 1: Pure functions ---
console.log("--- Pure functions ---");

check("canonical_key normalises version dots and strips :free", () => {
  assert(canonical_key("deepseek/deepseek-v4.1-flash:free") === "deepseek-v4-1-flash", `got ${canonical_key("deepseek/deepseek-v4.1-flash:free")}`);
});

check("canonical_key handles nested paths and free suffix", () => {
  const r = canonical_key("z-ai/glm-5.3-flash:free");
  assert(r === "glm-5-3-flash", `got ${r}`);
});

check("reasoning_history_adapter adds reasoning_content to missing assistant messages", () => {
  const body = {
    messages: [
      { role: "user", content: "hi" },
      { role: "assistant", content: "hello" },
    ],
  };
  const result = reasoning_history_adapter(body);
  assert(result.messages[1].reasoning_content === " ", `got ${result.messages[1].reasoning_content}`);
  assert(result.messages[0] === body.messages[0], "user message should be same ref");
});

check("reasoning_history_adapter preserves existing reasoning_content", () => {
  const body = {
    messages: [
      { role: "assistant", content: "hello", reasoning_content: "thinking..." },
    ],
  };
  const result = reasoning_history_adapter(body);
  assert(result === body, "body should be unchanged when no modifications needed");
  assert(result.messages[0].reasoning_content === "thinking...", `got ${result.messages[0].reasoning_content}`);
});

check("reasoning_history_adapter handles non-array messages", () => {
  const body = { messages: "not an array" };
  const result = reasoning_history_adapter(body);
  assert(result === body, "should return original body");
});

check("reasoning_history_adapter handles null body", () => {
  const result = reasoning_history_adapter(null);
  assert(result === null, "should return null");
});

// --- Test 2: Catalog loading ---
console.log("\n--- Catalog loading ---");

const models = await prime_catalog();
check("prime_catalog returns models", () => {
  assert(Array.isArray(models), "should be array");
  assert(models.length > 0, `should have models, got ${models.length}`);
  if (verbose) console.log(`    ${models.length} models loaded`);
});

check("active_model_list returns same models", () => {
  const active = active_model_list();
  assert(active.length === models.length, `active (${active.length}) != models (${models.length})`);
});

check("models have required fields", () => {
  const m = models[0];
  assert(m.id, "missing id");
  assert(m.label, "missing label");
  assert(typeof m.context === "number", "missing context");
  assert(Array.isArray(m.routes), "missing routes");
  if (verbose) console.log(`    First model: ${m.id} (${m.context} ctx, ${m.routes.length} routes)`);
});

check("best-* models are generated", () => {
  const bestModels = models.filter((m) => m.id.startsWith("best-"));
  assert(bestModels.length > 0, `no best-* models found, got ${bestModels.length}`);
  if (verbose) console.log(`    ${bestModels.length} best-* models`);
});

check("routes_for_model('auto') returns routes", () => {
  const routes = routes_for_model("auto");
  assert(Array.isArray(routes), "should be array");
  assert(routes.length > 0, `no auto routes, got ${routes.length}`);
  if (verbose) console.log(`    auto: ${routes.length} routes`);
});

check("routes_for_model with unknown id falls back", () => {
  const routes = routes_for_model("nonexistent-model-xyz");
  assert(Array.isArray(routes), "should be array");
  if (verbose) console.log(`    fallback: ${routes.length} routes`);
});

// --- Test 3: Route health ---
console.log("\n--- Route health ---");

check("all routes have baseURL", () => {
  const allRoutes = models.flatMap((m) => m.routes);
  const missing = allRoutes.filter((r) => !r.baseURL);
  assert(missing.length === 0, `${missing.length} routes missing baseURL`);
  if (verbose) console.log(`    ${allRoutes.length} total routes`);
});

check("all routes have upstream_id or modelID", () => {
  const allRoutes = models.flatMap((m) => m.routes);
  const missing = allRoutes.filter((r) => !r.upstream_id && !r.modelID);
  assert(missing.length === 0, `${missing.length} routes missing upstream_id/modelID`);
});

// --- Test 4: Live probe (optional) ---
if (live) {
  console.log("\n--- Live inference probe ---");
  const { execSync } = await import("node:child_process");
  const testModel = "best-freeai";
  const routes = routes_for_model(testModel);
  if (routes.length > 0) {
    const r = routes[0];
    const key = r.apiKey || "";
    const url = `${r.baseURL}/chat/completions`;
    const body = JSON.stringify({
      model: r.upstream_id || r.modelID,
      messages: [{ role: "user", content: "Say hi" }],
      max_tokens: 5,
    });
    try {
      const cmd = `curl -sk --compressed -m 15 "${url}" -H "Authorization: Bearer ${key}" -H "Content-Type: application/json" -d '${body}' -w "\\nHTTP %{http_code} time %{time_total}s"`;
      const output = execSync(cmd, { encoding: "utf8", timeout: 20000 });
      const httpMatch = output.match(/HTTP (\d+) time ([\d.]+)s/);
      if (httpMatch) {
        const status = httpMatch[1];
        const time = httpMatch[2];
        check(`live probe ${testModel}`, () => {
          assert(status === "200", `HTTP ${status}`);
          console.log(`    ${testModel}: HTTP ${status} in ${time}s`);
        });
      }
    } catch (e) {
      console.log(`    Live probe failed: ${e.message}`);
    }
  }
}

// --- Summary ---
console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
process.exit(failed > 0 ? 1 : 0);
