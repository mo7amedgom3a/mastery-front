"use client";

import { FileSpreadsheet } from "lucide-react";
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";

import type { LiveBlock } from "../../../api";
import {
  SheetErrorValue,
  cellFromInput,
  cellName,
  computeSheet,
  formatNumber,
  inputCells,
  type RawCell,
  type SheetValue,
} from "../../../model/sheet-formula";
import { useKit } from "./runtime";

type Column = { format?: "general" | "number" | "money" | "percent" | "text"; decimals?: number; width?: "sm" | "md" | "lg" };
type Input = { cell: string; hint?: string };

const WIDTH = { sm: "min-w-20", md: "min-w-28", lg: "min-w-44" } as const;
const TINT = "bg-[color-mix(in_oklab,var(--text)_6%,transparent)]";

function display(value: SheetValue, column: Column | undefined, currency: string): string {
  if (value === null) return "";
  if (value instanceof SheetErrorValue) return value.code;
  if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
  if (typeof value === "string") return value;
  const format = column?.format ?? "general";
  if (format === "text" || format === "general") {
    return Number.isInteger(value) ? value.toLocaleString("en-US") : formatNumber(Number(value.toFixed(column?.decimals ?? 4)));
  }
  const decimals = column?.decimals ?? (format === "money" ? 2 : format === "percent" ? 0 : 0);
  const shown = (format === "percent" ? value * 100 : value).toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: Math.max(decimals, format === "number" ? 2 : decimals),
  });
  if (format === "percent") return `${shown}%`;
  if (format === "money") return `${shown} ${currency}`.trim();
  return shown;
}

function asText(raw: RawCell): string {
  if (raw === null || raw === undefined) return "";
  return typeof raw === "number" ? formatNumber(raw) : String(raw);
}

/**
 * An Excel-like grid: formulas recompute live (same engine as the server), the learner edits only the
 * `inputs` cells, and submitting sends the edits as `sheet.submit`. Answer checks stay on the server.
 */
export function SpreadsheetBlock({ block }: { block: LiveBlock }) {
  const kit = useKit();
  const props = block.props;
  const rows = useMemo(() => (props.rows as RawCell[][] | undefined) ?? [], [props.rows]);
  const columns = (props.columns as Column[] | undefined) ?? [];
  const inputs = useMemo(() => (props.inputs as (Input | string)[] | undefined) ?? [], [props.inputs]);
  const editable = useMemo(() => inputCells(inputs), [inputs]);
  const hints = useMemo(
    () => Object.fromEntries(inputs.filter((item): item is Input => typeof item === "object").map((item) => [item.cell.toUpperCase(), item.hint ?? ""])),
    [inputs],
  );
  const submitted = kit.state.tasks[block.id]?.cells;
  const [edits, setEdits] = useState<Record<string, string>>(() =>
    Object.fromEntries(Object.entries(submitted ?? {}).map(([ref, value]) => [ref, asText(value)])),
  );
  const [selected, setSelected] = useState<string>(editable[0] ?? "A1");
  const currency = String(props.currency ?? "ر.س").replace("SAR", "ر.س");
  const header = props.header_row !== false;
  const width = Math.max(1, ...rows.map((row) => row?.length ?? 0), columns.length);
  const cells = useMemo(
    () => Object.fromEntries(Object.entries(edits).map(([ref, text]) => [ref, cellFromInput(text)])),
    [edits],
  );
  const sheet = useMemo(() => computeSheet(rows, cells), [rows, cells]);
  const task = Boolean(editable.length);
  const locked = Boolean(submitted);

  const rawOf = (ref: string): string => (ref in edits ? edits[ref] : asText(sheet.rawAt(Number(ref.slice(1)) - 1, ref.charCodeAt(0) - 65)));
  const selectedEditable = editable.includes(selected) && !locked;
  const setCell = (ref: string, text: string) => setEdits((current) => ({ ...current, [ref]: text }));

  return (
    <section className="overflow-hidden rounded-panel border border-line bg-surface text-fg">
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2">
        <FileSpreadsheet aria-hidden className="size-5 text-green" />
        <strong className="text-sm">{kit.text(props.title)}</strong>
        {props.file_name ? <span className="text-xs text-fg-muted" dir="ltr">{String(props.file_name)}</span> : null}
      </div>
      {task && kit.text(props.prompt) ? <p className="m-0 border-b border-line px-3 py-2 text-sm leading-7 text-fg-muted">{kit.text(props.prompt)}</p> : null}

      <div className="flex items-stretch border-b border-line text-sm">
        <span className={cn("grid w-16 shrink-0 place-items-center border-e border-line font-mono text-xs", TINT)} dir="ltr">{selected}</span>
        <span className="grid w-10 shrink-0 place-items-center border-e border-line font-serif text-xs text-fg-muted italic">fx</span>
        <input
          aria-label={`محتوى الخلية ${selected}`}
          value={rawOf(selected)}
          readOnly={!selectedEditable}
          onChange={(event) => setCell(selected, event.target.value)}
          dir="ltr"
          className={cn("min-w-0 flex-1 border-0 bg-transparent px-2 py-1.5 font-mono text-[13px] text-fg outline-none", selectedEditable ? "" : "text-fg-muted")}
          placeholder={selectedEditable ? hints[selected] || "اكتب قيمة أو صيغة تبدأ بـ =" : ""}
        />
      </div>

      <div className="max-h-[480px] overflow-auto">
        <table className="w-full border-collapse text-[13px]" role="grid">
          <thead className="sticky top-0 z-10">
            <tr>
              <th className={cn("w-10 border border-line", TINT)} aria-hidden />
              {Array.from({ length: width }, (_, col) => (
                <th key={col} scope="col" className={cn("border border-line px-2 py-1 text-center text-xs font-normal text-fg-muted", TINT, WIDTH[columns[col]?.width ?? "md"])}>
                  {String.fromCharCode(65 + col)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, r) => (
              <tr key={r}>
                <th scope="row" className={cn("border border-line px-1 text-center text-xs font-normal text-fg-muted", TINT)}>{r + 1}</th>
                {Array.from({ length: width }, (_, c) => {
                  const ref = cellName(r, c);
                  const value = sheet.at(r, c);
                  const isInput = editable.includes(ref);
                  const isHeader = header && r === 0;
                  const error = value instanceof SheetErrorValue;
                  const numeric = typeof value === "number";
                  const active = selected === ref;
                  return (
                    <td
                      key={c}
                      onClick={() => setSelected(ref)}
                      className={cn(
                        "relative h-9 border border-line p-0",
                        isHeader ? cn("font-semibold", TINT) : "",
                        isInput && !locked ? "bg-accent/10" : "",
                        active ? "outline-2 -outline-offset-2 outline-accent" : "",
                      )}
                    >
                      {isInput && !locked ? (
                        <input
                          aria-label={`الخلية ${ref}${hints[ref] ? `: ${hints[ref]}` : ""}`}
                          value={active ? rawOf(ref) : rawOf(ref) ? display(value, columns[c], currency) : ""}
                          placeholder={hints[ref] ?? ""}
                          onFocus={() => setSelected(ref)}
                          onChange={(event) => setCell(ref, event.target.value)}
                          dir={active ? "ltr" : "auto"}
                          className="size-full min-w-0 border-0 bg-transparent px-2 text-[13px] text-fg tabular-nums outline-none placeholder:text-fg-muted/70"
                        />
                      ) : (
                        <span
                          className={cn(
                            "block truncate px-2 tabular-nums",
                            numeric ? "text-end" : "",
                            error ? "font-semibold text-pink" : "",
                          )}
                          dir={numeric ? "ltr" : undefined}
                          title={error ? "خطأ في الصيغة" : undefined}
                        >
                          {display(value, columns[c], currency)}
                        </span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className={cn("flex flex-wrap items-center justify-between gap-2 border-t border-line px-3 py-2", TINT)}>
        <span className="rounded-t border border-b-0 border-line bg-surface px-3 py-1 text-xs font-semibold">ورقة 1</span>
        {task ? (
          locked ? (
            <span className="text-xs text-fg-muted">تم تسليم الجدول.</span>
          ) : (
            <span className="flex items-center gap-2">
              <span className="text-xs text-fg-muted">الخلايا الملوّنة قابلة للتعديل</span>
              <Button size="sm" onClick={() => kit.submitTask(block, { cells })}>اعتمد الجدول</Button>
            </span>
          )
        ) : null}
      </div>
    </section>
  );
}
