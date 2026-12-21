import crypto from "node:crypto";

const AGENT_ID = 'base2-free';
const ROTATION_MS = 6 * 60 * 60 * 1000;
const BASE = 'https://www.codebuff.com';

let TOKEN = '';
let USER_ID = '';
let currentModel = '';
let session = null;
let run = null;
let draining = [];
let cooldownUntil = 0;
let refreshPromise = null;
let currentLease = null;
let DEVICE_HEADERS = {};
let CATALOG_FETCH_ID = null;

const DESKTOP_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Freebuff/0.0.212 Chrome/156.0.8078.109 Electron/45.5.0 Safari/537.36';
const CLI_UA = 'Freebuff-CLI/0.0.105';
const CHAT_UA = 'ai-sdk/openai-compatible/0.2.39/codebuff';

const DEVICE_PRIVATE_KEY_B64URL = 'MC4CAQAwBQYDK2VwBCIEIN6KejAbD78WV0fRr5v-k1-3uyhd2inkU0TidnIRyIyJ';
const DEVICE_KEY_ID = 'cnw_QdJQZLya4E6SHPo09h';
const DEVICE_API_HOST = 'https://www.codebuff.com';
const DEVICE_ACCOUNT_ID = '3bb1a503-e66c-4120-af28-282b132d5619';

let CHAT_HEADERS = {};


function b64urlDecode(v) {
  const b64 = v.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}
function b64urlEncode(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
async function sha256Hex(bytes) {
  const buf = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}
let _deviceKey = null;
async function getDeviceKey() {
  if (_deviceKey) return _deviceKey;
  const pkcs8 = b64urlDecode(DEVICE_PRIVATE_KEY_B64URL);
  const key = await crypto.subtle.importKey('pkcs8', pkcs8, { name: 'Ed25519' }, false, ['sign']);
  _deviceKey = key;
  return key;
}
async function fetchCatalog() {
  if (CATALOG_FETCH_ID) return CATALOG_FETCH_ID;
  try {
    const dh = await deviceHeaders('GET', BASE + '/api/v1/freebuff/models', null);
    const res = await fetch(BASE + '/api/v1/freebuff/models', {
      method: 'GET',
      headers: { ...baseHeaders(DESKTOP_UA), ...dh, 'x-freebuff-catalog-protocol': '1', 'x-freebuff-client': 'cli' },
    });
    if (!res.ok) return null;
    const data = await res.json();
    CATALOG_FETCH_ID = data.fetchId || data.fetch_id || null;
    return CATALOG_FETCH_ID;
  } catch (e) {
    return null;
  }
}

async function deviceHeaders(method, url, bodyStr) {
  // Ensure catalog is fetched (and fetchId is available) before signing
  if (!CATALOG_FETCH_ID) await fetchCatalog();
  try {
    const key = await getDeviceKey();
    const ts = Date.now();
    const bodyBytes = new TextEncoder().encode(bodyStr || '');
    const hash = await sha256Hex(bodyBytes);
    const path = new URL(url).pathname;
    const payload = ['freebuff-device-v1', method.toUpperCase(), path, String(ts), hash, CATALOG_FETCH_ID || ''].join('\n');
    const sig = new Uint8Array(await crypto.subtle.sign('Ed25519', key, new TextEncoder().encode(payload)));
    const result = {
      'x-freebuff-device-key': DEVICE_KEY_ID,
      'x-freebuff-device-ts': String(ts),
      'x-freebuff-device-sig': b64urlEncode(sig),
    };
    if (CATALOG_FETCH_ID) result['x-freebuff-catalog-fetch'] = CATALOG_FETCH_ID;
    return result;
  } catch (e) {
    return {};
  }
}

function configure(token, userId) {
  TOKEN = (token || '').trim();
  USER_ID = (userId || '').trim();
  CHAT_HEADERS = {
    'User-Agent': CHAT_UA,
    'x-freebuff-sse-gzip-recovery': '1',
  };
}

function baseHeaders(ua) {
  const h = {
    'Content-Type': 'application/json',
    'Accept': 'application/json, text/event-stream',
    'User-Agent': ua,
    'Authorization': `Bearer ${TOKEN}`,
  };
  if (USER_ID) h['x-freebuff-acting-user-id'] = USER_ID;
  return h;
}

function parseTime(value) {
  if (!value) return 0;
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? 0 : ms;
}

function clientBase36Id() {
  let id = Math.random().toString(36).slice(2, 15);
  while (id.length < 13) id += Math.floor(Math.random() * 36).toString(36);
  return id.slice(0, 13);
}

function clone(value) {
  if (Array.isArray(value)) return value.map(clone);
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = clone(v);
    return out;
  }
  return value;
}

async function createSession(model) {
  const dh = await deviceHeaders('POST', BASE + '/api/v1/freebuff/session', null);
  const headers = { ...baseHeaders(DESKTOP_UA), ...dh };
  if (model) headers['x-freebuff-model'] = model;
  const res = await fetch(`${BASE}/api/v1/freebuff/session`, { method: 'POST', headers });
  if (!res.ok) {
    const t = await res.text().catch(() => '');
    throw new Error(`session ${res.status}: ${t.slice(0, 200)}`);
  }
  return res.json();
}

async function getSession(instanceId) {
  const dh = await deviceHeaders('GET', BASE + '/api/v1/freebuff/session', null);
  const res = await fetch(`${BASE}/api/v1/freebuff/session`, { method: 'GET', headers: { ...baseHeaders(DESKTOP_UA), ...dh, 'x-freebuff-instance-id': instanceId } });
  if (res.status === 404) return { status: 'disabled' };
  if (!res.ok) {
    const t = await res.text().catch(() => '');
    throw new Error(`get session ${res.status}: ${t.slice(0, 200)}`);
  }
  return res.json();
}

async function endSession(instanceId) {
  const res = await fetch(`${BASE}/api/v1/freebuff/session`, { method: 'DELETE', headers: { ...baseHeaders(DESKTOP_UA), ...(instanceId ? { 'x-freebuff-instance-id': instanceId } : {}) } });
  if (res.status === 404) return;
  if (!res.ok) throw new Error(`end session ${res.status}`);
}

async function startRun(agentId) {
  const bodyStr = JSON.stringify({ action: 'START', agentId });
  const dh = await deviceHeaders('POST', BASE + '/api/v1/agent-runs', bodyStr);
  const res = await fetch(`${BASE}/api/v1/agent-runs`, { method: 'POST', headers: { ...baseHeaders(CLI_UA), ...dh }, body: bodyStr });
  if (!res.ok) {
    const t = await res.text().catch(() => '');
    throw new Error(`start run ${res.status}: ${t.slice(0, 200)}`);
  }
  const parsed = await res.json();
  if (!parsed.runId) throw new Error('start run response missing runId');
  return parsed.runId;
}

async function finishRun(runId, totalSteps) {
  const bodyStr = JSON.stringify({ action: 'FINISH', runId, status: 'completed', totalSteps, directCredits: 0, totalCredits: 0 });
  const dh = await deviceHeaders('POST', BASE + '/api/v1/agent-runs', bodyStr);
  const res = await fetch(`${BASE}/api/v1/agent-runs`, { method: 'POST', headers: { ...baseHeaders(CLI_UA), ...dh }, body: bodyStr });
  if (!res.ok) throw new Error(`finish run ${res.status}`);
}

async function refreshSession(model) {
  const current = session;
  let state;
  if (current && current.status === 'queued' && current.instanceID) {
    state = await getSession(current.instanceID);
  } else {
    state = await createSession(model);
  }
  for (let i = 0; i < 5; i++) {
    const status = String(state.status || '').trim();
    if (status === 'disabled') { session = { status: 'disabled' }; return; }
    if (status === 'active') {
      const instanceID = String(state.instanceId || '').trim();
      if (!instanceID) throw new Error('free session active response missing instanceId');
      session = { status: 'active', instanceID, expiresAt: parseTime(state.expiresAt), model: String(state.model || '').trim(), createdByUs: true };
      return;
    }
    if (status === 'queued') {
      const instanceID = String(state.instanceId || '').trim();
      const delay = (state.estimatedWaitMs && state.estimatedWaitMs > 0) ? Math.min(Math.max(state.estimatedWaitMs, 1000), 5000) : 5000;
      session = { status: 'queued', instanceID, position: Math.max(state.position || 0, 1), queueDepth: Math.max(state.queueDepth || 0, Math.max(state.position || 0, 1)), pollAt: Date.now() + delay, retryAfter: delay };
      return;
    }
    if (status === 'none' || status === 'ended' || status === 'superseded') {
      state = await createSession(model);
      continue;
    }
    throw new Error(`unexpected free session status "${state.status}"`);
  }
  throw new Error('free session refresh did not settle');
}

async function ensureSession(model) {
  if (model) currentModel = model;
  for (;;) {
    const now = Date.now();
    if (session && session.status === 'active') {
      if (model && session.model && session.model !== model) throw new Error(`session model mismatch: ${session.model} vs ${model}`);
      if (!session.expiresAt || now < session.expiresAt - 5000) return session.instanceID;
    }
    if (session && session.status === 'queued') {
      if (session.pollAt && now < session.pollAt) throw new Error('waiting room queued');
    }
    if (refreshPromise) { await refreshPromise; continue; }
    refreshPromise = refreshSession(model).finally(() => { refreshPromise = null; });
    await refreshPromise;
  }
}

async function rotateAgent(agentId) {
  if (Date.now() < cooldownUntil) throw new Error(`cooldown until ${new Date(cooldownUntil).toISOString()}`);
  const runId = await startRun(agentId);
  const oldRun = run;
  run = { id: runId, agentID: agentId, startedAt: Date.now(), inflight: 0, requestCount: 0, finishing: false, traceSessionId: crypto.randomUUID() };
  if (oldRun) {
    draining.push(oldRun);
    finishIfReady(oldRun).catch(() => {});
  }
}

async function acquire(model) {
  if (Date.now() < cooldownUntil) throw new Error(`cooldown until ${new Date(cooldownUntil).toISOString()}`);
  if (!run || Date.now() - run.startedAt >= ROTATION_MS) await rotateAgent(AGENT_ID);
  const instanceId = await ensureSession(model);
  run.inflight++;
  run.requestCount++;
  return { run, instanceId };
}

function release(r) {
  if (!r) return;
  if (r.inflight > 0) r.inflight--;
  finishIfReady(r).catch(() => {});
}

async function finishIfReady(r) {
  if (!r || r.inflight > 0 || r.finishing) return;
  const current = run;
  if (current === r) return;
  r.finishing = true;
  try {
    await finishRun(r.id, r.requestCount);
    draining = draining.filter((x) => x !== r);
  } catch (e) {
    r.finishing = false;
    throw e;
  }
}

function invalidateSession() {
  session = null;
}

function markCooldown(ms, reason) {
  cooldownUntil = Date.now() + ms;
}

async function adaptRequest(body) {
  const model = String(body?.model || '').trim();
  const { run: lease, instanceId } = await acquire(model);
  currentLease = lease;
  const bodyStr = JSON.stringify(body);
  const dh = await deviceHeaders('POST', BASE + '/api/v1/chat/completions', bodyStr);
  DEVICE_HEADERS = { ...CHAT_HEADERS, ...dh };
  const cloned = clone(body);
  let metadata = cloned.codebuff_metadata;
  if (!metadata || typeof metadata !== 'object') metadata = {};
  metadata.run_id = lease.id;
  metadata.client_id = clientBase36Id();
  metadata.trace_session_id = lease.traceSessionId;
  metadata.cost_mode = 'free';
  if (instanceId) metadata.freebuff_instance_id = instanceId;
  cloned.codebuff_metadata = metadata;
  cloned.provider = { allow_fallbacks: true, data_collection: "deny" };
  cloned.stream = true;
  return cloned;
}

function releaseCurrent() {
  const l = currentLease;
  currentLease = null;
  if (l) release(l);
}

export { configure, adaptRequest, releaseCurrent };
export function headers() { return Object.keys(DEVICE_HEADERS).length ? DEVICE_HEADERS : CHAT_HEADERS; }