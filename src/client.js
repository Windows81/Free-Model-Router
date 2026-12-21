// Converted from TypeScript to plain JS (types erased).
import { create_openai_stream_model } from "../../shared/openai-stream-model.js";
import { routes_for_model } from "./catalog.js";
export const CatalogModel = create_openai_stream_model({
    provider: "freemodels",
    error_prefix: "Free model catalog",
    routes_for_model,
});
