"use client";

import { useMemo, useState } from "react";

import { cn } from "@/lib/cn";

import type { LabCondition, LiveBlock } from "../../../api";
import { decisionKey, type DecisionOption } from "../../../model/blocks-state";
import { DocumentViewer } from "../../documents/document-viewer";
import type { ClauseOption, DocBlock, DocPage, DocSection, DocSpec } from "../../documents/doc-types";
import { useKit } from "./runtime";

type RawItem = Record<string, unknown> & { kind: string; id?: string; visible_when?: LabCondition[] };
type RawOption = DecisionOption & { text?: string; risk?: string };

const KEEP = "__keep";
const SECTIONS_PER_PAGE = 4;
const PENDING_TEXT = "بانتظار اختيار الصيغة";

/**
 * The `document` block: an A4 report, contract, invoice or letter rendered in the PDF-style viewer
 * (zoom, page counter, print / save as PDF). Clauses with options are redline decisions: the learner
 * selects a clause, picks a wording, and the page shows the change as a tracked redline.
 */
export function DocumentBlock({ block }: { block: LiveBlock }) {
  const kit = useKit();
  const props = block.props;
  const [activeClause, setActiveClause] = useState<string | null>(null);

  const clauses = useMemo(() => {
    const map = new Map<string, { title: string; text: string; options: RawOption[] }>();
    for (const section of (props.sections as { blocks?: RawItem[] }[] | undefined) ?? []) {
      for (const item of section.blocks ?? []) {
        if (item.kind === "clause" && item.id && Array.isArray(item.options) && item.options.length) {
          map.set(String(item.id), { title: String(item.title ?? ""), text: String(item.text ?? ""), options: item.options as RawOption[] });
        }
      }
    }
    return map;
  }, [props.sections]);

  const redlines: Record<string, string> = {};
  for (const id of clauses.keys()) {
    const chosen = kit.state.choices[decisionKey(block.id, id)];
    if (chosen) redlines[id] = chosen;
  }

  const spec = useMemo<DocSpec>(() => {
    const sections: DocSection[] = [];
    for (const raw of (props.sections as { heading?: string; blocks?: RawItem[] }[] | undefined) ?? []) {
      const blocks: DocBlock[] = [];
      for (const item of raw.blocks ?? []) {
        if (!kit.visible(item.visible_when)) continue;
        const converted = toDocBlock(item, kit.text, kit.visible);
        if (converted) blocks.push(converted);
      }
      sections.push({ heading: kit.text(raw.heading) || undefined, blocks });
    }
    const pages: DocPage[] = [];
    for (let index = 0; index < Math.max(1, sections.length); index += SECTIONS_PER_PAGE) {
      pages.push(sections.slice(index, index + SECTIONS_PER_PAGE));
    }
    const letterhead = (props.letterhead as Record<string, unknown> | undefined) ?? {};
    return {
      title: kit.text(props.title),
      subtitle: kit.text(props.subtitle) || undefined,
      ref: kit.text(letterhead.ref) || "—",
      date: kit.text(letterhead.date) || "",
      issuer: { name: kit.text(letterhead.org) || " ", tagline: kit.text(letterhead.address) || undefined, color: "sky" },
      pages,
      footer: kit.text(props.footer) || undefined,
    };
  }, [props, kit]);

  const active = activeClause ? clauses.get(activeClause) : undefined;
  const activeKey = activeClause ? decisionKey(block.id, activeClause) : "";
  const pending = [...clauses.keys()].filter((id) => !kit.state.choices[decisionKey(block.id, id)]);
  const watermark = String(props.watermark ?? "");

  return (
    <div className="flex flex-col gap-3 text-fg">
      {kit.text(props.prompt) ? <p className="m-0 text-sm leading-7 text-fg-muted">{kit.text(props.prompt)}</p> : null}
      <div className={cn("grid gap-4", clauses.size ? "lg:grid-cols-[1fr_300px]" : "")}>
        <DocumentViewer
          doc={spec}
          fileName={`${spec.title || "document"}.pdf`}
          signed={!watermark}
          redlines={redlines}
          activeClause={activeClause}
          onClauseSelect={clauses.size ? setActiveClause : undefined}
          height="h-[min(72vh,760px)]"
        />
        {clauses.size ? (
          <aside className="flex flex-col gap-3 rounded-panel border border-line bg-surface p-4" aria-live="polite">
            <strong className="text-sm">
              {pending.length ? `بنود تحتاج قرارك: ${pending.length}` : "اكتملت مراجعة البنود"}
            </strong>
            {active ? (
              <>
                <span className="text-sm font-semibold">{active.title || activeClause}</span>
                <p className="m-0 text-xs leading-6 text-fg-muted">{kit.text(active.text)}</p>
                <div className="flex flex-col gap-2">
                  {active.options.map((option) => {
                    const chosen = kit.state.choices[activeKey];
                    return (
                      <button
                        key={option.id}
                        type="button"
                        disabled={Boolean(chosen)}
                        onClick={() => kit.decide(block, activeKey, option)}
                        className={cn(
                          "rounded-photo border p-3 text-start text-sm leading-6 transition-colors",
                          chosen === option.id ? "border-accent bg-accent/10" : "border-line hover:border-accent disabled:opacity-60",
                        )}
                      >
                        <span className="block font-semibold">{kit.text(option.label)}</span>
                        {option.text ? <span className="block text-xs text-fg-muted">{kit.text(option.text)}</span> : null}
                        {option.risk ? <RiskTag risk={option.risk} /> : null}
                      </button>
                    );
                  })}
                </div>
              </>
            ) : (
              <p className="m-0 text-sm leading-7 text-fg-muted">اضغط على بند مظلل في المستند لتختار صيغته.</p>
            )}
            {pending.length ? (
              <div className="flex flex-wrap gap-2">
                {pending.map((id) => (
                  <button key={id} type="button" onClick={() => setActiveClause(id)} className="rounded-full border border-line px-3 py-1 text-xs hover:border-accent">
                    {clauses.get(id)?.title || id}
                  </button>
                ))}
              </div>
            ) : null}
          </aside>
        ) : null}
      </div>
    </div>
  );
}

function RiskTag({ risk }: { risk: string }) {
  const label = { low: "مخاطرة منخفضة", medium: "مخاطرة متوسطة", high: "مخاطرة عالية" }[risk] ?? risk;
  const tone = { low: "bg-green/15", medium: "bg-yellow/20", high: "bg-pink/15" }[risk] ?? "bg-[color-mix(in_oklab,var(--text)_6%,transparent)]";
  return <span className={cn("mt-1 inline-block rounded-full px-2 text-[11px] leading-5 text-fg", tone)}>{label}</span>;
}

function toDocBlock(
  item: RawItem,
  text: (value: unknown) => string,
  visible: (conditions?: LabCondition[] | null) => boolean,
): DocBlock | null {
  switch (item.kind) {
    case "heading":
      return { kind: "paragraph", text: text(item.text) };
    case "paragraph":
      return { kind: "paragraph", text: text(item.text), muted: Boolean(item.muted) };
    case "callout":
      return { kind: "callout", tone: (item.tone as "info" | "warn" | "good") ?? "info", text: text(item.text) };
    case "stamp":
      return { kind: "callout", tone: "good", text: `✓ ${text(item.text)}` };
    case "fields":
      return {
        kind: "fields",
        fields: ((item.fields as Record<string, unknown>[] | undefined) ?? []).map((field) => ({
          label: text(field.label),
          value: text(field.value),
          wide: Boolean(field.wide),
        })),
      };
    case "table":
      return {
        kind: "table",
        head: ((item.head as unknown[] | undefined) ?? []).map(text),
        rows: ((item.rows as unknown[][] | undefined) ?? []).map((row) => row.map(text)),
        foot: item.foot ? (item.foot as unknown[]).map(text) : undefined,
      };
    case "checks":
      return {
        kind: "checks",
        title: text(item.title) || undefined,
        items: ((item.items as Record<string, unknown>[] | undefined) ?? []).map((check) => ({
          label: text(check.label),
          checked: Boolean(check.checked),
          note: text(check.note) || undefined,
        })),
      };
    case "signatures":
      return {
        kind: "signatures",
        parties: ((item.parties as Record<string, unknown>[] | undefined) ?? []).map((party) => ({
          role: text(party.role),
          name: text(party.name),
          signed: Boolean(party.signed) || Boolean((party.signed_when as LabCondition[] | undefined)?.length && visible(party.signed_when as LabCondition[])),
          date: text(party.date) || undefined,
        })),
      };
    case "clause": {
      const options = (item.options as RawOption[] | undefined) ?? [];
      const original = text(item.text);
      const clauseOptions: ClauseOption[] = options.length
        ? [
            { id: KEEP, label: "الصيغة الحالية", text: original || PENDING_TEXT, acceptance: 0, margin: 0 },
            ...options.map((option) => ({ id: option.id, label: text(option.label), text: text(option.text ?? option.label), acceptance: 0, margin: 0 })),
          ]
        : [];
      return { kind: "clause", id: String(item.id ?? ""), title: text(item.title) || undefined, text: original || PENDING_TEXT, blank: !original, options: clauseOptions };
    }
    default:
      return null;
  }
}
