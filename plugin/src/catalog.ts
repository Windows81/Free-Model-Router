import { discover_free_models, read_cached_models, type DiscoveredModel } from "../../shared/free-catalog-discovery.js"
import type { UpstreamRoute } from "../../shared/openai-stream-model.js"
import { canonical_key, merge_candidates, name_for, type Candidate, type ExposedModel } from "./merge.js"
import { compare_by_preference } from "./scores.js"
import { DISCOVERED_SOURCES, STATIC_CANDIDATES, type SourceDefinition } from "./sources.js"

export type { UpstreamRoute } from "../../shared/openai-stream-model.js"
export type { ExposedModel } from "./merge.js"

export const PROVIDER_ID = "freemodels"
export const SDK_PACKAGE = "@opencode/free-model-catalog"
export const AUTO_MODEL_ID = "auto"

const CONTEXT_GATE = 200_000

const candidates_for = (source: SourceDefinition, model: DiscoveredModel): Candidate[] => {
  const canonical = canonical_key(model.id)
  const keys = [source.apiKey, ...(source.fallbackApiKeys ?? [])].filter(
    (key): key is string => typeof key === "string" && key.length > 0,
  )
  const unique_keys = [...new Set(keys)]
  return unique_keys.map((apiKey) => ({
    source_key: source.key,
    source_label: source.label,
    priority: source.priority,
    upstream_id: model.id,
    baseURL: source.baseURL,
    apiKey,
    extraBody: source.extraBody,
    adaptRequest: source.adaptRequest,
    retryOn400: source.retryOn400,
    context: model.context,
    output: model.output,
    inputs: model.inputs,
    name: name_for(model.id, canonical),
    canonical,
    variants: model.variants,
  }))
}

const discovery_config = (source: SourceDefinition) => ({
  provider_id: `${PROVIDER_ID}-${source.key}`,
  models_url: `${source.baseURL}/models`,
  headers: {
    ...(source.apiKey ? { Authorization: `Bearer ${source.apiKey}` } : {}),
    "User-Agent": "Mozilla/5.0",
  },
  is_free: source.is_free,
  min_context: CONTEXT_GATE,
  ttl_hours: 6,
})

const source_labels = new Map<string, string>([
  ...DISCOVERED_SOURCES.map((source) => [source.key, source.label] as const),
  ...STATIC_CANDIDATES.map((candidate) => [candidate.source_key, candidate.source_label] as const),
])

const with_best_provider_models = (models: readonly ExposedModel[]): readonly ExposedModel[] => {
  const extras: ExposedModel[] = []
  for (const [source_key, source_label] of source_labels) {
    const candidates = models.filter((model) => model.routes.some((route) => route.label === source_key))
    if (candidates.length === 0) continue
    const best = [...candidates].sort(compare_by_preference)[0]
    const route = best.routes.find((candidate_route) => candidate_route.label === source_key)
    if (!route) continue
    extras.push({
      id: `best-${source_key}`,
      label: `Best ${source_label}`,
      context: best.context,
      output: best.output,
      inputs: best.inputs,
      variants: best.variants,
      routes: [route],
    })
  }
  return [...models, ...extras]
}

let active_models: readonly ExposedModel[] = with_best_provider_models(merge_candidates(STATIC_CANDIDATES))

export const active_model_list = (): readonly ExposedModel[] => active_models

/** Register from disk only, so a slow upstream cannot delay plugin startup. */
export const prime_catalog = async () => {
  const per_source = await Promise.all(
    DISCOVERED_SOURCES.map(async (source) => {
      const result = await read_cached_models(discovery_config(source))
      return result.models.flatMap((model) => candidates_for(source, model))
    }),
  )
  active_models = with_best_provider_models(merge_candidates([...per_source.flat(), ...STATIC_CANDIDATES]))
  return active_models
}

export type CatalogSweep = {
  readonly source: string
  readonly origin: string
  readonly fetched_at: string | null
  readonly count: number
}

export const refresh_catalog = async (): Promise<readonly CatalogSweep[]> => {
  const sweeps = await Promise.all(
    DISCOVERED_SOURCES.map(async (source) => {
      const result = await discover_free_models(discovery_config(source))
      return {
        source: source.key,
        origin: result.source,
        fetched_at: result.fetched_at,
        candidates: result.models.flatMap((model) => candidates_for(source, model)),
      }
    }),
  )
  active_models = with_best_provider_models(merge_candidates([...sweeps.flatMap((sweep) => sweep.candidates), ...STATIC_CANDIDATES]))
  return sweeps.map((sweep) => ({
    source: sweep.source,
    origin: sweep.origin,
    fetched_at: sweep.fetched_at,
    count: sweep.candidates.length,
  }))
}

const rotate_key_groups = (routes: readonly UpstreamRoute[]): readonly UpstreamRoute[] => {
  const groups = new Map<string, number[]>()
  routes.forEach((route, index) => {
    const key = `${route.label}|${route.baseURL}|${route.modelID}`
    const group = groups.get(key) ?? []
    group.push(index)
    groups.set(key, group)
  })
  const rotated = [...routes]
  for (const indices of groups.values()) {
    if (indices.length < 2) continue
    const offset = Math.floor(Math.random() * indices.length)
    const values = indices.map((index) => routes[index])
    indices.forEach((index, position) => {
      rotated[index] = values[(position + offset) % values.length]
    })
  }
  return rotated
}

export const routes_for_model = (model_id: string): readonly UpstreamRoute[] => {
  // `auto` is a quality ladder: strongest measured model first, unscored after.
  if (model_id === AUTO_MODEL_ID) {
    return rotate_key_groups(
      [...active_models]
        .filter((model) => !model.id.startsWith("best-"))
        .sort(compare_by_preference)
        .flatMap((model) => model.routes),
    )
  }
  const selected = active_models.find((model) => model.id === model_id)
  return rotate_key_groups(selected ? selected.routes : active_models.flatMap((model) => model.routes))
}
