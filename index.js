// Converted from TypeScript to plain JS (types erased).
import { Model, Plugin, Provider } from "@opencode/plugin";
import { Schema } from "effect";
import { CatalogModel } from "./src/client.js";
import { AUTO_MODEL_ID, PROVIDER_ID, SDK_PACKAGE, active_model_list, prime_catalog, refresh_catalog, } from "./src/catalog.js";
const zero_cost = Schema.decodeSync(Model.Cost)({
    input: 0,
    output: 0,
    cache: { read: 0, write: 0 },
});
const REASONING_VARIANTS = [
    { id: "none", settings: { reasoningEffort: "none" } },
    { id: "low", settings: { reasoningEffort: "low" } },
    { id: "high", settings: { reasoningEffort: "high" } },
    { id: "max", settings: { reasoningEffort: "max" } },
];
const capabilities_for = (inputs) => ({
    tools: true,
    input: (inputs.length > 0 ? [...inputs] : ["text"]),
    output: ["text"],
});
const build_model_infos = (provider_id, models) => {
    const widest_context = Math.max(...models.map((model) => model.context), 1);
    const widest_output = Math.max(...models.map((model) => model.output), 1);
    const every_input = [...new Set(models.flatMap((model) => model.inputs))];
    return [
        {
            ...Model.Info.default(provider_id, Model.ID.make(AUTO_MODEL_ID)),
            name: "Free Models - auto",
            limit: { context: widest_context, output: widest_output },
            capabilities: capabilities_for(every_input),
            variants: [...REASONING_VARIANTS],
            cost: [zero_cost],
        },
        ...models.map((model) => ({
            ...Model.Info.default(provider_id, Model.ID.make(model.id)),
            name: model.label,
            limit: { context: model.context, output: model.output },
            capabilities: capabilities_for(model.inputs),
            variants: (model.variants && model.variants.length > 0 ? model.variants : [...REASONING_VARIANTS]),
            cost: [zero_cost],
        })),
    ];
};
export default Plugin.define({
    id: "opencode.provider.free-model-catalog",
    async setup(ctx) {
        if (ctx.location.workspaceID !== undefined)
            return;
        // Disk only: the cached catalogue paints instantly, and the network sweep
        // below replaces it without holding up any other provider's registration.
        await prime_catalog();
        const provider_id = Provider.ID.make(PROVIDER_ID);
        await ctx.provider.transform((editor) => {
            editor.add({
                info: { ...Provider.Info.empty(provider_id), name: "Free Models", package: `aisdk:${SDK_PACKAGE}` },
                models: build_model_infos(provider_id, active_model_list()),
            });
        });
        await ctx.aisdk.hook("sdk", (event) => {
            if (event.package !== SDK_PACKAGE)
                return;
            event.sdk = { languageModel: (model_id) => new CatalogModel(model_id) };
        }, { providerID: PROVIDER_ID });
        console.log(`[free-model-catalog] primed with ${active_model_list().length} models`);
        // Detach the network sweep so the host never waits on it: disk paint above
        // is enough for any short-lived command, and the TUI keeps running anyway.
        const refresh_timer = setTimeout(() => {
            void (async () => {
                try {
                    const sweeps = await refresh_catalog();
                    const refreshed = active_model_list();
                    await ctx.provider.transform((editor) => {
                        editor.models.set(provider_id, build_model_infos(provider_id, refreshed));
                    });
                    await ctx.provider.reload();
                    for (const sweep of sweeps) {
                        console.log(`[free-model-catalog] ${sweep.source} ${sweep.origin}: ${sweep.count} free models` +
                            (sweep.fetched_at ? ` (fetched ${sweep.fetched_at})` : ""));
                    }
                    console.log(`[free-model-catalog] refreshed to ${refreshed.length} models`);
                }
                catch (error) {
                    console.log(`[free-model-catalog] background refresh failed: ${error instanceof Error ? error.message : String(error)}`);
                }
            })();
        }, 0);
        refresh_timer.unref();
    },
});
