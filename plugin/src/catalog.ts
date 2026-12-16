import { discover_free_models, read_cached_models, type DiscoveredModel } from "../shared/free-catalog-discovery.js"
import type { UpstreamRoute } from "../shared/openai-stream-model.js"
import { trace_timing } from "../shared/openai-stream-model.js"
import { order_keys_by_health } from "../shared/key-health.js"
import { canonical_key, merge_candidates, name_for, type Candidate, type ExposedModel } from "./merge.js"
import { compare_by_preference } from "./scores.js"
import { DISCOVERED_SOURCES, STATIC_CANDIDATES } from "./sources.js"
// Plain JS sources carry no type exports; define the shape here.
type SourceDefinition = {
  key: string
  label: string
  baseURL: string
  models_url?: string
  apiKey?: string
  fallbackApiKeys?: readonly string[]
  extraBody?: Readonly<Record<string, unknown>>
  adaptRequest?: (body: any) => any
  retryOn400?: (body: any) => any
  variant_efforts?: readonly string[]
  is_free: (entry: any) => boolean
  default_context?: number
  priority: number
}

export type { UpstreamRoute } from "../shared/openai-stream-model.js"
export type { ExposedModel } from "./merge.js"

export const PROVIDER_ID = "freemodels"
export const SDK_PACKAGE = "@opencode/free-model-catalog"
export const AUTO_MODEL_ID = "auto"

const CONTEXT_GATE = 200_000

const candidates_for = (source: SourceDefinition, model: DiscoveredModel): Candidate[] => {
  const canonical = canonical_key(model.id)
  const provided_keys = [source.apiKey, ...(source.fallbackApiKeys ?? [])].filter(
    (key): key is string => typeof key === "string" && key.length > 0,
  )
  // Keyless sources still need one candidate; an empty list would drop the
  // whole provider from the catalogue.
  const unique_keys = provided_keys.length > 0 ? [...new Set(provided_keys)] : [undefined]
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
    variants: model.variants ?? (source.variant_efforts
      ? source.variant_efforts.map((effort) => ({ id: effort, settings: { reasoningEffort: effort } }))
      : undefined),
  }))
}

const healthiest_key = (source: SourceDefinition): string | undefined =>
  order_keys_by_health(
    [source.apiKey, ...(source.fallbackApiKeys ?? [])].filter(
      (key): key is string => typeof key === "string" && key.length > 0,
    ),
  )[0]

const discovery_config = (source: SourceDefinition) => {
  const apiKey = healthiest_key(source)
  return {
    provider_id: `${PROVIDER_ID}-${source.key}`,
    models_url: source.models_url ?? `${source.baseURL}/models`,
    headers: {
      ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
      "User-Agent": "Mozilla/5.0",
    },
    is_free: source.is_free,
    min_context: CONTEXT_GATE,
    default_context: source.default_context,
    ttl_hours: 6,
  }
}

const source_labels = new Map<string, string>([
  ...DISCOVERED_SOURCES.map((source) => [source.key, source.label] as const),
  ...STATIC_CANDIDATES.map((candidate) => [candidate.source_key, candidate.source_label] as const),
])

const order_routes_by_health = (routes: readonly UpstreamRoute[]): readonly UpstreamRoute[] => {
  // Group the routes that reach the same upstream model, remembering each
  // route's real position, then reorder the keys inside that group only.
  // Using a fresh 0..n-1 slot list here would write the group's routes over
  // the first n entries of the whole list and delete other providers.
  const groups = new Map<string, { route: UpstreamRoute; index: number }[]>()
  routes.forEach((route, index) => {
    const key = `${route.label}|${route.baseURL}|${route.modelID}`
    const group = groups.get(key) ?? []
    group.push({ route, index })
    groups.set(key, group)
  })
  const ordered = [...routes]
  for (const group of groups.values()) {
    if (group.length < 2) continue
    const by_key = new Map(group.map((entry) => [entry.route.apiKey, entry.route]))
    const ordered_keys = order_keys_by_health(group.map((entry) => entry.route.apiKey))
    group.forEach((entry, position) => {
      const route = by_key.get(ordered_keys[position])
      if (route) ordered[entry.index] = route
    })
  }
  return ordered
}

const with_best_provider_models = (models: readonly ExposedModel[]): readonly ExposedModel[] => {
  const extras: ExposedModel[] = []
  for (const [source_key, source_label] of source_labels) {
    const candidates = models.filter((model) => model.routes.some((route) => route.label === source_key))
    if (candidates.length === 0) continue
    const best = [...candidates].sort(compare_by_preference)[0]
    const from_source = best.routes.filter((candidate_route) => candidate_route.label === source_key)
    if (from_source.length === 0) continue
    extras.push({
      id: `best-${source_key}`,
      label: `Best ${source_label}`,
      context: best.context,
      output: best.output,
      inputs: best.inputs,
      variants: best.variants,
      routes: from_source,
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
      const candidates = result.models.flatMap((model) => candidates_for(source, model))
      trace_timing("prime_source", {
        source: source.key, origin: result.source, count: result.models.length,
        candidates: candidates.length,
        has_beam: result.models.some((model) => model.id.includes("beam")),
      })
      return candidates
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

export const routes_for_model = (model_id: string): readonly UpstreamRoute[] => {
  // `auto` is a quality ladder: strongest measured model first, unscored after.
  if (model_id === AUTO_MODEL_ID) {
    return order_routes_by_health(
      [...active_models]
        .filter((model) => !model.id.startsWith("best-"))
        .sort(compare_by_preference)
        .flatMap((model) => model.routes),
    )
  }
  const selected = active_models.find((model) => model.id === model_id)
  trace_timing("routes_for_model", {
    model_id, found: Boolean(selected),
    labels: selected ? [...new Set(selected.routes.map((route) => route.label))] : [],
    count: selected ? selected.routes.length : -1,
  })
  return order_routes_by_health(selected ? selected.routes : active_models.flatMap((model) => model.routes))
}
