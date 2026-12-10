"use client";

import { ArrowLeft, Search, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { AppLink } from "@/components/ui/app-link";
import { normalizeStudentSearch } from "@/features/student-dashboard/components/student-search";

import { useExpertNavGroups } from "./expert-nav";

/** Ctrl/⌘+K palette over the expert dashboard's pages. Only mounted while open. */
export function ExpertSearch({ onClose }: { onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const groups = useExpertNavGroups();
  const terms = normalizeStudentSearch(query).split(/\s+/).filter(Boolean);
  const pages = groups
    .flatMap((group) => group.items.map((item) => ({ title: item.label, description: group.label, href: item.href })))
    .filter((item) => terms.every((term) => normalizeStudentSearch(`${item.title} ${item.description}`).includes(term)));

  useEffect(() => {
    dialogRef.current?.showModal();
    inputRef.current?.focus();
  }, []);

  const close = () => {
    dialogRef.current?.close();
    onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="expert-search-title"
      onClose={onClose}
      onClick={(event) => { if (event.target === event.currentTarget) close(); }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[min(36rem,calc(100vw-2rem))] rounded-panel border border-line-strong bg-surface p-0 text-fg backdrop:bg-ink/70"
    >
      <div className="flex items-center justify-between gap-3 border-b border-line p-4">
        <h2 id="expert-search-title" className="m-0 text-lg font-bold">انتقل في لوحة الخبير</h2>
        <button type="button" aria-label="إغلاق البحث" onClick={close} className="ma-btn ma-btn--bare ma-btn--icon size-11"><X aria-hidden="true" className="size-5" /></button>
      </div>
      <div className="p-4">
        <div className="flex items-center gap-2 rounded-ctl border border-line-strong px-3 focus-within:ring-2 focus-within:ring-accent">
          <Search aria-hidden="true" className="size-5 shrink-0" />
          <input ref={inputRef} type="search" aria-label="ابحث عن صفحة" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="ابحث عن صفحة…" className="min-h-12 min-w-0 flex-1 border-0 bg-transparent text-base text-fg outline-none" />
        </div>
      </div>
      <ul className="m-0 flex max-h-[55dvh] list-none flex-col gap-1 overflow-y-auto px-4 pb-4">
        {pages.map((item) => (
          <li key={item.href}>
            <AppLink href={item.href} onClick={onClose} className="flex min-h-12 items-center justify-between gap-3 rounded-ctl border border-line px-3 py-2 text-fg no-underline hover:bg-surface-alt">
              <span><span className="block text-sm font-semibold">{item.title}</span><span className="block text-xs text-fg-muted">{item.description}</span></span>
              <ArrowLeft aria-hidden="true" className="size-4 shrink-0" />
            </AppLink>
          </li>
        ))}
        {pages.length === 0 ? <li className="text-sm text-fg-muted">لا توجد صفحة بهذا الاسم.</li> : null}
      </ul>
    </dialog>
  );
}
