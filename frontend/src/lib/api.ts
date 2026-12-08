/**
 * Fetch wrapper for the Django API. Browser only (relative /api URLs are proxied by Next.js).
 *
 * - credentials "include": the httpOnly access/refresh cookies travel with every request.
 * - Unsafe methods send X-CSRFToken (value of the csrftoken cookie; fetched from /api/auth/csrf/ if missing).
 * - Errors become `ApiError { status, detail, errors }` (the backend's uniform error shape).
 * - A 401 triggers ONE refresh (/api/auth/refresh/) and a retry; if that fails the user goes to /login,
 *   unless a screen with unsaved work has registered `onSessionExpired` (it asks for the password in
 *   place instead, so nothing typed is lost).
 */

export type FieldErrors = Record<string, string[]>;

export class ApiError extends Error {
  readonly status: number;
  readonly detail: string;
  readonly errors: FieldErrors;

  constructor(status: number, detail: string, errors: FieldErrors = {}) {
    super(detail);
    this.name = "ApiError";
    this.status = status;
    this.detail = detail;
    this.errors = errors;
  }

  /** First message for a field (nested fields use dotted paths, e.g. "chief_complaints.0.complaint"). */
  fieldError(name: string): string | undefined {
    return this.errors[name]?.[0];
  }
}

export function isApiError(value: unknown): value is ApiError {
  return value instanceof ApiError;
}

type QueryValue = string | number | boolean | null | undefined;
export type QueryParams = Record<string, QueryValue | QueryValue[]>;

export interface ApiRequestOptions {
  /** Query string values. null/undefined/"" are skipped; arrays become comma-separated. */
  params?: QueryParams;
  headers?: HeadersInit;
  signal?: AbortSignal;
  /** Plain objects are sent as JSON; FormData is sent as multipart. */
  body?: unknown;
  /** "blob" for file downloads. Default "json". */
  responseType?: "json" | "blob";
  /** Don't try to refresh the session on 401 (used for the auth calls themselves). */
  skipAuthRefresh?: boolean;
}

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

const UNSAFE: ReadonlySet<Method> = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const AUTH_PATHS = ["/api/auth/login/", "/api/auth/refresh/", "/api/auth/csrf/", "/api/auth/logout/"];

function readCookie(name: string): string | undefined {
  if (typeof document === "undefined") return undefined;
  const prefix = `${name}=`;
  const found = document.cookie.split("; ").find((part) => part.startsWith(prefix));
  return found ? decodeURIComponent(found.slice(prefix.length)) : undefined;
}

async function ensureCsrfToken(): Promise<string> {
  let token = readCookie("csrftoken");
  if (!token) {
    await fetch("/api/auth/csrf/", { credentials: "include" });
    token = readCookie("csrftoken");
  }
  return token ?? "";
}

function buildUrl(path: string, params?: QueryParams): string {
  if (!params) return path;
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    const parts = Array.isArray(value) ? [value.join(",")] : [value];
    const [first] = parts;
    if (first === null || first === undefined || first === "") continue;
    search.set(key, String(first));
  }
  const query = search.toString();
  return query ? `${path}${path.includes("?") ? "&" : "?"}${query}` : path;
}

async function send(method: Method, path: string, options: ApiRequestOptions): Promise<Response> {
  const { params, body, headers, signal } = options;
  const finalHeaders = new Headers(headers);
  finalHeaders.set("Accept", "application/json");

  let payload: BodyInit | undefined;
  if (body instanceof FormData) {
    payload = body; // the browser sets the multipart boundary
  } else if (body !== undefined) {
    finalHeaders.set("Content-Type", "application/json");
    payload = JSON.stringify(body);
  }
  if (UNSAFE.has(method)) {
    finalHeaders.set("X-CSRFToken", await ensureCsrfToken());
  }

  return fetch(buildUrl(path, params), {
    method,
    signal,
    headers: finalHeaders,
    body: payload,
    credentials: "include",
  });
}

let refreshing: Promise<boolean> | null = null;

/**
 * One refresh at a time. Parallel 401s share the same request, and a Web Lock makes other tabs wait
 * their turn: refresh tokens rotate, so two tabs refreshing with the same one would log both out.
 */
export function refreshSession(): Promise<boolean> {
  if (!refreshing) {
    const run = () =>
      send("POST", "/api/auth/refresh/", {})
        .then((res) => res.ok)
        .catch(() => false);
    const locked = async (): Promise<boolean> => {
      if (typeof navigator === "undefined" || !("locks" in navigator)) return run();
      return await navigator.locks.request("caseflow-refresh", run);
    };
    refreshing = locked().finally(() => {
      refreshing = null;
    });
  }
  return refreshing;
}

type ExpiredHandler = () => void;
const expiredHandlers: ExpiredHandler[] = [];

/**
 * While registered, an ended session (refresh failed) calls `handler` instead of leaving for /login,
 * and the request fails with a 401 ApiError. The case wizard uses it to sign in again in place, so its
 * queued saves survive. Returns the unregister function. The latest registration wins.
 */
export function onSessionExpired(handler: ExpiredHandler): () => void {
  expiredHandlers.push(handler);
  return () => {
    const index = expiredHandlers.lastIndexOf(handler);
    if (index >= 0) expiredHandlers.splice(index, 1);
  };
}

function sessionEnded(): void {
  const handler = expiredHandlers.at(-1);
  if (handler) handler();
  else redirectToLogin();
}

function redirectToLogin(): void {
  if (typeof window === "undefined") return;
  const { pathname, search } = window.location;
  if (pathname === "/login") return;
  const next = encodeURIComponent(`${pathname}${search}`);
  // Hard navigation on purpose: a full reload also drops every cached query from the dead session.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign(`/login?next=${next}`);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function toApiError(res: Response): Promise<ApiError> {
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    // not JSON (proxy error page, empty body)
  }
  if (isRecord(data)) {
    const detail = typeof data.detail === "string" ? data.detail : res.statusText || "Request failed";
    const errors: FieldErrors = {};
    if (isRecord(data.errors)) {
      for (const [field, messages] of Object.entries(data.errors)) {
        if (Array.isArray(messages)) errors[field] = messages.map(String);
      }
    }
    return new ApiError(res.status, detail, errors);
  }
  const fallback = res.status >= 500 ? "Server error. Please try again." : res.statusText || "Request failed";
  return new ApiError(res.status, fallback);
}

export async function apiFetch<T>(method: Method, path: string, options: ApiRequestOptions = {}): Promise<T> {
  let res = await send(method, path, options);

  if (res.status === 401 && !options.skipAuthRefresh && !AUTH_PATHS.some((p) => path.startsWith(p))) {
    if (await refreshSession()) {
      res = await send(method, path, options);
    }
    if (res.status === 401) {
      sessionEnded();
      throw new ApiError(401, "Your session has expired. Please log in again.");
    }
  }

  if (!res.ok) throw await toApiError(res);
  if (res.status === 204) return undefined as T;
  if (options.responseType === "blob") return (await res.blob()) as T;
  return (await res.json()) as T;
}

type BodylessOptions = Omit<ApiRequestOptions, "body">;

export const api = {
  get: <T>(path: string, options?: BodylessOptions) => apiFetch<T>("GET", path, options),
  post: <T>(path: string, body?: unknown, options?: BodylessOptions) =>
    apiFetch<T>("POST", path, { ...options, body }),
  put: <T>(path: string, body?: unknown, options?: BodylessOptions) =>
    apiFetch<T>("PUT", path, { ...options, body }),
  patch: <T>(path: string, body?: unknown, options?: BodylessOptions) =>
    apiFetch<T>("PATCH", path, { ...options, body }),
  delete: <T = void>(path: string, options?: BodylessOptions) => apiFetch<T>("DELETE", path, options),
};

/**
 * A multipart POST that reports progress (0-100). fetch can't report upload progress, so this uses
 * XMLHttpRequest with the same CSRF, one-refresh-on-401 and error shape as apiFetch.
 */
export async function apiUpload<T>(
  path: string,
  body: FormData,
  onProgress: (percent: number) => void,
): Promise<T> {
  const attempt = async () => {
    const token = await ensureCsrfToken();
    return new Promise<{ status: number; text: string }>((resolve, reject) => {
      const request = new XMLHttpRequest();
      request.open("POST", path);
      request.withCredentials = true;
      request.setRequestHeader("Accept", "application/json");
      request.setRequestHeader("X-CSRFToken", token);
      request.upload.onprogress = (event) => {
        if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
      };
      request.onload = () => resolve({ status: request.status, text: request.responseText });
      request.onerror = () => reject(new ApiError(0, "The upload failed. Check the connection."));
      request.send(body);
    });
  };

  let result = await attempt();
  if (result.status === 401) {
    if (await refreshSession()) result = await attempt();
    if (result.status === 401) {
      sessionEnded();
      throw new ApiError(401, "Your session has expired. Please log in again.");
    }
  }
  if (result.status < 200 || result.status >= 300) {
    throw await toApiError(new Response(result.text, { status: result.status }));
  }
  return JSON.parse(result.text) as T;
}
