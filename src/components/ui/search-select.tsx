"use client";

import { Check, ChevronDown } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";

import { describedBy, Field } from "@/features/auth/components/field";
import { cn } from "@/lib/cn";

type SearchSelectProps = {
  id?: string;
  label: string;
  value: string;
  options: readonly string[];
  placeholder?: string;
  searchPlaceholder?: string;
  disabled?: boolean;
  error?: string;
  hint?: string;
  required?: boolean;
  onChange: (value: string) => void;
  /** A last row under the options, e.g. «مدينة غير موجودة؟ اكتبها». */
  footerAction?: { label: string; onSelect: () => void };
};

/**
 * A searchable drop-down for a plain list of names (cities…), with the same look, padding and hover
 * as the country picker beside it, instead of the browser's native list (BUG-037).
 */
export function SearchSelect({
  id: externalId,
  label,
  value,
  options,
  placeholder = "اختر",
  searchPlaceholder = "ابحث بالاسم…",
  disabled = false,
  error,
  hint,
  required,
  onChange,
  footerAction,
}: SearchSelectProps) {
  const generatedId = useId();
  const id = externalId ?? generatedId;
  const listId = `${id}-list`;
  const containerRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");

  const query = search.trim().toLowerCase();
  const shown = useMemo(() => (query ? options.filter((option) => option.toLowerCase().includes(query)) : options), [options, query]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) close();
    };
    document.addEventListener("mousedown", onPointer);
    searchRef.current?.focus();
    return () => document.removeEventListener("mousedown", onPointer);
  }, [open]);

  function close() {
    setOpen(false);
    setSearch("");
  }

  const pick = (next: string) => {
    onChange(next);
    close();
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") close();
  };

  const optionClass = "flex w-full items-center justify-between gap-2 rounded px-3 py-2 text-start text-sm transition-colors";

  return (
    <Field id={id} label={label} error={error} hint={hint} required={required}>
      <div ref={containerRef} className="relative w-full" onKeyDown={onKeyDown}>
        <button
          type="button"
          id={id}
          disabled={disabled}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          className="ma-input flex w-full cursor-pointer items-center justify-between gap-3 text-start select-none"
          {...describedBy(id, error, hint)}
          onClick={() => setOpen((current) => !current)}
        >
          <span className={value ? "font-medium text-fg" : "text-fg-muted"}>{value || placeholder}</span>
          <ChevronDown aria-hidden="true" className={cn("size-4 shrink-0 fill-none transition-transform", open && "rotate-180")} />
        </button>

        {open ? (
          <div className="absolute inset-x-0 z-50 mt-1 flex max-h-80 flex-col gap-2 overflow-hidden rounded-control border border-line bg-surface p-2 shadow-2xl">
            <input
              ref={searchRef}
              type="text"
              value={search}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              className="ma-input h-10 min-h-10 px-3 py-1.5 text-sm"
              onChange={(event) => setSearch(event.target.value)}
            />
            <div id={listId} role="listbox" aria-label={label} className="flex max-h-60 flex-col gap-1 overflow-y-auto">
              {shown.length > 0 ? (
                shown.map((option) => {
                  const selected = option === value;
                  return (
                    <button
                      key={option}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      className={cn(optionClass, selected ? "bg-surface-alt font-bold text-accent" : "text-fg hover:bg-surface-alt")}
                      onClick={() => pick(option)}
                    >
                      {option}
                      {selected ? <Check aria-hidden="true" className="size-4 fill-none" /> : null}
                    </button>
                  );
                })
              ) : (
                <p className="m-0 py-4 text-center text-sm text-fg-muted">لا توجد نتائج مطابقة</p>
              )}
            </div>
            {footerAction ? (
              <button
                type="button"
                className={cn(optionClass, "border-t border-line text-accent hover:bg-surface-alt")}
                onClick={() => {
                  close();
                  footerAction.onSelect();
                }}
              >
                {footerAction.label}
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </Field>
  );
}
