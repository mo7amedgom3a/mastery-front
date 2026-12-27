/**
 * The token in a gift's link opens something that was paid for. It leaves the address bar before any analytics
 * script starts (`instrumentation-client.ts`) and waits in this tab for the page, so reloading still works.
 */
const PATH = "/gift";
const KEY = "ma-gift-token";

let kept: string | null = null;

export function stashGiftToken(): void {
  if (window.location.pathname !== PATH) return;
  const url = new URL(window.location.href);
  const token = url.searchParams.get("token")?.trim();
  if (!token) return;
  kept = token;
  try {
    window.sessionStorage.setItem(KEY, token);
  } catch {
    // Blocked storage: the copy above lasts until the page is reloaded.
  }
  url.searchParams.delete("token");
  window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
}

export function stashedGiftToken(): string | null {
  try {
    return kept ?? window.sessionStorage.getItem(KEY);
  } catch {
    return kept;
  }
}
