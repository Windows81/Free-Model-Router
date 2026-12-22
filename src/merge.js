// Converted from TypeScript to plain JS (types erased).
import { order_keys_by_health } from "../../shared/key-health.js";
/** Upstream ids that name the same model under a shorter suffix. */
const CANONICAL_ALIASES = {
    "nemotron-3-ultra-550b": "nemotron-3-ultra-550b-a55b",
};
/** Display names where the primary route's own label reads badly. */
const PREFERRED_NAMES = {
    "nemotron-3-ultra-550b-a55b": "Nemotron 3 Ultra 550B",
};
const prettify = (model_id) => model_id
    .replace(/:free$/i, "")
    .split(/[-_/]/)
    .filter((word) => word.length > 0)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
const slug = (model_id) => model_id
    .replace(/:free$/i, "")
    .toLowerCase()
    .replace(/[^a-z0-9.]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
const model_tail = (upstream_id) => {
    const without_free_suffix = upstream_id.replace(/:free$/i, "");
    return without_free_suffix.split("/").pop() ?? without_free_suffix;
};
export const canonical_key = (upstream_id) => {
    let slugged = slug(model_tail(upstream_id));
    // Version dots become dashes so v4.1 and v4-1 name the same model.
    slugged = slugged.replace(/(\d)\.(\d)/g, "$1-$2");
    // :nitro and :free lanes are the same model, faster or free.
    slugged = slugged.replace(/-nitro$/, "").replace(/-free$/, "");
    // Release-date suffixes (0731, 1017, 1214) are snapshots, not models.
    slugged = slugged.replace(/-\d{4}$/, "");
    return CANONICAL_ALIASES[slugged] ?? slugged;
};
/** A bare `/free` or `/auto` id names a router, not a model. */
export const is_router_id = (canonical) => canonical === "free" || canonical === "auto";
export const name_for = (upstream_id, canonical) => prettify(is_router_id(canonical) ? upstream_id : model_tail(upstream_id));
const label_with_source = (candidate) => candidate.name.toLowerCase().startsWith(candidate.source_label.toLowerCase())
    ? candidate.name
    : `${candidate.source_label} ${candidate.name}`;
/**
 * Groups candidates by the model they name, not by the gateway that serves
 * them. Beam Free, for example, arrives from Kilo and CheapInference, and
 * becomes one selectable entry whose routes are tried in priority order.
 */
export const merge_candidates = (candidates) => {
    const groups = new Map();
    for (const candidate of candidates) {
        const group = groups.get(candidate.canonical) ?? [];
        group.push(candidate);
        groups.set(candidate.canonical, group);
    }
    const models = [];
    for (const [canonical, group] of groups) {
        const ordered = [...group].sort((left, right) => left.priority - right.priority);
        const primary = ordered[0];
        const variants = ordered.find((candidate) => candidate.variants && candidate.variants.length > 0)?.variants;
        const merged = ordered.length > 1;
        const id = is_router_id(canonical) ? slug(primary.upstream_id) : canonical;
        const label = PREFERRED_NAMES[canonical] ?? (merged ? primary.name : label_with_source(primary));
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
                apiKeySupplier: candidate.apiKeySupplier,
                extraBody: candidate.extraBody,
                adaptRequest: candidate.adaptRequest,
                retryOn400: candidate.retryOn400,
                headers: candidate.headers,
                onDispose: candidate.onDispose,
                maxOutputTokens: candidate.output,
            })),
        });
    }
    return models.sort((left, right) => right.context - left.context || left.label.localeCompare(right.label));
};
/**
 * Reorders routes by key health: a proven key leads the retry chain for the
 * same upstream model. Priority (configured) decides which provider goes
 * first; this second axis (runtime) decides which key of that provider is
 * tried first. Groups are keyed by label|baseURL|modelID so reordering never
 * crosses provider boundaries and never moves a route to another model's slot.
 */
export const order_routes_by_health = (routes) => {
    // Group the routes that reach the same upstream model, remembering each
    // route's real position, then reorder the keys inside that group only.
    // Using a fresh 0..n-1 slot list here would write the group's routes over
    // the first n entries of the whole list and delete other providers.
    const groups = new Map();
    routes.forEach((route, index) => {
        const key = `${route.label}|${route.baseURL}|${route.modelID}`;
        const group = groups.get(key) ?? [];
        group.push({ route, index });
        groups.set(key, group);
    });
    const ordered = [...routes];
    for (const group of groups.values()) {
        if (group.length < 2)
            continue;
        const by_key = new Map(group.map((entry) => [entry.route.apiKey, entry.route]));
        const ordered_keys = order_keys_by_health(group.map((entry) => entry.route.apiKey));
        group.forEach((entry, position) => {
            const route = by_key.get(ordered_keys[position]);
            if (route)
                ordered[entry.index] = route;
        });
    }
    return ordered;
};
