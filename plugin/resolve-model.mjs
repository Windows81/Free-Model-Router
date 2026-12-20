#!/usr/bin/env bun
// resolve-model.mjs — print the provider resolution order for a model name.
//
// Usage:
//   bun run resolve-model.mjs "deepseek v4 flash"
//   bun run resolve-model.mjs deepseek-v4.1-flash
//   bun run resolve-model.mjs --refresh "glm 5.3 flash"   # hit upstreams, not the cache
//
// The order mirrors the router at runtime: candidates that name the same model
// are grouped, sorted by source priority, then re-ordered by key health
// (working keys first, untested next, failed keys last). This script prints
// both the configured priority order and the health-adjusted resolution order.
import { prime_catalog, refresh_catalog, active_model_list, routes_for_model } from "./src/catalog.js"
import { is_key_working } from "./shared/key-health.js"

const args = process.argv.slice(2)
const refresh = args.includes("--refresh")
const query = args.filter((arg) => arg !== "--refresh").join(" ")

if (!query) {
  console.error("Usage: bun run resolve-model.mjs [--refresh] \"<model name>\"")
  console.error("Example: bun run resolve-model.mjs \"deepseek v4 flash\"")
  process.exit(1)
}

if (refresh) {
  const sweeps = await refresh_catalog()
  console.log(`Fetched ${sweeps.length} sources from upstream.`)
} else {
  await prime_catalog()
}

const models = active_model_list()

const norm = (text) =>
  text
    .toLowerCase()
    .replace(/:free$/i, "")
    .replace(/[-_/]/g, " ")
    .replace(/\s+/g, " ")
    .trim()

const needle = norm(query)

// Prefer an exact id match, then a label match, then any route modelID match.
const matches = models
  .map((model) => ({
    model,
    score: score_match(model, needle),
  }))
  .filter((entry) => entry.score > 0)
  .sort((left, right) => right.score - left.score)

if (matches.length === 0) {
  console.error(`No model matched "${query}".`)
  console.error(`Try one of: ${models.slice(0, 12).map((model) => model.id).join(", ")} ...`)
  process.exit(1)
}

const primary = matches[0]
const model = primary.model
const health_adjusted = routes_for_model(model.id)

console.log("=".repeat(72))
console.log(`MODEL  : ${model.label}`)
console.log(`ID     : ${model.id}`)
console.log(`CONTEXT: ${model.context.toLocaleString()} tokens`)
console.log(`INPUTS : ${model.inputs.join(", ")}`)
if (model.variants && model.variants.length > 0) {
  console.log(`VARIANTS: ${model.variants.map((variant) => variant.id).join(", ")}`)
}
console.log(`ROUTES : ${model.routes.length} provider(s)`)
console.log("=".repeat(72))

if (matches.length > 1) {
  console.log(`Note: ${matches.length} models matched "${query}"; showing "${model.id}".`)
  console.log(`      Others: ${matches.slice(1, 6).map((entry) => entry.model.id).join(", ")}`)
  console.log()
}

console.log("Configured priority order (as discovered):")
console.log("-".repeat(72))
model.routes.forEach((route, index) => {
  const apiKey = route.apiKey ?? "(keyless)"
  const status = apiKey === "(keyless)" ? "keyless" : key_status(apiKey)
  console.log(
    `  ${index + 1}. ${route.label.padEnd(16)} ${status.padEnd(10)} ${route.modelID}\n` +
    `     ${route.baseURL}`,
  )
})

console.log()
console.log("Health-adjusted resolution order (what the router actually tries):")
console.log("-".repeat(72))
health_adjusted.forEach((route, index) => {
  const apiKey = route.apiKey ?? "(keyless)"
  const status = apiKey === "(keyless)" ? "keyless" : key_status(apiKey)
  const marker = index === 0 ? "  * first try" : ""
  console.log(
    `  ${index + 1}. ${route.label.padEnd(16)} ${status.padEnd(10)} ${route.modelID}${marker}\n` +
    `     ${route.baseURL}`,
  )
})

function score_match(model, needle) {
  const haystacks = [
    model.id,
    model.label.toLowerCase(),
    ...model.routes.map((route) => route.modelID),
  ]
  let best = 0
  for (const haystack of haystacks) {
    const norm_haystack = norm(haystack)
    if (norm_haystack === needle) return 1000
    if (norm_haystack.includes(needle)) best = Math.max(best, 100 + needle.length)
    if (needle.includes(norm_haystack) && norm_haystack.length > 3) {
      best = Math.max(best, 50 + norm_haystack.length)
    }
  }
  return best
}

function key_status(apiKey) {
  if (is_key_working(apiKey)) return "working"
  return "untested"
}
