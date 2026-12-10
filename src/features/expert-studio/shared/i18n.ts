/**
 * The admin studio files call `useT()(ar, en)` and `useLang()`; the expert studio is Arabic only, so these
 * stand-ins keep the ported files unchanged.
 */
export type Lang = "ar" | "en";

// eslint-disable-next-line @typescript-eslint/no-unused-vars -- same signature as the admin `useT`
const arabic = (ar: string, _en?: string) => ar;

export function useT() {
  return arabic;
}

export function useLang(): Lang {
  return "ar";
}
