// @bun
// Family-agnostic key-shape regex suite for the free-model-catalog ledger.
//
// Goal: find more keys quickly. The suite matches by SHAPE, not by provider,
// so a key from a provider we have never seen is caught as long as its shape
// is one that working families use. There is no per-provider tuning.
//
// Shapes (13) derived from the 28 ledger families in keys.json and validated
// by scripts/keyregex-test.mjs: 100% recall on the ledger, precision measured
// on the downloaded provenance corpus plus local decoys.
//
// Anti-placeholder guard: any token made of 8+ identical characters
// (sk-xxxxx..., aaaaaaaa) is rejected as a placeholder.

// Anti-placeholder guard: reject tokens that are obvious filler. Shapes:
//   (1) an 8+ run of one repeated character (sk-xxxxx..., aaaaaaaa)
//   (2) an 8+ sequential run of digits or letters, either direction and case
//       (1234567890, abcdefgh, ZYXWVUTS)
//   (3) a 10+ alternating letter-digit run, either direction (a1b2c3d4e5,
//       1a2b3c4d5e, q1w2e3r4 — the keyboard-walk filler)
// Placed BEFORE the token class so it scans the whole token, never per-char.
const ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
const WINDOW = 8;
const SEQ_WINDOWS = new Set();
{
  const fwd = ALPHABET;
  const rev = [...ALPHABET].reverse().join("");
  for (let i = 0; i + WINDOW <= ALPHABET.length; i++) {
    SEQ_WINDOWS.add(fwd.slice(i, i + WINDOW));
    SEQ_WINDOWS.add(rev.slice(i, i + WINDOW));
  }
}
const SEQ_ALT = [...SEQ_WINDOWS].join("|");
const NO_REPEAT = (tokenClass) =>
  `(?![${tokenClass}]*([A-Za-z0-9])\\1{7,})(?![${tokenClass}]*(?:${SEQ_ALT}))(?![${tokenClass}]*(?:(?:[A-Za-z]\\d){5,}|(?:\\d[A-Za-z]){5,}))`;
// Bare-token boundary: match only standalone tokens, never substrings of a
// longer alnum run. A 32-hex slice inside a 48-char base64 blob must not
// match the bare-32 shape.
const B = (charset, len) =>
  `(?<![A-Za-z0-9])${NO_REPEAT(charset)}${charset}{${len}}(?![A-Za-z0-9])`;
// Prefixed boundary: the token must END at an alnum boundary, so
// sk- + 32 alnum does not match the first 32 chars of an OpenAI sk- + 48 key.
const P = (prefix, charset, len) =>
  `${prefix}${NO_REPEAT(charset)}${charset}{${len}}(?![A-Za-z0-9])`;

export const STRICT = [
  // sk-<word>-<token>: dashed sk- keys. Covers xkiro, openpaths, folkrouter,
  // nararouter, merkium, cheapllm, wowrouter, airforce, and any future
  // gateway that mints sk-<word>-<token>. Token 30..64 base62/_-; shorter
  // than OpenAI sk-proj- (~100) and Anthropic sk-ant-api03- (~90), so those
  // do not match. Placeholder guard applied to the token.
  ["sk-dashed", new RegExp(`sk-(?!ant-)[a-z]+-${NO_REPEAT("A-Za-z0-9_-")}[A-Za-z0-9_-]{30,64}(?![A-Za-z0-9])`)],

  // sk_<word>_<token>: underscore sk- keys. Covers mixlayer, kitani.
  ["sk-underscored", new RegExp(`sk_[a-z]+_${NO_REPEAT("A-Za-z0-9_-")}[A-Za-z0-9_-]{40,64}(?![A-Za-z0-9])`)],

  // <word>-<token>: short dashed prefix, no sk-. Covers llmtr (llmtr-hex48),
  // felo (fk-alnum48), freeinference (hyi-43). Min 40 keeps masked 31-char
  // tails out; Anthropic sk-ant-api03- (~57) still lands here.
  ["dashed-token", new RegExp(`[a-z]{2,8}-${NO_REPEAT("A-Za-z0-9_-")}[A-Za-z0-9_-]{40,80}(?![A-Za-z0-9])`)],

  // <word>_<token>: short underscore prefix, no sk_. Covers freeai (fai_32),
  // zrouter (zr_68).
  ["underscore-token", new RegExp(`[a-z]{2,8}_${NO_REPEAT("A-Za-z0-9_-")}[A-Za-z0-9_-]{30,80}(?![A-Za-z0-9])`)],

  // <word>_live_<hex>: live-gateway keys. Covers cheapinference (ci_live_),
  // opengateway (ogw_live_).
  ["word_live_hex", new RegExp(`[a-z]{2,8}_live_${NO_REPEAT("0-9a-f")}[0-9a-f]{32,64}(?![A-Za-z0-9])`)],

  // <word>_public_<word>: public shared keys. Covers nextrouter
  // (nr_public_nextrouter_free). Tail floor of 10 keeps "public_key" out.
  ["word_public", /[a-z]{2,8}_public_[a-z0-9_]{10,30}/],

  // nvapi-<token>: NVIDIA API keys.
  ["nvapi", new RegExp(`nvapi-${NO_REPEAT("A-Za-z0-9_-")}[A-Za-z0-9_-]{50,70}(?![A-Za-z0-9])`)],

  // hex32.alnum16: zhipuai-style keys. The dot is the distinctive marker;
  // base32.uuid and hex-hex do not match.
  ["hex32-dot-alnum16", new RegExp(`${NO_REPEAT("0-9a-f")}[0-9a-f]{32}\\.[A-Za-z0-9]{16}(?![A-Za-z0-9])`)],

  // sk-<hex32>: short hex sk- keys (fraunhofer). Hex charset is what makes
  // it tight; OpenAI keys carry letters beyond f.
  ["sk-hex32", new RegExp(P("sk-", "[0-9a-f]", 32))],
];

export const LOOSE = [
  // sk-<alnum 18..24>: short sk- keys (24-char nous key). Cap of 24 keeps
  // masked 31-char tails out.
  ["sk-short", new RegExp(P("sk-", "[A-Za-z0-9]", "18,24"))],

  // sk-<alnum 32..48>: generic sk- keys. Covers sensenova (32), the 40-char
  // nous keys, agnes and bansos (48). Indistinguishable from OpenAI classic
  // sk-48 keys; every OpenAI key matches.
  ["sk-32to48", new RegExp(P("sk-", "[A-Za-z0-9]", "32,48"))],

  // bare 24 alnum: gitcode keys.
  ["bare-24", new RegExp(B("[A-Za-z0-9]", 24))],

  // bare 32 alnum: mistral keys.
  ["bare-32", new RegExp(B("[A-Za-z0-9]", 32))],

  // bare 40 alnum: cohere keys.
  ["bare-40", new RegExp(B("[A-Za-z0-9]", 40))],

  // bare 48 alnum: crowllm keys.
  ["bare-48", new RegExp(B("[A-Za-z0-9]", 48))],

  // UUID: codebuff session token is a UUID. Every UUID in every codebase
  // matches; heaviest false-positive shape alongside JWT.
  ["uuid", /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/],

  // JWT: three dot-separated base64url segments. Covers the kilo key.
  // Every auth JWT in every codebase matches; heaviest false-positive shape.
  ["jwt", /eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/],
];

export const ALL = [...STRICT, ...LOOSE];

/**
 * GitHub code search export. The web UI's regex engine (RE2) rejects
 * look-around and backreferences, so the local boundaries cannot cross over.
 * RE2 does accept \b, so every shape keeps its word-boundary anchors here —
 * an unanchored [A-Za-z0-9]{32} matches inside any URL or base64 blob. The
 * placeholder guard is dropped (needs backreference); the guarded suite
 * (scan) re-applies it on downloaded files.
 */
export const GH = [
  ["sk-dashed", /\bsk-[a-z]+-[A-Za-z0-9_-]{30,64}/],
  ["sk-underscored", /\bsk_[a-z]+_[A-Za-z0-9_-]{40,64}/],
  ["dashed-token", /\b[a-z]{2,8}-[A-Za-z0-9_-]{40,80}/],
  ["underscore-token", /\b[a-z]{2,8}_[A-Za-z0-9_-]{30,80}/],
  ["word_live_hex", /\b[a-z]{2,8}_live_[0-9a-f]{32,64}\b/],
  ["word_public", /\b[a-z]{2,8}_public_[a-z0-9_]{10,30}/],
  ["nvapi", /\bnvapi-[A-Za-z0-9_-]{50,70}/],
  ["hex32-dot-alnum16", /\b[0-9a-f]{32}\.[A-Za-z0-9]{16}\b/],
  ["sk-hex32", /\bsk-[0-9a-f]{32}\b/],
  ["sk-short", /\bsk-[A-Za-z0-9]{18,24}\b/],
  ["sk-32to48", /\bsk-[A-Za-z0-9]{32,48}\b/],
  ["bare-24", /\b[A-Za-z0-9]{24}\b/],
  ["bare-32", /\b[A-Za-z0-9]{32}\b/],
  ["bare-40", /\b[A-Za-z0-9]{40}\b/],
  ["bare-48", /\b[A-Za-z0-9]{48}\b/],
  ["uuid", /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/],
  ["jwt", /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/],
];

/** Build a GitHub code-search query from a GH shape regex. */
export const gh_query = (shape, extra = "") => {
  const [, re] = GH.find(([n]) => n === shape) ?? [];
  if (!re) throw new Error(`no GH shape ${shape}`);
  return `content:/(?-i)${re.source}/${extra}`;
};

/** Which shapes match inside a text, with the matched span. */
export const scan = (text, tier = "all") => {
  const rules = tier === "strict" ? STRICT : tier === "loose" ? LOOSE : ALL;
  const hits = [];
  for (const [shape, re] of rules) {
    const found = text.match(re);
    if (found) hits.push({ shape, match: found[0] });
  }
  return hits;
};
