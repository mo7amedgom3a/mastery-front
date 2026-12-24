/**
 * What an error report may carry to PostHog. Messages and page addresses can hold a sign-in code, a
 * reset token or an email, so query strings, long opaque strings and emails are cut before sending.
 */
const QUERY = /(https?:\/\/[^\s"'?#]+|\/[^\s"'?#]*)[?#][^\s"']*/g;
const EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/g;
/** JWTs, UUID-less hex and base64 secrets. A UUID has dashes every few characters and stays readable. */
const SECRET = /\b(?:eyJ[\w.-]+|[A-Za-z0-9_]{32,})\b/g;

export function cleanText(text: string): string {
  return text.replace(QUERY, "$1").replace(EMAIL, "[email]").replace(SECRET, "[hidden]");
}

/** `$current_url`, `$referrer`, …: the address without its query or hash. */
const URL_KEY = /(?:url|referrer)$/i;

export function cleanException<E extends { event: string; properties: Record<string, unknown> }>(event: E | null): E | null {
  if (!event || event.event !== "$exception") return event;
  const properties: Record<string, unknown> = { ...event.properties };
  for (const [key, value] of Object.entries(properties)) {
    if (typeof value === "string" && URL_KEY.test(key)) properties[key] = value.split(/[?#]/, 1)[0];
  }
  if (Array.isArray(properties.$exception_list)) {
    properties.$exception_list = properties.$exception_list.map((item: Record<string, unknown>) =>
      typeof item?.value === "string" ? { ...item, value: cleanText(item.value) } : item,
    );
  }
  return { ...event, properties };
}
