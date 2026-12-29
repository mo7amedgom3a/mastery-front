/** `+966 05x…` as people type it → `+9665x…` (E.164), or null when it isn't a number we can write to. The backend's rule. */
export function cleanWhatsapp(value: string): string | null {
  const number = value.replace(/^(\+\d+) +0+/, "$1").replace(/[\s().-]/g, "");
  return /^\+[1-9]\d{7,14}$/.test(number) ? number : null;
}
