// Shared short-lived-token cache: mint on demand, cache until expiry, dedupe
// concurrent mint attempts. The mint function returns { token, expires_at }.
// Used by reflection-token.js and isonai-token.js.

export const create_token_cache = (mint, default_ttl_ms = 7 * 24 * 3_600_000) => {
  const EXPIRY_MARGIN_MS = 30_000;
  let cached = null;
  let pending = null;
  return async () => {
    if (cached && cached.expires_at - Date.now() > EXPIRY_MARGIN_MS) return cached.token;
    if (!pending) {
      const attempt = (async () => {
        const result = await mint();
        const token = String(result?.token ?? "");
        if (!token) throw new Error("token mint returned no token");
        const expires_at = Number.isFinite(result?.expires_at)
          ? result.expires_at
          : Date.now() + default_ttl_ms;
        cached = { token, expires_at };
        return token;
      })();
      pending = attempt;
      const clear = () => {
        if (pending === attempt) pending = null;
      };
      attempt.then(clear, clear);
    }
    return pending;
  };
};
