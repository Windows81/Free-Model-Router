import { mkdir, readFile, rename, writeFile } from "node:fs/promises"
import { homedir } from "node:os"
import { join } from "node:path"

export type DiscoveredModel = {
  readonly id: string
  readonly context: number
  readonly output: number
  readonly inputs: readonly string[]
  readonly variants?: readonly Record<string, unknown>[]
}

export type DiscoveryConfig = {
  readonly provider_id: string
  readonly models_url: string
  readonly headers: Record<string, string>
  readonly is_free: (entry: any) => boolean
  readonly min_context: number
  readonly default_context?: number
  readonly ttl_hours?: number
}

export type DiscoveryResult = {
  readonly models: readonly DiscoveredModel[]
  readonly source: "network" | "cache" | "empty"
  readonly fetched_at: string | null
}

const cache_directory = join(homedir(), ".local", "state", "opencode-free-models")

const cache_path = (provider_id: string) => join(cache_directory, `${provider_id}.json`)

const first_positive_number = (values: readonly unknown[]): number => {
  for (const value of values) {
    if (typeof value === "number" && Number.isFinite(value) && value > 0) return value
  }
  return 0
}

const read_context = (entry: any): number => {
  const found = first_positive_number([
    entry?.context_length,
    entry?.context_window,
    entry?.context,
    entry?.max_input_tokens,
    entry?.max_context_tokens,
    entry?.top_provider?.context_length,
    entry?.limits?.context,
  ])
  // Some free catalogues publish no context. Trust an explicit free flag and
  // fall back to a large default rather than dropping the model.
  if (found === 0 && (entry?.is_free === true || entry?.is_free_model === true || entry?.free === true)) return 1_048_576
  return found
}

const read_output = (entry: any): number =>
  first_positive_number([
    entry?.max_output_tokens,
    entry?.max_output,
    entry?.max_completion_tokens,
    entry?.top_provider?.max_completion_tokens,
    entry?.limits?.output,
  ])

const read_entries = (payload: any): any[] => {
  if (Array.isArray(payload)) return payload
  if (Array.isArray(payload?.data)) return payload.data
  if (Array.isArray(payload?.models)) return payload.models
  return []
}

const read_input_modalities = (entry: any): readonly string[] => {
  const declared = entry?.architecture?.input_modalities ?? entry?.input_modalities
  if (Array.isArray(declared)) {
    const supported = declared.filter((modality) => modality === "text" || modality === "image")
    if (supported.length > 0) return supported
  }
  if (entry?.capabilities?.vision === true) return ["text", "image"]
  return ["text"]
}

const variant_effort = (value: any): string | undefined => {
  if (typeof value === "string") return value
  if (value?.reasoning?.effort) return String(value.reasoning.effort)
  if (value?.effort) return String(value.effort)
  return undefined
}

const read_variants = (entry: any): readonly Record<string, unknown>[] | undefined => {
  const raw = entry?.opencode?.variants ?? entry?.variants ?? entry?.reasoning_efforts
  const variants: Record<string, unknown>[] = []
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item === "string") {
        variants.push({ id: item, settings: { reasoningEffort: item } })
        continue
      }
      if (item?.id && typeof item.id === "string") {
        const effort = variant_effort(item)
        variants.push({ ...item, settings: effort ? { reasoningEffort: effort } : item.settings })
      }
    }
  } else if (raw && typeof raw === "object") {
    for (const [id, value] of Object.entries(raw)) {
      const effort = variant_effort(value)
      variants.push({ id, settings: effort ? { reasoningEffort: effort } : {} })
    }
  }
  return variants.length > 0 ? variants : undefined
}

const to_discovered = (entry: any, config: DiscoveryConfig): DiscoveredModel | null => {
  const id = String(entry?.id ?? entry?.model ?? entry?.model_name ?? "").trim()
  if (!id) return null
  // Some gateways (bansos.gratis) expose only model IDs, so a provider can
  // supply a conservative context floor when the catalogue omits it.
  const context = read_context(entry) || config.default_context || 0
  if (context < config.min_context) return null
  // Some catalogues publish an output cap equal to the whole context window.
  // Sending that as max_tokens leaves no room for the prompt, so keep a quarter.
  const published_output = read_output(entry) || Math.min(context, 65536)
  const output = Math.min(published_output, Math.floor(context / 4))
  const variants = read_variants(entry)
  return { id, context, output, inputs: read_input_modalities(entry), ...(variants ? { variants } : {}) }
}

const write_cache_atomically = async (
  provider_id: string,
  models: readonly DiscoveredModel[],
  fetched_at: string,
  min_context: number,
) => {
  await mkdir(cache_directory, { recursive: true })
  const target = cache_path(provider_id)
  const staging = `${target}.${process.pid}.tmp`
  await writeFile(staging, JSON.stringify({ fetched_at, min_context, models }, null, 2), "utf8")
  await rename(staging, target)
}

type CachedCatalog = {
  models: DiscoveredModel[]
  fetched_at: string
  min_context: number
}

const read_cache = async (provider_id: string): Promise<CachedCatalog | null> => {
  try {
    const parsed = JSON.parse(await readFile(cache_path(provider_id), "utf8"))
    if (!Array.isArray(parsed?.models) || parsed.models.length === 0) return null
    return {
      models: parsed.models,
      fetched_at: String(parsed.fetched_at ?? ""),
      min_context: Number(parsed.min_context ?? 0),
    }
  } catch {
    return null
  }
}

const cache_is_fresh = (cached: CachedCatalog, ttl_hours: number, min_context: number): boolean => {
  // A cache written under a different context gate is not reusable: it has
  // already dropped models the current gate would keep.
  if (cached.min_context !== min_context) return false
  const fetched_ms = Date.parse(cached.fetched_at)
  if (!Number.isFinite(fetched_ms)) return false
  return Date.now() - fetched_ms < ttl_hours * 3_600_000
}

const fetch_models = async (config: DiscoveryConfig): Promise<DiscoveredModel[]> => {
  const response = await fetch(config.models_url, {
    method: "GET",
    headers: config.headers,
    signal: AbortSignal.timeout(15_000),
  })
  if (!response.ok) throw new Error(`${config.provider_id}: models ${response.status}`)
  const payload = await response.json()
  const seen = new Set<string>()
  const models: DiscoveredModel[] = []
  for (const entry of read_entries(payload)) {
    if (!config.is_free(entry)) continue
    const model = to_discovered(entry, config)
    if (!model || seen.has(model.id)) continue
    seen.add(model.id)
    models.push(model)
  }
  if (models.length === 0) throw new Error(`${config.provider_id}: no free models above ${config.min_context} context`)
  return models.sort((left, right) => right.context - left.context)
}

/**
 * Free-model discovery with a disk cache.
 *
 * The provider catalogue is fetched at startup, filtered to free models that
 * clear the context gate, and cached for `ttl_hours`. A stale cache is served
 * when the network fails. A cold first run without a cache contributes no
 * models, because baked-in model lists go stale as providers change.
 */
// Applied on every read path, so a cache written under an older rule is still
// safe to serve.
const normalize_output = (models: readonly DiscoveredModel[]): DiscoveredModel[] =>
  models.map((model) => ({
    ...model,
    output: Math.min(model.output, Math.floor(model.context / 4)),
    inputs: Array.isArray(model.inputs) && model.inputs.length > 0 ? model.inputs : ["text"],
  }))

/**
 * Instant read for plugin startup: the last written cache, or nothing.
 * No network, so a slow upstream never holds up registration.
 */
export const read_cached_models = async (config: DiscoveryConfig): Promise<DiscoveryResult> => {
  const cached = await read_cache(config.provider_id)
  if (cached) {
    return { models: normalize_output(cached.models), source: "cache", fetched_at: cached.fetched_at }
  }
  return { models: [], source: "empty", fetched_at: null }
}

export const discover_free_models = async (config: DiscoveryConfig): Promise<DiscoveryResult> => {
  const ttl_hours = config.ttl_hours ?? 6
  const cached = await read_cache(config.provider_id)
  if (cached && cache_is_fresh(cached, ttl_hours, config.min_context)) {
    return { models: normalize_output(cached.models), source: "cache", fetched_at: cached.fetched_at }
  }
  try {
    const models = await fetch_models(config)
    const fetched_at = new Date().toISOString()
    await write_cache_atomically(config.provider_id, models, fetched_at, config.min_context)
    return { models: normalize_output(models), source: "network", fetched_at }
  } catch {
    if (cached) return { models: normalize_output(cached.models), source: "cache", fetched_at: cached.fetched_at }
    return { models: [], source: "empty", fetched_at: null }
  }
}
