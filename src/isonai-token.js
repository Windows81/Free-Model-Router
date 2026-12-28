// IsonAI JWT provisioning.
//
// IsonAI auth is a plain login: POST /api/login with email and password
// returns an access_token JWT that lasts 7 days (Max-Age=604800 on the
// cookie). The token is used as a Bearer credential on /v1/* endpoints.
// Keeping the password base64-encoded in keys.json and logging in on demand
// is the durable source, mirroring reflection-token.js.

import keysFile from "../keys.json"
import { create_token_cache } from "./token-cache.js"

const SETTINGS = keysFile.isonai ?? {}
const LOGIN_URL = "https://www.isonai.com/api/login"
const ORIGIN = "https://www.isonai.com"

const login_credentials = () => {
  const email = String(SETTINGS.email ?? "").trim()
  const password_b64 = String(SETTINGS.password_base64 ?? "").trim()
  if (!email || !password_b64) throw new Error("IsonAI: no email/password in keys.json")
  let password
  try {
    password = Buffer.from(password_b64, "base64").toString("utf8")
  }
  catch {
    throw new Error("IsonAI: password_base64 is not valid base64")
  }
  return { email, password }
}

const jwt_expiry_ms = (token) => {
  try {
    const payload_b64 = String(token).split(".")[1]
    const json = Buffer.from(payload_b64, "base64url").toString("utf8")
    const exp_seconds = Number(JSON.parse(json)?.exp)
    return Number.isFinite(exp_seconds) ? exp_seconds * 1000 : null
  }
  catch {
    return null
  }
}

const login = async () => {
  const { email, password } = login_credentials()
  const response = await fetch(LOGIN_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: ORIGIN,
      Referer: `${ORIGIN}/`,
    },
    body: JSON.stringify({ email, password }),
  })
  if (!response.ok) throw new Error(`IsonAI login: HTTP ${response.status}`)
  const payload = await response.json()
  const token = String(payload?.access_token ?? "")
  if (!token) throw new Error("IsonAI login: no access_token in response")
  const expires_at = jwt_expiry_ms(token)
  return { token, expires_at: expires_at ?? Date.now() + 7 * 24 * 3_600_000 }
}

export const isonai_api_key = create_token_cache(login, 7 * 24 * 3_600_000)
