// The server loader resolves the plugin entrypoint as index.ts and appends
// its own `export default`; a static re-export of `default` collides with it.
// A dynamic import avoids both the TDZ and export-* conflicts. All plugin
// logic stays in plain JS (project rule: JS only).
const module = await import("./index.js");
export default module.default;
