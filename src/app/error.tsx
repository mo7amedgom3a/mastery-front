"use client";

import { useRouter } from "next/navigation";
import { startTransition, useEffect } from "react";

import { Button } from "@/components/ui/button";
import { pushFaroError } from "@/lib/observability/faro-bridge";
import { hardNavigate, isStaleBuildError } from "@/lib/stale-build";

type ErrorProps = {
  error: Error & { digest?: string };
  reset: () => void;
};

/**
 * Route-level error boundary. React boundaries swallow render errors before they reach
 * `window.onerror`, so Faro's automatic error capture never sees them; reporting here keeps client
 * render failures in the same stream as everything else.
 */
export default function ErrorBoundary({ error, reset }: ErrorProps) {
  const router = useRouter();

  useEffect(() => {
    pushFaroError(error, error.digest ? { digest: error.digest } : undefined);
    // A tab left open across a deploy asks for chunks that no longer exist: load the page afresh.
    if (isStaleBuildError(error)) hardNavigate();
  }, [error]);

  // `reset` alone re-renders the same failed tree; refetch the route's server data with it. A stale
  // build cannot recover in place, so that case is a full reload.
  function retry() {
    if (isStaleBuildError(error)) {
      window.location.reload();
      return;
    }
    startTransition(() => {
      router.refresh();
      reset();
    });
  }

  return (
    <main id="main" tabIndex={-1} className="outline-none">
      <section aria-labelledby="error-title" className="ma-section">
        <div className="ma-container flex max-w-[40rem] flex-col items-start gap-6">
          <span className="ma-tag ma-tag--soft">خطأ غير متوقّع</span>
          <h1 id="error-title" className="t-section m-0">
            حدث خطأ ما
          </h1>
          <p className="t-lead m-0">
            نأسف على الإزعاج. حاول إعادة المحاولة، وإن استمرت المشكلة فعُد إلينا لاحقًا.
          </p>
          <Button variant="primary" size="lg" onClick={retry}>
            إعادة المحاولة
          </Button>
        </div>
      </section>
    </main>
  );
}
