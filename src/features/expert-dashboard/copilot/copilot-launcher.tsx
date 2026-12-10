"use client";

import { Sparkles } from "lucide-react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useEffect } from "react";

import { routes } from "@/config/routes";
import { cn } from "@/lib/cn";

import { useExpertCopilot } from "./store";
import type { CopilotContext, CopilotPage } from "./stream";

const ExpertCopilotPanel = dynamic(() => import("./copilot-panel").then((m) => m.ExpertCopilotPanel), { ssr: false });

function pageFor(pathname: string): CopilotPage | null {
  if (pathname === routes.expertConsultationPages) return "consultation_page";
  if (pathname === routes.expertBlog) return "blog_list";
  if (pathname.startsWith(`${routes.expertBlog}/`)) return "blog";
  if (pathname === routes.expertProducts) return "products";
  return null;
}

/** Keeps the assistant's context in step with the page, adds Ctrl/⌘+J and mounts the panel. */
export function ExpertCopilotHost() {
  const pathname = usePathname();
  const open = useExpertCopilot((s) => s.open);

  useEffect(() => {
    // A studio registers its own context (profile, page, blog post or consultation page) with useCopilotContext.
    if (pathname.startsWith("/expert/studio/")) return;
    const page = pageFor(pathname);
    const { context, setContext } = useExpertCopilot.getState();
    // An editor sets the open post itself (its effect runs first); keep it while on the same kind of page.
    if (context.page !== page) setContext({ page });
  }, [pathname]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "j") {
        event.preventDefault();
        useExpertCopilot.getState().toggle();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return open ? <ExpertCopilotPanel /> : null;
}

/** Topbar button that opens and closes the assistant. */
export function ExpertCopilotButton() {
  const open = useExpertCopilot((s) => s.open);
  return (
    <button
      type="button"
      onClick={() => useExpertCopilot.getState().toggle()}
      aria-expanded={open}
      aria-controls="expert-copilot"
      aria-label="مساعد الكتابة (Ctrl+J)"
      title="مساعد الكتابة (Ctrl+J)"
      className={cn("ma-btn ma-btn--bare ma-btn--icon size-11", open && "text-accent")}
    >
      <Sparkles aria-hidden="true" className="size-5 fill-none" />
    </button>
  );
}

/** Registers what an editor has open (a post or a new-post draft) as the assistant's context. */
export function useCopilotContext(context: CopilotContext) {
  const { page, post_id: postId = null, draft_id: draftId = null, product_id: productId = null } = context;
  useEffect(() => {
    useExpertCopilot.getState().setContext({ page, post_id: postId, draft_id: draftId, product_id: productId });
  }, [page, postId, draftId, productId]);
}

/** «اكتب مع الذكاء» in an editor's draft bar: opens the assistant on this editor. */
export function AskAiButton({ context, seed }: { context: CopilotContext; seed?: string }) {
  return (
    <button
      type="button"
      onClick={() => useExpertCopilot.getState().openWith(context, seed)}
      className="ma-btn ma-btn--secondary ma-btn--sm gap-1.5"
    >
      <Sparkles aria-hidden="true" className="size-4 fill-none" />
      اكتب مع الذكاء
    </button>
  );
}
