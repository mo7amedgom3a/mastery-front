"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { usePageRestored } from "@/lib/use-page-restored";

/**
 * Sends the browser to the payment page and remembers the address, so the page can offer it as a plain
 * link when the browser doesn't leave (blocked, or a slow connection). `onReturn` runs when the visitor
 * is on this page again: they cancelled the wait, or pressed back and got it from the back/forward cache.
 */
export function usePaymentRedirect(onReturn: () => void) {
  const [checkoutUrl, setCheckoutUrl] = useState<string | null>(null);
  const returned = useRef(onReturn);
  useEffect(() => {
    returned.current = onReturn;
  }, [onReturn]);

  const reset = useCallback(() => {
    setCheckoutUrl(null);
    returned.current();
  }, []);

  usePageRestored(reset);

  const leave = useCallback((url: string) => {
    setCheckoutUrl(url);
    window.location.assign(url);
  }, []);

  const cancel = useCallback(() => {
    // The navigation may still be waiting for an answer: it must not take the visitor away later.
    window.stop();
    reset();
  }, [reset]);

  return { checkoutUrl, leave, cancel };
}
