import { apiRequest, type ApiRequestContext, type ApiRequestOptions } from "@/lib/api/client";
import { getCustomerTrackingContext } from "@/lib/customer-tracking";
import { getFaroSessionId } from "@/lib/observability/faro-bridge";

export type BehaviorEventRequest = {
  event_type: string;
  entity_type: string;
  legacy_entity_id?: number | null;
  product_id?: string | null;
  metadata?: Record<string, unknown>;
};

export type BehaviorEventResponse = {
  recorded: boolean;
  request_id: string | null;
};

/** One event of `POST /api/v1/analytics/events/batch`: the single-event body plus page/session context. */
export type ClientBehaviorEvent = BehaviorEventRequest & {
  occurred_at?: string;
  session_id?: string;
  path?: string;
  referrer?: string;
  locale?: string;
  device?: "mobile" | "tablet" | "desktop";
};

export type BehaviorEventBatchResponse = {
  accepted: number;
  request_id: string | null;
};

type TrackBehaviorEventOptions = Omit<ApiRequestOptions, "body" | "context"> & {
  context?: ApiRequestContext;
};

export function trackBehaviorEvent(
  event: BehaviorEventRequest,
  options: TrackBehaviorEventOptions = {},
): Promise<BehaviorEventResponse> {
  const { context, ...requestOptions } = options;

  return apiRequest<BehaviorEventResponse>("POST", "/api/v1/analytics/events", {
    ...requestOptions,
    body: event,
    credentials: "include",
    context: context ?? getCustomerTrackingContext(),
  });
}

// --- Batched delivery ----------------------------------------------------------------------
// Events wait in memory and go out together: every FLUSH_MS, as soon as BATCH_MAX are queued, and
// when the tab is hidden or closed (`keepalive`, so the request outlives the page and still carries
// the fingerprint header, which `navigator.sendBeacon` cannot send).

const BATCH_MAX = 20;
const FLUSH_MS = 3000;
const QUEUE_MAX = 200;
const BATCH_PATH = "/api/v1/analytics/events/batch";
const SESSION_KEY = "mastery.behavior_session";

const queue: ClientBehaviorEvent[] = [];
let timer: ReturnType<typeof setTimeout> | undefined;
let listening = false;
// An older backend without the batch endpoint: fall back to one request per event for this page.
let batchUnsupported = false;

function sessionId(): string | undefined {
  const faro = getFaroSessionId();
  if (faro) return faro;
  try {
    let id = window.sessionStorage.getItem(SESSION_KEY);
    if (!id) {
      id = crypto.randomUUID();
      window.sessionStorage.setItem(SESSION_KEY, id);
    }
    return id;
  } catch {
    return undefined;
  }
}

function device(): ClientBehaviorEvent["device"] {
  const width = window.innerWidth;
  if (width < 640) return "mobile";
  if (width < 1024) return "tablet";
  return "desktop";
}

function referrer(): string | undefined {
  const value = document.referrer;
  if (!value) return undefined;
  try {
    // Our own pages are already in the stream; keep only where the visitor came from.
    return new URL(value).origin === window.location.origin ? undefined : value.slice(0, 600);
  } catch {
    return undefined;
  }
}

function listen(): void {
  if (listening || typeof window === "undefined") return;
  listening = true;
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flushBehaviorEvents({ unloading: true });
  });
  window.addEventListener("pagehide", () => flushBehaviorEvents({ unloading: true }));
}

function schedule(): void {
  if (timer !== undefined) return;
  timer = setTimeout(() => {
    timer = undefined;
    flushBehaviorEvents();
  }, FLUSH_MS);
}

function sendOneByOne(events: ClientBehaviorEvent[]): void {
  for (const event of events) {
    void trackBehaviorEvent(
      {
        event_type: event.event_type,
        entity_type: event.entity_type,
        legacy_entity_id: event.legacy_entity_id ?? null,
        product_id: event.product_id ?? null,
        metadata: event.metadata,
      },
      { sameOrigin: true },
    ).catch(() => undefined);
  }
}

/** Queue one event for the backend (browser only; never throws). */
export function queueBehaviorEvent(event: BehaviorEventRequest): void {
  if (typeof window === "undefined") return;
  listen();
  if (queue.length >= QUEUE_MAX) queue.shift();
  queue.push({
    ...event,
    occurred_at: new Date().toISOString(),
    session_id: sessionId(),
    path: window.location.pathname.slice(0, 600),
    referrer: referrer(),
    locale: document.documentElement.lang || navigator.language || undefined,
    device: device(),
  });
  if (queue.length >= BATCH_MAX) flushBehaviorEvents();
  else schedule();
}

/** Send everything queued now. `unloading` uses a keepalive request so it survives the page. */
export function flushBehaviorEvents({ unloading = false }: { unloading?: boolean } = {}): void {
  if (timer !== undefined) {
    clearTimeout(timer);
    timer = undefined;
  }
  while (queue.length) {
    const events = queue.splice(0, BATCH_MAX);
    if (batchUnsupported) {
      sendOneByOne(events);
      continue;
    }
    void apiRequest<BehaviorEventBatchResponse>("POST", BATCH_PATH, {
      body: { events },
      credentials: "include",
      context: getCustomerTrackingContext(),
      sameOrigin: true,
      keepalive: unloading,
    }).catch((error: unknown) => {
      const status = (error as { status?: number } | null)?.status;
      if (status === 404 || status === 405) {
        batchUnsupported = true;
        sendOneByOne(events);
      }
    });
  }
}
