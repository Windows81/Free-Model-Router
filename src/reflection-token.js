// Reflection Playground JWT provisioning.
//
// The platform's /api-keys flow needs a paid plan, but the playground mints a
// 5-minute ES256 JWT from the browser session cookie at
// POST /api/playground/credentials. The session cookie lasts about a day, so
// keeping it in keys.json and minting on demand is the durable source.
//
// The org and project ids are re-read from the platform when they are not
// configured, so a user who switches workspace does not need a code edit.

import keysFile from "../keys.json"

const SETTINGS = keysFile.reflection ?? {}
const MINT_URL = "https://platform.reflection.ai/api/playground/credentials"
const ORGS_URL = "https://platform.reflection.ai/api/organizations"
const PROJECTS_URL = "https://platform.reflection.ai/api/projects"
const ORIGIN = "https://platform.reflection.ai"

// Renew before the token dies rather than handing a nearly expired JWT to a
// long streaming request.
const EXPIRY_MARGIN_MS = 30_000

let cached = null
let pending = null
let ids = null

const session_cookie = () => String(SETTINGS.session_cookie ?? "").trim()

const read_json = async (url, init) => {
  const response = await fetch(url, init)
  if (!response.ok) throw new Error(`Reflection ${url}: HTTP ${response.status}`)
  return response.json()
}

const resolve_ids = async (cookie) => {
  if (ids) return ids
  const configured_org = String(SETTINGS.organization_id ?? "").trim()
  const configured_project = String(SETTINGS.project_id ?? "").trim()
  if (configured_org && configured_project) {
    ids = { organization_id: configured_org, project_id: configured_project }
    return ids
  }
  const headers = { Cookie: cookie }
  const [organizations, projects] = await Promise.all([
    read_json(ORGS_URL, { headers }),
    read_json(PROJECTS_URL, { headers }),
  ])
  const org = (organizations?.data ?? []).find((entry) => entry?.id === configured_org) ?? organizations?.data?.[0]
  const project = (projects?.data ?? []).find(
    (entry) => entry?.id === configured_project && (configured_org ? entry?.organization?.id === configured_org : true),
  ) ?? projects?.data?.[0]
  if (!org?.id || !project?.id) throw new Error("Reflection: no organization or project on this session")
  ids = { organization_id: org.id, project_id: project.id }
  return ids
}

const mint = async () => {
  const cookie = session_cookie()
  if (!cookie) throw new Error("Reflection: no session cookie in keys.json")
  const { organization_id, project_id } = await resolve_ids(cookie)
  const payload = await read_json(MINT_URL, {
    method: "POST",
    headers: {
      Cookie: cookie,
      "Content-Type": "application/json",
      Origin: ORIGIN,
      Referer: `${ORIGIN}/playground`,
    },
    body: JSON.stringify({ organization_id, project_id }),
  })
  const token = String(payload?.token ?? "")
  const expires_at = Date.parse(payload?.expires_at ?? "")
  if (!token || !Number.isFinite(expires_at)) throw new Error("Reflection: credential response had no token or expiry")
  cached = { token, expires_at }
  return token
}

/** Return a fresh playground JWT, minting a new one when the cached one ages out. */
export const reflection_api_key = async () => {
  if (cached && cached.expires_at - Date.now() > EXPIRY_MARGIN_MS) return cached.token
  if (!pending) {
    const attempt = mint()
    pending = attempt
    const clear = () => {
      if (pending === attempt) pending = null
    }
    attempt.then(clear, clear)
  }
  return pending
}
