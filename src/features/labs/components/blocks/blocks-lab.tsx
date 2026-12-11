"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";

import { useLabSession, type LabAction, type LabField, type LabPersona, type LiveBlock, type LiveBlockDocument, type LiveBlockPage, type LiveLabRuntime } from "../../api";
import {
  applyEffects,
  initialState,
  runContext,
  type DecisionOption,
  type Effect,
  type RunState,
} from "../../model/blocks-state";
import { evaluateConditions } from "../../model/conditions";
import { buildScorecard } from "../../model/scoring";
import { liveLabDefinition } from "../../model/live-lab-definition";
import { SheetErrorValue, computeSheet, type RawCell } from "../../model/sheet-formula";
import type { Dimension, LabResult } from "../../model/types";
import { LabPanel } from "../bits";
import { LabShell } from "../lab-shell";
import { LabScorecard } from "../scorecard";
import { SchemaField } from "../schema/schema-lab";
import { CustomWidgetBlock } from "./kit/custom-widget-block";
import { BoardBlock, ChartBlock, CountdownBlock, DataTableBlock, StatsBlock, TimelineBlock } from "./kit/data-blocks";
import { DocumentBlock } from "./kit/document-block";
import { ColumnsBlock, PanelBlock, TabsBlock } from "./kit/layout";
import { CrmBlock } from "./kit/crm-block";
import { MessengerBlock } from "./kit/messenger-block";
import { SocialBlock } from "./kit/social-block";
import { SpreadsheetBlock } from "./kit/spreadsheet-block";
import { KitProvider, localizedValue, makeText, makeVisible, useKit, type KitRuntime } from "./kit/runtime";

type Values = Record<string, unknown>;
type Choices = Record<string, string>;

// Blocks that carry their own way forward (a decision, a submit, or the finish button), so the page button hides.
const NAVIGATING = new Set(["choice", "dialogue", "form", "scorecard"]);

function documentOf(runtime: LiveLabRuntime): LiveBlockDocument {
  return (runtime.scenario?.content ?? { pages: [] }) as unknown as LiveBlockDocument;
}

function localized(value: unknown, locale: "ar" | "en" = "ar"): string {
  return localizedValue(value, locale);
}

function defaultsOf(fields: LabField[]): Values {
  return Object.fromEntries(
    fields.map((field) => [
      field.id,
      field.default ?? (field.type === "checkbox" ? false : field.type === "multiselect" ? [] : ""),
    ]),
  );
}

function nextPage(document: LiveBlockDocument, page: LiveBlockPage): LiveBlockPage | null {
  if (page.next_page) return document.pages.find((candidate) => candidate.id === page.next_page) ?? null;
  const index = document.pages.findIndex((candidate) => candidate.id === page.id);
  return index >= 0 ? document.pages[index + 1] ?? null : null;
}

function walk(blocks: LiveBlock[], visible: (block: LiveBlock) => boolean): LiveBlock[] {
  return blocks.filter(visible).flatMap((block) => [block, ...walk(block.children ?? [], visible)]);
}

function enterPage(document: LiveBlockDocument, run: RunState, pageId: string): RunState {
  if (run.entered.includes(pageId)) return { ...run, visited: run.visited.includes(pageId) ? run.visited : [...run.visited, pageId] };
  const page = document.pages.find((candidate) => candidate.id === pageId);
  const next = applyEffects(document.variables ?? [], run, page?.on_enter as Effect[] | undefined);
  return { ...next, entered: [...next.entered, pageId], visited: next.visited.includes(pageId) ? next.visited : [...next.visited, pageId] };
}

/**
 * Generic runner for `blocks` labs: the backend owns the pages and typed blocks.
 *
 * The live kit adds a run state (variables and their history, decisions, tasks, widget events) that
 * every block reads through `KitProvider`; the server applies the same effects from the recorded
 * actions and scores that. `studio` renders an unsaved draft inside the admin's builder
 * (`/preview/lab`): it opens on the requested stage, never calls the labs API, and scores locally.
 */
export function BlocksLab({
  runtime,
  preview = false,
  studio,
}: {
  runtime: LiveLabRuntime;
  preview?: boolean;
  studio?: { pageId?: string | null };
}) {
  const document = useMemo(() => documentOf(runtime), [runtime]);
  const fields = document.fields ?? [];
  const specs = useMemo(() => document.variables ?? [], [document]);
  const offline = Boolean(studio);
  const firstPageId =
    (studio?.pageId && document.pages.some((candidate) => candidate.id === studio.pageId) ? studio.pageId : null) ??
    document.pages[0]?.id ??
    "";
  const [pageId, setPageId] = useState(firstPageId);
  const [values, setValues] = useState<Values>(() => defaultsOf(fields));
  const [run, setRun] = useState<RunState>(() => enterPage(document, initialState(specs), firstPageId));
  const [result, setResult] = useState<LabResult | null>(null);
  const [busy, setBusy] = useState(false);
  const session = useLabSession(runtime.card.slug, { preview, source: preview ? "admin-preview" : "blocks-lab" });

  // The admin preview re-renders with a new draft: start the run over so stale state never shows.
  const [shownDocument, setShownDocument] = useState(document);
  if (shownDocument !== document) {
    setShownDocument(document);
    setRun(enterPage(document, initialState(specs), firstPageId));
    setPageId(firstPageId);
  }

  // Record the run server-side as soon as the learner opens it; actions are queued safely.
  useEffect(() => {
    if (!offline) void session.start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const record = useCallback(
    (action: LabAction) => (offline ? Promise.resolve() : session.send(action)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [offline, session.send],
  );

  const page = document.pages.find((candidate) => candidate.id === pageId) ?? document.pages[0];
  const firstPage = document.pages[0];
  // The shell's first chip is the briefing and its last is the debrief; keep those pages out of the
  // middle phase labels so the trail never repeats "الإحاطة"/"التقييم".
  const trail = document.pages.filter(
    (candidate) =>
      candidate.show_in_trail !== false &&
      candidate.id !== firstPage?.id &&
      !candidate.blocks.some((block) => block.type === "scorecard"),
  );
  const lab = useMemo(
    () =>
      liveLabDefinition(runtime, {
        phases: trail.map((candidate) => localized(candidate.title) || candidate.id),
        intro: localized(document.intro) || undefined,
      }),
    // `trail` derives from `document`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [runtime, document],
  );
  const onDebrief = Boolean(page?.blocks.some((block) => block.type === "scorecard"));
  const step = result || onDebrief ? trail.length + 1 : page?.id === firstPage?.id ? 0 : trail.findIndex((candidate) => candidate.id === page?.id) + 1;
  const context = useMemo(() => ({ ...runContext({ ...run, fields: values }), field: values }), [run, values]);
  const visibleBlock = (block: LiveBlock) => !block.admin_only && evaluateConditions(block.visible_when, context);

  const finish = async () => {
    setBusy(true);
    const dimensions: Dimension[] = runtime.definition.scoring.dimensions.map((dimension) => ({
      key: dimension.key,
      label: dimension.label.ar,
      score: 60,
      weight: dimension.weight,
      skill: dimension.skill,
      // The scorecard keys praise and tips by their text, so each line names its dimension.
      praise: `أكملت محور «${dimension.label.ar}».`,
      tip: `راجع قراراتك في «${dimension.label.ar}» وجرّب مرة أخرى.`,
    }));
    const fallback = (): LabResult => ({
      scorecard: buildScorecard({ dimensions, highlights: [], verdict: "أكملت المختبر." }),
      xp: 0,
      newBadges: [],
      pre: null,
      post: null,
    });
    const current = run;
    const completed = offline
      ? fallback()
      : await session.complete(
          {
            engine: "blocks",
            answers: { fields: values, choices: current.choices, tasks: current.tasks },
            pre: null,
            post: null,
            elapsed_seconds: 0,
          },
          fallback,
        );
    setResult(completed);
    setBusy(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // The debrief is the same scorecard as the hand-built labs. A recorded run is closed on the server,
  // so trying again reloads a fresh session; the studio preview just starts over locally.
  const retry = () => {
    if (!offline) {
      window.location.reload();
      return;
    }
    setResult(null);
    setValues(defaultsOf(fields));
    setRun(enterPage(document, initialState(specs), firstPageId));
    setPageId(firstPageId);
  };

  const go = (target: LiveBlockPage | null) => {
    if (!target) {
      void finish();
      return;
    }
    setPageId(target.id);
    setRun((current) => enterPage(document, current, target.id));
    void record({ type: "page.enter", page_id: target.id });
  };

  const goTo = (target: string) => {
    if (!page) return;
    go(target ? document.pages.find((candidate) => candidate.id === target) ?? null : nextPage(document, page));
  };

  const decide = (block: LiveBlock, key: string, option: DecisionOption, navigate = false) => {
    if (run.choices[key] || !page) return;
    const target = option.next_page
      ? document.pages.find((candidate) => candidate.id === option.next_page) ?? null
      : nextPage(document, page);
    setRun((current) => {
      const applied = applyEffects(specs, current, option.effects);
      return { ...applied, choices: { ...applied.choices, [key]: option.id } };
    });
    void record({
      type: "choice.select",
      block_id: block.id,
      decision: key,
      choice_id: option.id,
      next_page: navigate ? target?.id : undefined,
    });
    if (navigate) go(target);
  };

  const submitTask: KitRuntime["submitTask"] = (block, task) => {
    if (run.tasks[block.id]) return;
    // A spreadsheet's `bind` copies computed cells into variables, as the server does on submit.
    const bound: Effect[] = [];
    if (block.type === "spreadsheet") {
      const sheet = computeSheet((block.props.rows as RawCell[][] | undefined) ?? [], task.cells ?? {});
      for (const binding of (block.props.bind as { cell: string; var: string }[] | undefined) ?? []) {
        const value = sheet.value(binding.cell);
        if (value !== null && !(value instanceof SheetErrorValue)) bound.push({ var: binding.var, op: "set", value });
      }
    }
    setRun((current) => {
      const withBound = bound.length ? applyEffects(specs, current, bound) : current;
      const applied = applyEffects(specs, withBound, block.props.effects as Effect[] | undefined);
      return { ...applied, tasks: { ...applied.tasks, [block.id]: task } };
    });
    if (block.type === "data_table") void record({ type: "table.select", block_id: block.id, rows: task.rows ?? [] });
    else if (block.type === "spreadsheet") void record({ type: "sheet.submit", block_id: block.id, cells: task.cells ?? {} });
    else void record({ type: "board.place", block_id: block.id, placement: task.placement ?? {} });
  };

  const emit: KitRuntime["emit"] = (block, name, payload) => {
    const event = ((block.props.events as { name: string; once?: boolean; effects?: Effect[]; next_page?: string }[] | undefined) ?? [])
      .find((candidate) => candidate.name === name);
    if (!event) return;
    const counts = run.events[block.id] ?? {};
    if (event.once && counts[name]) return;
    setRun((current) => {
      const applied = applyEffects(specs, current, event.effects, payload);
      const blockCounts = applied.events[block.id] ?? {};
      return { ...applied, events: { ...applied.events, [block.id]: { ...blockCounts, [name]: (blockCounts[name] ?? 0) + 1 } } };
    });
    void record({ type: "widget.event", block_id: block.id, event: name, payload });
    if (event.next_page) goTo(event.next_page);
  };

  if (!document.pages.length) {
    return (
      <LabPanel title="هذا المختبر فارغ">
        <p className="m-0 text-sm leading-7 text-fg-muted">لم تُضف صفحات بعد في ورشة العمل.</p>
      </LabPanel>
    );
  }

  const renderBlocks = (blocks: LiveBlock[]) =>
    blocks.filter(visibleBlock).map((block) => (
      <BlockView
        key={block.id}
        block={block}
        fields={fields}
        personas={document.personas ?? []}
        values={values}
        choices={run.choices}
        result={result}
        busy={busy}
        onChange={(id, value) => setValues((current) => ({ ...current, [id]: value }))}
        onForm={(form) => {
          if (!page) return;
          const target = form.props.next_page
            ? document.pages.find((candidate) => candidate.id === String(form.props.next_page)) ?? null
            : nextPage(document, page);
          setRun((current) => applyEffects(specs, { ...current, fields: values }, form.props.effects as Effect[] | undefined));
          void record({ type: "form.submit", phase_id: page.id, block_id: form.id, values, next_page: target?.id });
          go(target);
        }}
        onChoose={(choice, choiceId) => {
          const option = ((choice.props.options ?? []) as DecisionOption[]).find((candidate) => candidate.id === choiceId);
          if (option) decide(choice, choice.id, option, true);
        }}
        onFinish={() => void finish()}
      />
    ));

  const kit: KitRuntime = {
    state: { ...run, fields: values },
    specs,
    context,
    locale: "ar",
    text: makeText(context, "ar"),
    visible: makeVisible(context),
    decide,
    submitTask,
    emit,
    goTo,
    renderBlocks,
  };
  const gated = page ? walk(page.blocks, visibleBlock).some((block) => NAVIGATING.has(block.type)) : false;

  return (
    <KitProvider value={kit}>
      <LabShell
        lab={lab}
        step={step}
      >
        {session.error ? (
          <div role="alert" className="rounded-panel border border-pink/50 bg-pink/10 p-4 text-sm leading-7 text-fg">
            {session.error}
          </div>
        ) : null}

        {result ? (
          <LabScorecard lab={lab} result={result} onRetry={retry} />
        ) : page ? (
          <div className="flex flex-col gap-6">
            {page.title ? <h2 className="m-0 text-xl leading-8 font-bold">{kit.text(page.title)}</h2> : null}
            {page.id === firstPage?.id && document.intro ? <p className="m-0 text-sm leading-7 text-fg-muted">{kit.text(document.intro)}</p> : null}
            {renderBlocks(page.blocks)}

            {!gated && !result ? (
              <div className="flex justify-end">
                <Button size="lg" onClick={() => (nextPage(document, page) ? go(nextPage(document, page)) : void finish())} disabled={busy}>
                  {nextPage(document, page) ? "متابعة" : busy ? "جارٍ التقييم…" : "اعرض تقييمي"}
                </Button>
              </div>
            ) : null}
          </div>
        ) : null}
      </LabShell>
    </KitProvider>
  );
}

function BlockView({
  block,
  fields,
  personas,
  values,
  choices,
  result,
  busy,
  onChange,
  onForm,
  onChoose,
  onFinish,
}: {
  block: LiveBlock;
  fields: LabField[];
  personas: LabPersona[];
  values: Values;
  choices: Choices;
  result: LabResult | null;
  busy: boolean;
  onChange: (id: string, value: unknown) => void;
  onForm: (block: LiveBlock) => void;
  onChoose: (block: LiveBlock, choiceId: string) => void;
  onFinish: () => void;
}) {
  const props = block.props ?? {};
  const kit = useKit();
  const localized = kit.text;
  switch (block.type) {
    case "heading": {
      const level = Number(props.level ?? 2);
      const className = level >= 4 ? "text-base" : level === 3 ? "text-lg" : "text-xl";
      return <h3 className={cn("m-0 leading-8 font-bold", className)}>{localized(props.text)}</h3>;
    }
    case "rich_text":
      return <Markdownish value={String(props.markdown ?? "")} />;
    case "callout": {
      const tone = String(props.tone ?? "info");
      const style = {
        info: "border-sky/40 bg-sky/10",
        success: "border-green/50 bg-green/10",
        warning: "border-yellow/60 bg-yellow/15",
        danger: "border-pink/50 bg-pink/10",
      }[tone] ?? "border-line bg-surface-alt";
      return (
        <div className={cn("rounded-panel border p-4 text-fg", style)}>
          {localized(props.title) ? <strong className="block text-sm">{localized(props.title)}</strong> : null}
          <p className="m-0 text-sm leading-7">{localized(props.text)}</p>
        </div>
      );
    }
    case "checklist": {
      const items = (props.items ?? []) as { id: string; text: unknown; done?: boolean }[];
      return (
        <LabPanel title={localized(props.title) || "قائمة"}>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {items.map((item) => (
              <li key={item.id} className="flex items-start gap-2 text-sm leading-6">
                <span aria-hidden className="mt-1 inline-grid size-4 place-items-center rounded border border-line text-[10px]">{item.done ? "✓" : ""}</span>
                <span>{localized(item.text)}</span>
              </li>
            ))}
          </ul>
        </LabPanel>
      );
    }
    case "kpi":
      return (
        <div className="rounded-panel border border-line bg-surface p-4 text-fg">
          <span className="text-xs text-fg-muted">{localized(props.label)}</span>
          <strong className="block text-2xl leading-9">{localized(props.value)}</strong>
          {localized(props.hint) ? <span className="text-xs text-fg-muted">{localized(props.hint)}</span> : null}
        </div>
      );
    case "table": {
      const columns = (props.columns ?? []) as unknown[];
      const rows = (props.rows ?? []) as unknown[][];
      return (
        <div className="overflow-x-auto text-fg">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr>
                {columns.map((column, index) => (
                  <th key={index} className="border-b border-line px-3 py-2 text-start font-semibold">{localized(column)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, rowIndex) => (
                <tr key={rowIndex}>
                  {(Array.isArray(row) ? row : []).map((cell, cellIndex) => (
                    <td key={cellIndex} className="border-b border-line px-3 py-2">{localized(cell)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }
    case "image":
      return (
        <figure className="m-0">
          {props.url ? <img src={String(props.url)} alt={String(props.alt ?? "")} className="w-full rounded-panel border border-line" /> : null}
          {localized(props.caption) ? <figcaption className="mt-1 text-xs text-fg-muted">{localized(props.caption)}</figcaption> : null}
        </figure>
      );
    case "divider":
      return <hr className="m-0 border-0 border-t border-line" />;
    case "form": {
      const ids = (props.field_ids ?? []) as string[];
      const selected = ids
        .map((id) => fields.find((field) => field.id === id))
        .filter((field): field is LabField => Boolean(field))
        .filter((field) => !field.visible_when?.length || evaluateConditions(field.visible_when, { field: values }));
      const missing = selected.filter((field) => field.required && (values[field.id] === "" || values[field.id] == null));
      return (
        <LabPanel title={localized(props.title) || "نموذج"} subtitle="املأ الحقول ثم تابع.">
          <div className="flex flex-col gap-5">
            {selected.map((field) => (
              <SchemaField key={field.id} field={field} value={values[field.id]} onChange={(value) => onChange(field.id, value)} />
            ))}
            <Button block disabled={missing.length > 0} onClick={() => onForm(block)}>
              {String(props.submit_label ?? "متابعة")}
            </Button>
          </div>
        </LabPanel>
      );
    }
    case "chat": {
      const persona = props.persona_id ? personas.find((item) => item.id === props.persona_id) : undefined;
      const messages = (props.messages ?? []) as { id: string; from: "persona" | "learner"; text: unknown }[];
      const options = (props.options ?? []) as { id: string; label: unknown }[];
      const picked = choices[block.id];
      const pickedLabel = options.find((option) => option.id === picked)?.label;
      return (
        <LabPanel
          title={localized(props.title) || (persona ? `${persona.name} · ${persona.role}` : "محادثة")}
          subtitle="اقرأ الرسائل واختر ردّك."
        >
          <div className="flex flex-col gap-2">
            {messages.map((message) => (
              <div
                key={message.id}
                className={cn(
                  "max-w-[85%] rounded-panel border px-3 py-2 text-sm leading-6",
                  message.from === "learner"
                    ? "self-end border-accent/40 bg-accent/10"
                    : "self-start border-line bg-surface-alt",
                )}
              >
                {localized(message.text)}
              </div>
            ))}
            {pickedLabel ? (
              <div className="max-w-[85%] self-end rounded-panel border border-accent/40 bg-accent/10 px-3 py-2 text-sm leading-6">
                {localized(pickedLabel)}
              </div>
            ) : null}
          </div>
          <div className="mt-4 flex flex-col gap-2">
            {options.map((option) => (
              <button
                key={option.id}
                type="button"
                disabled={Boolean(picked)}
                onClick={() => onChoose(block, option.id)}
                className={cn(
                  "rounded-photo border border-line p-3 text-start text-sm leading-6 transition-colors hover:border-accent",
                  picked === option.id ? "border-accent bg-accent/10" : "",
                )}
              >
                {localized(option.label)}
              </button>
            ))}
          </div>
        </LabPanel>
      );
    }
    case "choice":
    case "dialogue": {
      const persona = props.persona_id ? personas.find((item) => item.id === props.persona_id) : undefined;
      const options = (props.options ?? []) as { id: string; label: unknown }[];
      return (
        <LabPanel title={block.type === "dialogue" && persona ? `${persona.name} · ${persona.role}` : "قرار"} subtitle={localized(props.prompt)}>
          <div className="flex flex-col gap-2">
            {options.map((option) => (
              <button
                key={option.id}
                type="button"
                disabled={Boolean(choices[block.id])}
                onClick={() => onChoose(block, option.id)}
                className={cn(
                  "rounded-photo border border-line p-3 text-start text-sm leading-6 transition-colors hover:border-accent",
                  choices[block.id] === option.id ? "border-accent bg-accent/10" : "",
                )}
              >
                {localized(option.label)}
              </button>
            ))}
          </div>
        </LabPanel>
      );
    }
    case "scorecard":
      return result ? null : (
        <LabPanel title={localized(props.title) || "تقييمك"}>
          <p className="m-0 text-sm leading-7 text-fg-muted">أكمل الصفحة الأخيرة لعرض بطاقة النتيجة.</p>
          <Button block disabled={busy} onClick={onFinish}>{busy ? "جارٍ التقييم…" : "اعرض تقييمي"}</Button>
        </LabPanel>
      );
    case "engine_widget":
      return (
        <LabPanel title="محرّك مخصص">
          <p className="m-0 text-sm leading-7 text-fg-muted">
            هذا البلوك مخصّص لمحرّك قديم ({String(props.engine_key ?? "—")}) ولم يُربط بعد. شغّل المختبر من صفحته الأصلية حتى يُنقل المحرّك.
          </p>
        </LabPanel>
      );
    case "columns":
      return <ColumnsBlock block={block} />;
    case "tabs":
      return <TabsBlock block={block} />;
    case "panel":
      return <PanelBlock block={block} />;
    case "document":
      return <DocumentBlock block={block} />;
    case "messenger":
      return <MessengerBlock block={block} />;
    case "social":
      return <SocialBlock block={block} />;
    case "spreadsheet":
      return <SpreadsheetBlock block={block} />;
    case "crm":
      return <CrmBlock block={block} />;
    case "chart":
      return <ChartBlock block={block} />;
    case "stats":
      return <StatsBlock block={block} />;
    case "data_table":
      return <DataTableBlock block={block} />;
    case "board":
      return <BoardBlock block={block} />;
    case "timeline":
      return <TimelineBlock block={block} />;
    case "countdown":
      return <CountdownBlock block={block} />;
    case "custom_widget":
      return <CustomWidgetBlock block={block} />;
    default:
      return (
        <div className="rounded-panel border border-dashed border-line p-4 text-sm text-fg-muted">
          نوع بلوك غير معروف: {block.type}
        </div>
      );
  }
}

function Markdownish({ value }: { value: string }) {
  const paragraphs = value.split(/\n{2,}/).filter((part) => part.trim());
  if (!paragraphs.length) return null;
  return (
    <div className="flex flex-col gap-3 text-sm leading-7">
      {paragraphs.map((part, index) => (
        <p key={index} className="m-0">
          {part.split("\n").map((line, lineIndex) => (
            <span key={lineIndex}>
              {lineIndex ? <br /> : null}
              {line
                .replace(/^\s*[-*]\s+/, "• ")
                .split(/\*\*(.+?)\*\*/g)
                .map((chunk, chunkIndex) => (chunkIndex % 2 ? <strong key={chunkIndex}>{chunk}</strong> : chunk))}
            </span>
          ))}
        </p>
      ))}
    </div>
  );
}
