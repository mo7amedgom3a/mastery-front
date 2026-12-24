import { getApiBaseUrl } from "@/config/env";

const API_PREFIX = "/api/v1";
/** This app's same-origin door to the backend (`app/api/b2c/[...path]`). */
const APP_PROXY_PREFIX = "/api/b2c";
/** Short enough that a stalled backend fails a read, not the build's 60-second page limit. */
const BUILD_READ_TIMEOUT_MS = 10_000;
/** Longest Retry-After the build waits out once on a 429 before the read fails. */
const BUILD_MAX_RETRY_AFTER_MS = 20_000;
/**
 * `next build` reads send this shared key so the API does not rate-limit the whole prerender as one
 * visitor (a 429 there bakes empty pages into the deploy). Build only, never at runtime: the Worker
 * also renders per-visitor requests, which must keep their limits. Never a NEXT_PUBLIC_ variable.
 */
const STOREFRONT_KEY_HEADER = "X-Storefront-Key";

type QueryValue = string | number | boolean | null | undefined;
type QueryParams = Record<string, QueryValue | QueryValue[]>;
type PathParams = Record<string, string | number>;

export type ApiRequestContext = {
  clientFingerprint?: string;
  rebuildToken?: string;
  /**
   * Omit to auto-generate one per request; cached reads (`next.revalidate`, `force-cache`) never get
   * one, see `isCachedRead`. Pass `null` to send no `X-Request-ID` at all.
   */
  requestId?: string | null;
};

export type ApiRequestOptions = Omit<RequestInit, "body" | "headers" | "method"> & {
  body?: unknown;
  headers?: HeadersInit;
  path?: PathParams;
  query?: QueryParams;
  context?: ApiRequestContext;
  /**
   * Browser only: send the request to this app instead of the backend. The backend is on another
   * origin, which the session cookies are never sent to. `/api/v1/...` paths go through
   * `/api/b2c/...`; any other path (`/api/auth/...`) is used as it is.
   */
  sameOrigin?: boolean;
  next?: {
    revalidate?: number | false;
    tags?: string[];
  };
};

export type ApiErrorBody = {
  detail?: unknown;
  [key: string]: unknown;
};

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly details: {
      body?: ApiErrorBody | string;
      detail?: unknown;
      requestId?: string | null;
      retryAfter?: string | null;
      url?: string;
    } = {},
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export async function apiRequest<T>(
  method: string,
  path: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  const { body, headers: requestHeaders, path: pathParams, query, context, sameOrigin, ...requestOptions } = options;
  const headers = buildHeaders(requestHeaders, isCachedRead(requestOptions) ? { ...context, requestId: context?.requestId ?? null } : context, method);
  const url = sameOrigin ? buildAppUrl(path, pathParams, query) : buildApiUrl(path, pathParams, query);

  if (body !== undefined && !isFormData(body) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const send = () =>
    fetch(url, {
      ...requestOptions,
      signal: withBuildTimeout(requestOptions.signal),
      method,
      headers,
      body: body === undefined ? undefined : serializeBody(body),
    });

  let response = await send();
  const retryAfterMs = response.status === 429 ? buildRetryDelayMs(method, response) : null;
  if (retryAfterMs !== null) {
    await new Promise((resolve) => setTimeout(resolve, retryAfterMs));
    response = await send();
  }

  if (!response.ok) {
    throw await createApiError(response, url);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  if (!hasJsonBody(response)) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

export function apiFetch<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  return apiRequest<T>("GET", path, options);
}

/**
 * Whether Next stores this read in its data cache. Request headers are part of that cache's key, so a
 * random X-Request-ID makes every call miss and store another copy: the live-trainings read did, and
 * filled the R2 page cache with 700,000 objects (190 GB) over two builds.
 */
function isCachedRead({ cache, next }: Pick<ApiRequestOptions, "cache" | "next">): boolean {
  return cache === "force-cache" || next?.revalidate === false || (next?.revalidate ?? 0) > 0;
}

/** Runtime requests keep the caller's signal; only `next build` bounds how long a read may stall. */
function withBuildTimeout(signal: AbortSignal | null | undefined): AbortSignal | null | undefined {
  if (process.env.NEXT_PHASE !== "phase-production-build") {
    return signal;
  }
  const timeout = AbortSignal.timeout(BUILD_READ_TIMEOUT_MS);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

/**
 * `next build` only: how long to wait before retrying a rate-limited read once, or null to fail now.
 * A failed build-time read prerenders an empty page (for example «لا توجد دورات بث مباشر») that
 * stays live until the next successful revalidation.
 */
function buildRetryDelayMs(method: string, response: Response): number | null {
  if (process.env.NEXT_PHASE !== "phase-production-build" || !isReadMethod(method)) {
    return null;
  }
  const seconds = Number(response.headers.get("Retry-After"));
  const delayMs = Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : 5_000;
  return delayMs <= BUILD_MAX_RETRY_AFTER_MS ? delayMs : BUILD_MAX_RETRY_AFTER_MS;
}

function isReadMethod(method: string): boolean {
  const upper = method.toUpperCase();
  return upper === "GET" || upper === "HEAD";
}

function buildHeaders(
  headers: HeadersInit | undefined,
  context: ApiRequestContext | undefined,
  method: string,
): Headers {
  const builtHeaders = new Headers(headers);

  // This server's own page renders (the build's prerender, and ISR renders on the Worker) prove themselves with the
  // shared key and skip the backend's rate limits. They come from a few Cloudflare addresses that every visitor
  // shares, and a refused read would be cached into the page («حدث خطأ ما») until its next refresh. A call made for
  // a visitor already carries the key with their address (`backendHeaders`) and is limited per visitor instead.
  // Server-only: the key is never in a browser bundle (not NEXT_PUBLIC_), and `window` rules out the browser.
  const storefrontKey = typeof window === "undefined" ? process.env.STOREFRONT_BUILD_KEY : undefined;
  if (storefrontKey && isReadMethod(method) && !builtHeaders.has(STOREFRONT_KEY_HEADER)) {
    builtHeaders.set(STOREFRONT_KEY_HEADER, storefrontKey);
  }

  if (context?.clientFingerprint) {
    builtHeaders.set("X-Client-Fingerprint", context.clientFingerprint);
  }

  if (context?.rebuildToken) {
    builtHeaders.set("X-Recommendation-Rebuild-Token", context.rebuildToken);
  }

  const requestId = context?.requestId === null ? undefined : (context?.requestId ?? createRequestId());
  if (requestId) {
    builtHeaders.set("X-Request-ID", requestId);
  }

  return builtHeaders;
}

function createRequestId(): string | undefined {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return undefined;
}

function buildApiUrl(path: string, pathParams: PathParams | undefined, query: QueryParams | undefined): string {
  const baseUrl = getApiBaseUrl();
  const normalizedPath = normalizeApiPath(interpolatePath(path, pathParams), baseUrl);
  const url = new URL(`${baseUrl}${normalizedPath}`);

  if (query) {
    for (const [key, value] of Object.entries(query)) {
      appendQueryParam(url, key, value);
    }
  }

  return url.toString();
}

function buildAppUrl(path: string, pathParams: PathParams | undefined, query: QueryParams | undefined): string {
  const apiPath = interpolatePath(path, pathParams);
  const appPath = apiPath.startsWith(`${API_PREFIX}/`) ? `${APP_PROXY_PREFIX}${apiPath.slice(API_PREFIX.length)}` : apiPath;
  // The base only makes the relative path parseable; it is dropped again below.
  const url = new URL(appPath, "http://app.invalid");

  if (query) {
    for (const [key, value] of Object.entries(query)) {
      appendQueryParam(url, key, value);
    }
  }

  return `${url.pathname}${url.search}`;
}

function normalizeApiPath(path: string, baseUrl: string): string {
  const basePath = new URL(baseUrl).pathname.replace(/\/$/, "");
  const pathWithSlash = path.startsWith("/") ? path : `/${path}`;

  if (basePath.endsWith(API_PREFIX) && pathWithSlash.startsWith(API_PREFIX)) {
    return pathWithSlash.slice(API_PREFIX.length) || "/";
  }

  return pathWithSlash;
}

function interpolatePath(path: string, pathParams: PathParams | undefined): string {
  if (!pathParams) {
    return path;
  }

  return path.replace(/\{([^}]+)\}/g, (_, key: string) => {
    const value = pathParams[key];

    if (value === undefined) {
      throw new Error(`Missing path parameter: ${key}`);
    }

    return encodeURIComponent(String(value));
  });
}

function appendQueryParam(url: URL, key: string, value: QueryValue | QueryValue[]): void {
  if (Array.isArray(value)) {
    for (const item of value) {
      appendQueryParam(url, key, item);
    }
    return;
  }

  if (value === undefined || value === null) {
    return;
  }

  url.searchParams.append(key, String(value));
}

function serializeBody(body: unknown): BodyInit {
  return isFormData(body) ? body : JSON.stringify(body);
}

function isFormData(value: unknown): value is FormData {
  return typeof FormData !== "undefined" && value instanceof FormData;
}

function hasJsonBody(response: Response): boolean {
  return response.headers.get("Content-Type")?.includes("application/json") ?? false;
}

async function createApiError(response: Response, url: string): Promise<ApiError> {
  const body = await parseErrorBody(response);
  const detail = typeof body === "object" && body !== null ? body.detail : undefined;
  const message = typeof detail === "string" ? detail : `API request failed: ${response.status}`;

  return new ApiError(response.status, message, {
    body,
    detail,
    requestId: response.headers.get("X-Request-ID"),
    retryAfter: response.headers.get("Retry-After"),
    url,
  });
}

async function parseErrorBody(response: Response): Promise<ApiErrorBody | string | undefined> {
  const text = await response.text();

  if (!text) {
    return undefined;
  }

  try {
    return JSON.parse(text) as ApiErrorBody;
  } catch {
    return text;
  }
}
