import type { RequestAdapter, UpstreamRoute } from "../../shared/openai-stream-model.js"

/** One upstream's claim on a model, before duplicates are folded together. */
export type Candidate = {
  readonly source_key: string
  readonly source_label: string
  readonly priority: number
  readonly upstream_id: string
  readonly baseURL: string
  readonly apiKey?: string
  readonly extraBody?: Readonly<Record<string, unknown>>
  readonly adaptRequest?: RequestAdapter
  readonly retryOn400?: RequestAdapter
  readonly context: number
  readonly output: number
  readonly inputs: readonly string[]
  readonly name: string
  readonly canonical: string
  readonly variants?: readonly Record<string, unknown>[]
}

/** One selectable model, with every upstream that serves it tried in order. */
export type ExposedModel = {
  readonly id: string
  readonly label: string
  readonly context: number
  readonly output: number
  readonly inputs: readonly string[]
  readonly routes: readonly UpstreamRoute[]
  readonly variants?: readonly Record<string, unknown>[]
}

/** Upstream ids that name the same model under a shorter suffix. */
const CANONICAL_ALIASES: Record<string, string> = {
  "nemotron-3-ultra-550b": "nemotron-3-ultra-550b-a55b",
}

/** Display names where the primary route's own label reads badly. */
const PREFERRED_NAMES: Record<string, string> = {
  "nemotron-3-ultra-550b-a55b": "Nemotron 3 Ultra 550B",
}

const prettify = (model_id: string): string =>
  model_id
    .replace(/:free$/i, "")
    .split(/[-_/]/)
    .filter((word) => word.length > 0)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ")

const slug = (model_id: string): string =>
  model_id
    .replace(/:free$/i, "")
    .toLowerCase()
    .replace(/[^a-z0-9.]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")

const model_tail = (upstream_id: string): string => {
  const without_free_suffix = upstream_id.replace(/:free$/i, "")
  return without_free_suffix.split("/").pop() ?? without_free_suffix
}

export const canonical_key = (upstream_id: string): string => {
  const slugged = slug(model_tail(upstream_id).replace(/-free$/i, ""))
  return CANONICAL_ALIASES[slugged] ?? slugged
}

/** A bare `/free` or `/auto` id names a router, not a model. */
export const is_router_id = (canonical: string): boolean => canonical === "free" || canonical === "auto"

export const name_for = (upstream_id: string, canonical: string): string =>
  prettify(is_router_id(canonical) ? upstream_id : model_tail(upstream_id))

const label_with_source = (candidate: Candidate): string =>
  candidate.name.toLowerCase().startsWith(candidate.source_label.toLowerCase())
    ? candidate.name
    : `${candidate.source_label} ${candidate.name}`

/**
 * Groups candidates by the model they name, not by the gateway that serves
 * them. Beam Free, for example, arrives from Kilo and CheapInference, and
 * becomes one selectable entry whose routes are tried in priority order.
 */
export const merge_candidates = (candidates: readonly Candidate[]): ExposedModel[] => {
  const groups = new Map<string, Candidate[]>()
  for (const candidate of candidates) {
    const group = groups.get(candidate.canonical) ?? []
    group.push(candidate)
    groups.set(candidate.canonical, group)
  }

  const models: ExposedModel[] = []
  for (const [canonical, group] of groups) {
    const ordered = [...group].sort((left, right) => left.priority - right.priority)
    const primary = ordered[0]
    const variants = ordered.find((candidate) => candidate.variants && candidate.variants.length > 0)?.variants
    const merged = ordered.length > 1
    const id = is_router_id(canonical) ? slug(primary.upstream_id) : canonical
    const label = PREFERRED_NAMES[canonical] ?? (merged ? primary.name : label_with_source(primary))
    models.push({
      id,
      label,
      context: Math.max(...ordered.map((candidate) => candidate.context)),
      output: Math.min(...ordered.map((candidate) => candidate.output)),
      inputs: [...new Set(ordered.flatMap((candidate) => candidate.inputs))],
      ...(variants ? { variants } : {}),
      routes: ordered.map((candidate) => ({
        label: candidate.source_key,
        baseURL: candidate.baseURL,
        modelID: candidate.upstream_id,
        apiKey: candidate.apiKey,
        extraBody: candidate.extraBody,
        adaptRequest: candidate.adaptRequest,
        retryOn400: candidate.retryOn400,
        maxOutputTokens: candidate.output,
      })),
    })
  }

  return models.sort((left, right) => right.context - left.context || left.label.localeCompare(right.label))
}
