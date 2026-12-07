/**
 * Central API access for the Workdesk frontend.
 *
 * - Base URL comes from VITE_API_BASE_URL (defaults to "/api", served same-origin
 *   through the nginx gateway in Docker and through the Vite dev proxy locally).
 * - Auth is explicit: the user signs in with email/password or Google (see the auth
 *   provider + login screen). Tokens are cached in localStorage and refreshed
 *   automatically on 401; a failed refresh clears the session.
 */

export const API_BASE_URL: string =
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') || '/api';

const ACCESS_KEY = 'td_access_token';
const REFRESH_KEY = 'td_refresh_token';
const PERSIST_KEY = 'td_remember';

interface Tokens { accessToken: string; refreshToken: string }

interface AuthResult {
  accessToken: string;
  accessTokenExpiresAt: string;
  refreshToken: string;
  user: unknown;
}

// "Remember me" → persist in localStorage (survives browser restart).
// Otherwise → sessionStorage (cleared when the tab/window closes).
function stores(): Storage[] {
  const out: Storage[] = [];
  try { out.push(window.localStorage); } catch { /* unavailable */ }
  try { out.push(window.sessionStorage); } catch { /* unavailable */ }
  return out;
}

function readTokens(): Tokens | null {
  for (const s of stores()) {
    try {
      const accessToken = s.getItem(ACCESS_KEY);
      const refreshToken = s.getItem(REFRESH_KEY);
      if (accessToken && refreshToken) return { accessToken, refreshToken };
    } catch { /* ignore */ }
  }
  return null;
}

function writeTokens(t: Tokens, remember = true) {
  memoryTokens = null;
  try {
    const target = remember ? window.localStorage : window.sessionStorage;
    // Overwrite in place, never clear-then-write: another tab reading mid-write must not see "no session".
    // The other store is emptied so tokens never linger in the wrong place.
    for (const s of stores()) if (s !== target) for (const k of [ACCESS_KEY, REFRESH_KEY, PERSIST_KEY]) s.removeItem(k);
    target.setItem(ACCESS_KEY, t.accessToken);
    target.setItem(REFRESH_KEY, t.refreshToken);
    target.setItem(PERSIST_KEY, remember ? '1' : '0');
  } catch {
    memoryTokens = t;   // storage unavailable — in-memory only
  }
}

function clearTokens() {
  for (const s of stores()) {
    try {
      s.removeItem(ACCESS_KEY);
      s.removeItem(REFRESH_KEY);
      s.removeItem(PERSIST_KEY);
    } catch { /* ignore */ }
  }
  memoryTokens = null;
  sessionConfirmed = false;
}

// Whether the active session was started with "remember me".
function rememberPref(): boolean {
  for (const s of stores()) {
    try { const v = s.getItem(PERSIST_KEY); if (v !== null) return v === '1'; } catch { /* ignore */ }
  }
  return true;
}

// Storage is the truth, re-read on every call: localStorage is shared by every tab, so whichever tab renews
// the session hands the new tokens to the rest (a per-tab copy went stale the moment another tab renewed).
// Memory is only for when storage itself throws.
let memoryTokens: Tokens | null = null;
const currentTokens = (): Tokens | null => readTokens() ?? memoryTokens;

// Only a session that actually worked on this page can "expire": a dead token found at boot, or a request
// racing a sign-out, just means "signed out", which the sign-in screen already says.
let sessionConfirmed = false;

export class ApiError extends Error {
  status: number;
  body: unknown;
  constructor(status: number, message: string, body?: unknown) {
    super(message);
    this.status = status;
    this.body = body;
  }
}

async function rawFetch(path: string, init: RequestInit): Promise<Response> {
  const url = path.startsWith('http') ? path : `${API_BASE_URL}${path}`;
  return fetch(url, init);
}

async function parseError(res: Response): Promise<ApiError> {
  let body: unknown;
  let message = `${res.status} ${res.statusText}`;
  try {
    body = await res.json();
    const b = body as { title?: string; detail?: string; message?: string };
    message = b.detail || b.title || b.message || message;
  } catch { /* non-JSON */ }
  return new ApiError(res.status, message, body);
}

// ---- Auth ----------------------------------------------------------------

async function loginRequest(email: string, password: string): Promise<AuthResult> {
  const res = await rawFetch('/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) throw await parseError(res);
  return res.json();
}

/** Email + password sign-in. Stores tokens on success. */
export async function loginWithPassword(email: string, password: string, remember = true): Promise<void> {
  const result = await loginRequest(email, password);
  writeTokens({ accessToken: result.accessToken, refreshToken: result.refreshToken }, remember);
}

export interface SessionUser { role?: string; permissions?: string[] }

/** Sign in with a Google id_token (from Google Identity Services). Access is controlled: only a
 *  provisioned, active account may sign in — an unknown account is rejected by the API (403).
 *  Returns the user's role + resolved permission keys. */
export async function loginWithGoogleIdToken(idToken: string, remember = true): Promise<SessionUser> {
  const res = await rawFetch('/auth/google', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idToken }),
  });
  if (!res.ok) throw await parseError(res);
  const result = (await res.json()) as AuthResult;
  writeTokens({ accessToken: result.accessToken, refreshToken: result.refreshToken }, remember);
  return (result.user as SessionUser | undefined) ?? {};
}

export function isAuthenticated(): boolean {
  return !!currentTokens();
}

// When the hourly access token lapses, every request on the page gets a 401 in the same moment, and the
// refresh token is single-use: the first renewal rotates it and every other one presents a dead token. That
// signed people out every hour. So all callers share ONE in-flight renewal (the API also forgives a
// same-instant race across tabs — RefreshTokenHandler's grace window).
let inFlightRefresh: Promise<Tokens | null> | null = null;

function refreshTokens(): Promise<Tokens | null> {
  return (inFlightRefresh ??= doRefresh().finally(() => { inFlightRefresh = null; }));
}

/** null = the API refused the refresh token: the session is over. A network drop, 429 or 5xx (the API
 *  restarting mid-deploy) THROWS instead — it says nothing about the session, so it must not sign anyone out. */
async function doRefresh(): Promise<Tokens | null> {
  const current = currentTokens();
  if (!current) return null;
  const res = await rawFetch('/auth/refresh', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken: current.refreshToken }),
  });
  if (res.status === 400 || res.status === 401 || res.status === 403) return null;
  if (!res.ok) throw await parseError(res);
  const result = (await res.json()) as AuthResult;
  const t = { accessToken: result.accessToken, refreshToken: result.refreshToken };
  writeTokens(t, rememberPref());
  return t;
}

function sessionEnded(): never {
  const wasLive = sessionConfirmed;
  clearTokens();
  // Tell the app the session died under the user, so it shows a clear notice instead of a raw 401.
  if (wasLive) try { window.dispatchEvent(new Event('auth:session-expired')); } catch { /* non-browser */ }
  throw new ApiError(401, 'Session expired');
}

/** Manually set tokens (e.g. after an external auth flow). */
export function setAuthTokens(accessToken: string, refreshToken: string) {
  writeTokens({ accessToken, refreshToken });
}
/** Clear the session (logout). */
export function clearAuth() {
  clearTokens();
}

// ---- Core request ---------------------------------------------------------

async function authedFetch(path: string, init: RequestInit, retry = true): Promise<Response> {
  // No tokens while this page had a live session = another tab signed out.
  const tokens = currentTokens() ?? sessionEnded();

  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${tokens.accessToken}`);

  let res = await rawFetch(path, { ...init, headers });

  if (res.status === 401 && retry) {
    const refreshed = (await refreshTokens()) ?? sessionEnded();
    const retryHeaders = new Headers(init.headers);
    retryHeaders.set('Authorization', `Bearer ${refreshed.accessToken}`);
    res = await rawFetch(path, { ...init, headers: retryHeaders });
  }
  if (res.ok) sessionConfirmed = true;
  return res;
}

/** keepalive lets a small request outlive the page that sent it (the last active-time report on tab close). */
async function request<T>(method: string, path: string, body?: unknown,
  extraHeaders?: Record<string, string>, keepalive = false): Promise<T> {
  const init: RequestInit = { method, keepalive };
  const headers: Record<string, string> = { ...(extraHeaders ?? {}) };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(body);
  }
  if (Object.keys(headers).length) init.headers = headers;
  const res = await authedFetch(path, init);
  if (!res.ok) throw await parseError(res);
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

export const api = {
  get: <T>(path: string, headers?: Record<string, string>) => request<T>('GET', path, undefined, headers),
  post: <T>(path: string, body?: unknown, keepalive?: boolean) => request<T>('POST', path, body, undefined, keepalive),
  put: <T>(path: string, body?: unknown) => request<T>('PUT', path, body),
  patch: <T>(path: string, body?: unknown) => request<T>('PATCH', path, body),
  del: <T>(path: string, body?: unknown) => request<T>('DELETE', path, body),

  /** Multipart upload (FormData). */
  async upload<T>(path: string, form: FormData): Promise<T> {
    const res = await authedFetch(path, { method: 'POST', body: form });
    if (!res.ok) throw await parseError(res);
    const text = await res.text();
    return (text ? JSON.parse(text) : undefined) as T;
  },

  /** Fetch binary content as a Blob (file/zip downloads). Optional extra headers
   *  headers. */
  async blob(path: string, headers?: Record<string, string>): Promise<Blob> {
    const res = await authedFetch(path, { method: 'GET', headers });
    if (!res.ok) throw await parseError(res);
    return res.blob();
  },

  /** JSON POST that returns binary content (ZIP downloads). */
  async postForBlob(path: string, body?: unknown): Promise<Blob> {
    const res = await authedFetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw await parseError(res);
    return res.blob();
  },

  /** Multipart POST that returns a file back (compress). Same-origin, so headers are readable. */
  async uploadForBlob(path: string, form: FormData): Promise<{ blob: Blob; fileName: string; headers: Headers }> {
    const res = await authedFetch(path, { method: 'POST', body: form });
    if (!res.ok) throw await parseError(res);
    return { blob: await res.blob(), fileName: filenameFrom(res.headers), headers: res.headers };
  },
};

/** Pulls the file name out of a Content-Disposition header ('' when absent). */
function filenameFrom(headers: Headers): string {
  const cd = headers.get('Content-Disposition') ?? '';
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(cd);
  if (encoded) {
    try { return decodeURIComponent(encoded[1]); } catch { /* fall through */ }
  }
  const plain = /filename="?([^";]+)"?/i.exec(cd);
  return plain ? plain[1] : '';
}

/** Trigger a browser download for a Blob with the given filename. */
export function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
