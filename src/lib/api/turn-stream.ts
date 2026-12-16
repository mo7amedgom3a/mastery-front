import { ApiError } from "@/lib/api/client";

/**
 * Durable agent turns over server-sent events. A turn runs on the server's worker, not in the request:
 * closing the tab or losing the connection does not stop it. Every frame carries an SSE `id`; following
 * again with `after=<id>` continues after it, and without `after` the whole turn is replayed.
 * (Same protocol as the admin app's `turn-stream.ts`.)
 */

export type TurnFrame<E> = { id: string | null; event: E };

/** Read an SSE body: one callback per `data:` frame, with the frame's `id:` (null when it has none). */
export async function readSse<E>(response: Response, onFrame: (frame: TurnFrame<E>) => void): Promise<void> {
  const reader = response.body?.getReader();
  if (!reader) return;
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let boundary = buffer.indexOf("\n\n");
    while (boundary !== -1) {
      const lines = buffer.slice(0, boundary).split("\n");
      buffer = buffer.slice(boundary + 2);
      // Comment lines (": keep-alive") carry no data and are skipped.
      const data = lines
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice(5).trimStart())
        .join("\n");
      const idLine = lines.find((line) => line.startsWith("id:"));
      if (data) {
        let event: E | null = null;
        try {
          event = JSON.parse(data) as E;
        } catch {
          // A malformed frame is skipped; the final event still settles the turn.
        }
        if (event) onFrame({ id: idLine ? idLine.slice(3).trim() : null, event });
      }
      boundary = buffer.indexOf("\n\n");
    }
  }
}

type FollowTurnOptions<E extends { type: string }> = {
  /** Open the stream after an event id (null: from the start) and report its frames until it closes. */
  follow: (after: string | null, onFrame: (frame: TurnFrame<E>) => void, signal: AbortSignal) => Promise<void>;
  onEvent: (event: E) => void;
  signal: AbortSignal;
  /** Attempts in a row without any new event before giving up (the turn keeps running server-side). */
  maxReconnects?: number;
};

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const timer = window.setTimeout(resolve, ms);
    signal.addEventListener("abort", () => {
      window.clearTimeout(timer);
      resolve();
    });
  });

/** The turn is gone or not ours: asking again will not help. */
const isFinalStatus = (error: unknown) =>
  error instanceof ApiError && error.status >= 400 && error.status < 500 && error.status !== 408 && error.status !== 429;

/**
 * Follow a turn until its `final` or `error` event, reconnecting when the stream drops. Resolves true once
 * it ended, false when the caller aborted or the reconnects were used up (follow again later).
 */
export async function followTurn<E extends { type: string }>({ follow, onEvent, signal, maxReconnects = 8 }: FollowTurnOptions<E>): Promise<boolean> {
  let lastId: string | null = null;
  let ended = false;
  let attempt = 0;
  while (!signal.aborted) {
    const before = lastId;
    try {
      await follow(
        lastId,
        ({ id, event }) => {
          if (signal.aborted) return;
          if (id) lastId = id;
          if (event.type === "final" || event.type === "error") ended = true;
          onEvent(event);
        },
        signal,
      );
    } catch (error) {
      if (!signal.aborted && !ended && isFinalStatus(error)) throw error;
      // Otherwise offline, or a deploy in progress: wait and try again.
    }
    if (ended) return true;
    attempt = lastId !== before ? 1 : attempt + 1;
    if (attempt > maxReconnects) return false;
    await sleep(Math.min(10_000, 500 * 2 ** (attempt - 1)), signal);
  }
  return false;
}
