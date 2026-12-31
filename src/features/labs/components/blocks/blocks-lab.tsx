"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";

import { LabAiError, useLabSession, type LabAction, type LabAiHistory, type LabField, type LabPersona, type LabRunResult, type LiveBlock, type LiveBlockDocument, type LiveBlockPage, type LiveEventSpec, type LiveLabRuntime } from "../../api";
import {
  applyEffects,
  initialState,
  reconcile,
  runContext,
  type DecisionOption,
  type Effect,
  type RunState,
  type ServerRunState,
} from "../../model/blocks-state";
import { evaluateConditions } from "../../model/conditions";
import { buildScorecard } from "../../model/scoring";
import { liveLabDefinition } from "../../model/live-lab-definition";
import { SheetErrorValue, computeSheet, type RawCell } from "../../model/sheet-formula";
import type { Dimension, LabResult, Scorecard } from "../../model/types";
import { LabPanel } from "../bits";
import { LabShell } from "../lab-shell";
import { LabScorecard } from "../scorecard";
import { SchemaField } from "../schema/schema-lab";
import { AiChatBlock } from "./kit/ai-chat-block";
import { BriefListBlock } from "./kit/brief-list";
import { CustomWidgetBlock } from "./kit/custom-widget-block";
import { BoardBlock, ChartBlock, CountdownBlock, DataTableBlock, StatsBlock, TimelineBlock } from "./kit/data-blocks";
import { DocumentBlock } from "./kit/document-block";
import { HandInBlock } from "./kit/hand-in-block";
import { ColumnsBlock, PanelBlock, TabsBlock } from "./kit/layout";
import { CrmBlock } from "./kit/crm-block";
import { MessengerBlock } from "./kit/messenger-block";
import { SocialBlock } from "./kit/social-block";
import { SpreadsheetBlock } from "./kit/spreadsheet-block";
import { SurfaceBlock, isPageSurface } from "./kit/surface-block";
import { KitProvider, localizedValue, makeText, makeVisible, useKit, type KitAi, type KitRuntime } from "./kit/runtime";
import { AiStartRefused } from "../ai-start";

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

/**
 * The page after this one. `context` turns the page's `next` rules on: only the studio preview
 * passes it, because a recorded run asks the server (it also knows metrics and formulas).
 */
function nextPage(document: LiveBlockDocument, page: LiveBlockPage, context?: Record<string, unknown>): LiveBlockPage | null {
  const target = followingPage(document, page, context);
  // The result page is the end of the lab, never a step.
  return target && target.id === document.result?.page ? null : target;
}

function followingPage(document: LiveBlockDocument, page: LiveBlockPage, context?: Record<string, unknown>): LiveBlockPage | null {
  if (context) {
    const rule = (page.next ?? []).find((candidate) => evaluateConditions(candidate.when, context));
    if (rule) return document.pages.find((candidate) => candidate.id === rule.to) ?? null;
  }
  if (page.next_page) return document.pages.find((candidate) => candidate.id === page.next_page) ?? null;
  const index = document.pages.findIndex((candidate) => candidate.id === page.id);
  return index >= 0 ? document.pages[index + 1] ?? null : null;
}

/** `{{result.<name>}}` on the result page. */
function resultValues(result: LabRunResult, locale: "ar" | "en"): Record<string, unknown> {
  return {
    overall: result.overall,
    level: result.readiness.level,
    readiness: localizedValue(result.readiness.label, locale),
    verdict: result.verdict,
    xp: result.xp,
    percentile: result.benchmarks?.percentile ?? "—",
    average: result.benchmarks?.average ?? "—",
    attempts: result.benchmarks?.attempts ?? "—",
    attempt_no: result.attempt_no,
    duration: result.duration,
    minutes: Math.max(1, Math.round(result.duration / 60)),
  };
}

/**
 * A result for a run nobody recorded (a draft shown without the engine, the API down): the local
 * score and the series this tab saw, so a result page still has something to draw.
 */
function localRunResult(scorecard: Scorecard, run: RunState, metrics: LiveBlockDocument["metrics"]): LabRunResult {
  const level = scorecard.overall >= 80 ? "excellent" : scorecard.overall >= 60 ? "ready" : "developing";
  return {
    overall: scorecard.overall,
    readiness: { level, label: { ar: scorecard.readiness } },
    verdict: scorecard.verdict,
    dimensions: scorecard.dimensions.map((dimension) => ({
      key: dimension.key, label: dimension.label, score: dimension.score, weight: dimension.weight, skill: dimension.skill,
    })),
    strengths: scorecard.strengths,
    tips: scorecard.tips,
    highlights: scorecard.highlights,
    metrics: (metrics ?? []).map((metric) => ({
      id: metric.id, label: metric.label, value: run.metrics[metric.id] ?? null, format: metric.format, unit: metric.unit,
    })),
    vars: run.vars,
    series: { var: run.history, metric: run.metricHistory },
    events: run.fired,
    timeline: [],
    xp: 0,
    badges: [],
    duration: 0,
    attempt_no: 0,
    benchmarks: null,
  };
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

/** What the admin's builder answers when the preview asks it to play the draft (`document/play`). */
export type StudioPlayed = {
  page?: string | null;
  state?: ServerRunState | null;
  steps?: { type?: string; page?: string | null; refused?: string; ended?: boolean }[];
  /** The scorecard and the result of the run so far, as a learner would get them at the end. */
  scorecard?: Scorecard | null;
  result?: LabRunResult | null;
};

/** What the admin's builder answers when the preview writes to a live character (`document/ai/turn`). */
export type StudioTalked = {
  mode?: string;
  reply?: string | null;
  note?: string | null;
  /** What the character asked to fire, with payloads: replayed with the run's later actions. */
  signals_asked?: { event: string; payload?: Record<string, unknown> }[];
};

// One preview run replays its actions from the start each time; the server plays at most this many.
const STUDIO_ACTIONS = 200;

/**
 * Generic runner for `blocks` labs: the backend owns the pages and typed blocks.
 *
 * The live kit adds a run state (variables and their history, decisions, tasks, widget events) that
 * every block reads through `KitProvider`; the server applies the same effects from the recorded
 * actions and scores that. `studio` renders an unsaved draft inside the admin's builder
 * (`/preview/lab`): it opens on the requested stage, never calls the labs API, and scores locally.
 * With `studio.play` the builder plays each action through the real engine, so the preview shows
 * what a learner's run would (formulas, metrics, the page the server picks); nothing is saved.
 */
export function BlocksLab({
  runtime,
  preview = false,
  startPage = null,
  studio,
}: {
  runtime: LiveLabRuntime;
  preview?: boolean;
  /** A staff preview link that opens on one stage. The run is recorded from that page on. */
  startPage?: string | null;
  studio?: {
    pageId?: string | null;
    play?: (actions: LabAction[]) => Promise<StudioPlayed | null>;
    /** One message to a live character of the draft, after the run so far; nothing is saved. */
    talk?: (persona: string, text: string, actions: LabAction[]) => Promise<StudioTalked | null>;
  };
}) {
  const document = useMemo(() => documentOf(runtime), [runtime]);
  const fields = document.fields ?? [];
  const specs = useMemo(() => document.variables ?? [], [document]);
  const offline = Boolean(studio);
  const studioPlay = studio?.play;
  // Someone holds the run for us: the labs API, or the builder that plays the draft.
  const remote = !offline || Boolean(studioPlay);
  const studioLog = useRef<LabAction[]>([]);
  const requestedPage = studio?.pageId ?? startPage;
  // The lab's own result screen: one of the pages, shown with the result and never as a step.
  const resultPage = document.result?.page ? document.pages.find((candidate) => candidate.id === document.result?.page) ?? null : null;
  // The builder opened the preview on the result page: show a result (of the run so far) at once.
  const opensOnResult = Boolean(studio && resultPage && requestedPage === resultPage.id);
  const firstPageId =
    (requestedPage && requestedPage !== resultPage?.id && document.pages.some((candidate) => candidate.id === requestedPage) ? requestedPage : null) ??
    document.pages[0]?.id ??
    "";
  const [pageId, setPageId] = useState(firstPageId);
  const [values, setValues] = useState<Values>(() => defaultsOf(fields));
  const [run, setRun] = useState<RunState>(() => enterPage(document, initialState(specs), firstPageId));
  const [result, setResult] = useState<LabResult | null>(null);
  const [busy, setBusy] = useState(false);
  const locale: "ar" | "en" = runtime.definition.locale === "en" ? "en" : "ar";
  const session = useLabSession(runtime.card.slug, { preview, source: preview ? "admin-preview" : "blocks-lab" });

  // The admin preview re-renders with a new draft: start the run over so stale state never shows.
  const [shownDocument, setShownDocument] = useState(document);
  if (shownDocument !== document) {
    setShownDocument(document);
    setRun(enterPage(document, initialState(specs), firstPageId));
    setPageId(firstPageId);
    setResult(null);
  }

  // The server holds the run: every answer carries its state (seeded start values, formulas, metrics,
  // the page it chose). The local copy only shows a click before the answer arrives.
  const sent = useRef(0);
  const adopt = useCallback((effects: Record<string, unknown> | null | undefined) => {
    const server = effects?.state as ServerRunState | undefined;
    if (server) setRun((current) => reconcile(current, server));
  }, []);
  // The same change starts the builder's run over: the first page, then the stage it opened on.
  useEffect(() => {
    if (!studioPlay) return;
    const opening: LabAction[] = firstPageId && firstPageId !== document.pages[0]?.id ? [{ type: "page.enter", page_id: firstPageId }] : [];
    studioLog.current = opening;
    const before = ++sent.current;
    void studioPlay(opening).then((played) => {
      if (played?.state && before === sent.current) adopt({ state: played.state });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [document, studioPlay]);
  /** The builder's preview: the whole run so far goes through the engine again, with this action last. */
  const playInStudio = async (action: LabAction): Promise<Record<string, unknown> | null> => {
    if (!studioPlay || studioLog.current.length >= STUDIO_ACTIONS) return null;
    const log = [...studioLog.current, action];
    studioLog.current = log;
    const played = await studioPlay(log);
    // A newer draft arrived meanwhile and started the run over: this answer is about the old one.
    if (!played || studioLog.current.length < log.length) return null;
    const step = played.steps?.[log.length - 1];
    return { page: played.page ?? null, state: played.state ?? null, refused: step?.refused, ended: step?.ended === true };
  };
  const act = useCallback(
    async (action: LabAction): Promise<Record<string, unknown> | null> => {
      if (offline && !studioPlay) return null;
      const mine = ++sent.current;
      const effects = offline ? await playInStudio(action) : await session.act(action);
      // Only the newest answer: an older one would undo, for a moment, what a later click already shows.
      if (mine === sent.current) adopt(effects);
      return effects;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [offline, studioPlay, session.act, adopt],
  );
  const record = useCallback((action: LabAction) => act(action).then(() => undefined), [act]);
  // Record the run server-side as soon as the learner opens it; actions are queued safely.
  useEffect(() => {
    if (offline) return;
    const before = sent.current;
    void session.start().then(
      (started) => {
        // An action sent meanwhile has a newer answer on its way.
        if (before === sent.current) adopt(started.effects);
        if (firstPageId && firstPageId !== document.pages[0]?.id) void record({ type: "page.enter", page_id: firstPageId });
      },
      () => undefined,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const page = document.pages.find((candidate) => candidate.id === pageId) ?? document.pages[0];
  const firstPage = document.pages[0];
  // The shell's first chip is the briefing and its last is the debrief; keep those pages out of the
  // middle phase labels so the trail never repeats "الإحاطة"/"التقييم".
  const trail = document.pages.filter(
    (candidate) =>
      candidate.show_in_trail !== false &&
      candidate.id !== firstPage?.id &&
      candidate.id !== resultPage?.id &&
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
  // With the result on screen the run is what the server scored: its last values and whole series.
  const finished = result?.run ?? null;
  const shownRun = useMemo<RunState>(() => {
    if (!finished) return run;
    return {
      ...run,
      vars: { ...run.vars, ...(finished.vars as RunState["vars"]) },
      history: { ...run.history, ...(finished.series.var as RunState["history"] | undefined) },
      metricHistory: { ...run.metricHistory, ...finished.series.metric },
      metrics: { ...run.metrics, ...Object.fromEntries(finished.metrics.map((metric) => [metric.id, metric.value])) },
    };
  }, [run, finished]);
  const context = useMemo(
    () => ({
      ...runContext({ ...shownRun, fields: values }),
      field: values,
      ...(finished ? { result: resultValues(finished, locale) } : {}),
    }),
    [shownRun, values, finished, locale],
  );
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
    // The builder's preview: the engine scores the draft's run so far, so the result is the real one.
    const played = offline && studioPlay ? await studioPlay(studioLog.current) : null;
    const scored: LabResult | null = played?.scorecard
      ? { scorecard: played.scorecard, xp: played.result?.xp ?? 0, newBadges: [], pre: null, post: null, run: played.result ?? null }
      : null;
    const answered = offline
      ? scored ?? fallback()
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
    // A result page needs a result to draw, also when nobody recorded the run.
    const completed = resultPage && !answered.run ? { ...answered, run: localRunResult(answered.scorecard, current, document.metrics) } : answered;
    setResult(completed);
    setBusy(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // The builder shows the result page as a stage: opening it plays the run so far to its result.
  useEffect(() => {
    if (!opensOnResult) return;
    // After this render: the run the builder just restarted is the one that gets scored.
    const timer = window.setTimeout(() => void finish(), 0);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [document, opensOnResult]);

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
    if (!target || target.id === resultPage?.id) {
      void finish();
      return;
    }
    setPageId(target.id);
    setRun((current) => enterPage(document, current, target.id));
    void record({ type: "page.enter", page_id: target.id });
  };

  // A page with `next` rules: in a recorded run the server picks what follows.
  const serverPicks = remote && Boolean(page?.next?.length);
  const localNext = (from: LiveBlockPage) => nextPage(document, from, remote ? undefined : context);

  /** Show the page the server moved to (an event's `goto`, a `next` rule), or the result at the end. */
  const follow = (effects: Record<string, unknown>) => {
    if (effects.ended) {
      void finish();
      return;
    }
    if (typeof effects.page === "string" && document.pages.some((candidate) => candidate.id === effects.page)) setPageId(effects.page);
  };

  const askNext = async () => {
    if (!page) return;
    const from = page;
    setBusy(true);
    const effects = await act({ type: "page.next" });
    setBusy(false);
    // Not recorded (offline, network): move on locally so the learner is never stuck on a page.
    if (effects) follow(effects);
    else go(nextPage(document, from, context));
  };

  const advance = () => {
    if (!page) return;
    if (serverPicks) void askNext();
    else go(localNext(page));
  };

  const goTo = (target: string) => {
    if (!page) return;
    if (target) go(document.pages.find((candidate) => candidate.id === target) ?? null);
    else advance();
  };

  const decide = (block: LiveBlock, key: string, option: DecisionOption, navigate = false) => {
    if (run.choices[key] || !page) return;
    const ask = navigate && !option.next_page && serverPicks;
    const target = option.next_page
      ? document.pages.find((candidate) => candidate.id === option.next_page) ?? null
      : localNext(page);
    setRun((current) => {
      const applied = applyEffects(specs, current, option.effects);
      return { ...applied, choices: { ...applied.choices, [key]: option.id } };
    });
    void record({
      type: "choice.select",
      block_id: block.id,
      decision: key,
      choice_id: option.id,
      next_page: navigate && !ask ? target?.id : undefined,
    });
    if (ask) void askNext();
    else if (navigate) go(target);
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

  const surface: KitRuntime["surface"] = async (_block, request) => {
    if (result || !page) return { refused: "ended" };
    if (request.type === "finish") {
      void finish();
      return;
    }
    if (request.type === "next") {
      advance();
      return;
    }
    if (request.type === "go") {
      const target = document.pages.find((candidate) => candidate.id === request.page);
      if (!target) return { refused: "unknown page" };
      go(target);
      return;
    }
    // Characters and hand-ins are answered by the surface block itself (`kit.ai`).
    if (request.type !== "emit") return { refused: "unsupported" };
    const payload = request.payload && typeof request.payload === "object" && !Array.isArray(request.payload) ? (request.payload as Record<string, unknown>) : {};
    if (!remote) {
      // A draft shown with nobody to play it: constant effects and `goto` only. Formulas, metrics and
      // payload checks need the engine.
      const event = (document.events ?? []).find((candidate) => candidate.name === request.name) as
        | (LiveEventSpec & { effects?: Effect[] })
        | undefined;
      if (!event) return { refused: `unknown event "${request.name}"` };
      const fired = run.fired[event.name] ?? 0;
      if ((event.once && fired) || (event.max != null && fired >= event.max)) return { refused: `event "${event.name}" already reached its limit` };
      const applied = applyEffects(specs, run, event.effects, payload);
      const after = { ...applied, fired: { ...applied.fired, [event.name]: fired + 1 } };
      setRun(after);
      if (event.goto) goTo(event.goto);
      return { server: after };
    }
    const effects = await act({ type: "event", name: request.name, payload });
    if (!effects) return { refused: "unavailable" };
    follow(effects);
    return {
      server: (effects.state as ServerRunState | undefined) ?? null,
      refused: typeof effects.refused === "string" ? effects.refused : undefined,
    };
  };

  // ----- live AI: the characters the learner writes to and the answers they hand in
  const studioTalk = studio?.talk;
  const aiSpec = document.ai ?? null;
  const talk: KitAi["talk"] = async (persona, text, options) => {
    const from = page?.id ?? null;
    const moved = (effects: Record<string, unknown> | null | undefined) =>
      typeof effects?.page === "string" && effects.page !== from && document.pages.some((candidate) => candidate.id === effects.page) ? effects.page : null;
    if (offline) {
      // The builder's preview: the admin asks the real model for the draft, then the turn joins the
      // run the builder replays (so its signals move the variables the next blocks read).
      if (!studioTalk || !studioPlay) throw new LabAiError("ai_unavailable", "المحادثة الحية تعمل عند تشغيل المعمل من رابط المعاينة.");
      const talked = await studioTalk(persona, text, studioLog.current);
      if (!talked?.reply) throw new LabAiError("ai_unavailable", talked?.note || "تعذّر الرد الآن. حاول مرة أخرى.");
      const effects = await act({ type: "ai.turn", persona, text, reply: talked.reply, signals: talked.signals_asked ?? [] });
      const state = effects?.state as ServerRunState | undefined;
      return {
        reply: talked.reply,
        signals: (talked.signals_asked ?? []).map((signal) => signal.event),
        mode: talked.mode === "scripted" ? "scripted" : "live",
        turns: state?.ai?.[persona]?.turns ?? 0,
        maxTurns: aiSpec?.personas.find((item) => item.persona === persona)?.max_turns ?? 0,
        moved: moved(effects),
        ended: effects?.ended === true,
      };
    }
    const mine = ++sent.current;
    const turn = await session.talk(persona, text, options);
    if (mine === sent.current) adopt(turn.effects);
    return {
      reply: turn.reply,
      signals: turn.signals,
      mode: turn.mode,
      turns: turn.turns,
      maxTurns: turn.max_turns,
      moved: moved(turn.effects),
      ended: turn.effects?.ended === true,
    };
  };
  const aiHistory: KitAi["history"] = async (persona) => {
    if (!offline) return session.aiHistory(persona);
    const spec = aiSpec?.personas.find((item) => item.persona === persona);
    if (!spec) return null;
    const turns = studioLog.current.filter((action): action is Extract<LabAction, { type: "ai.turn" }> => action.type === "ai.turn" && action.persona === persona);
    return {
      persona,
      mode: "live",
      opening: spec.opening ?? null,
      messages: turns.flatMap((turn): LabAiHistory["messages"] => [{ who: "learner", text: turn.text }, { who: "character", text: turn.reply }]),
      turns: turns.length,
      max_turns: spec.max_turns,
    };
  };
  const handIn: KitAi["submit"] = async (key, value) => {
    const effects = await act({ type: "submit", key, value });
    if (!effects) return { ok: false, refused: "unavailable" };
    return typeof effects.refused === "string" ? { ok: false, refused: effects.refused } : { ok: true };
  };
  const ai: KitAi = {
    spec: aiSpec,
    mode: offline ? (studioTalk && studioPlay ? "live" : null) : session.session?.ai_mode ?? null,
    available: remote && (!offline || Boolean(studioTalk)),
    talk,
    history: aiHistory,
    submit: handIn,
    proceed: (answer) => follow({ page: answer.moved ?? undefined, ended: answer.ended }),
  };

  if (!document.pages.length) {
    return (
      <LabPanel title="هذا المختبر فارغ">
        <p className="m-0 text-sm leading-7 text-fg-muted">لم تُضف صفحات بعد في ورشة العمل.</p>
      </LabPanel>
    );
  }

  const renderBlock = (block: LiveBlock) => (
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
          const ask = !form.props.next_page && serverPicks;
          const target = form.props.next_page
            ? document.pages.find((candidate) => candidate.id === String(form.props.next_page)) ?? null
            : localNext(page);
          setRun((current) => applyEffects(specs, { ...current, fields: values }, form.props.effects as Effect[] | undefined));
          void record({ type: "form.submit", phase_id: page.id, block_id: form.id, values, next_page: ask ? undefined : target?.id });
          if (ask) void askNext();
          else go(target);
        }}
        onChoose={(choice, choiceId) => {
          const option = ((choice.props.options ?? []) as DecisionOption[]).find((candidate) => candidate.id === choiceId);
          if (option) decide(choice, choice.id, option, true);
        }}
        onFinish={() => void finish()}
      />
  );
  // Lists that follow each other (goals, then constraints) sit side by side on a wide screen.
  const renderBlocks = (blocks: LiveBlock[]) => {
    const shown = blocks.filter(visibleBlock);
    const out: ReactNode[] = [];
    for (let index = 0; index < shown.length; index += 1) {
      const block = shown[index];
      if (block.type !== "checklist" || shown[index + 1]?.type !== "checklist") {
        out.push(renderBlock(block));
        continue;
      }
      const row = [block];
      while (shown[index + 1]?.type === "checklist") row.push(shown[(index += 1)]);
      out.push(
        <div key={`${block.id}:row`} className="grid gap-4 lg:grid-cols-2">
          {row.map(renderBlock)}
        </div>,
      );
    }
    return out;
  };

  // Kept apart from `kit`: its handlers reach refs, and this one runs while rendering.
  const text = makeText(context, locale);
  const kit: KitRuntime = {
    state: { ...shownRun, fields: values },
    specs,
    context,
    locale,
    text,
    visible: makeVisible(context),
    decide,
    submitTask,
    emit,
    surface,
    page: page?.id ?? null,
    result: finished,
    assetsBase: runtime.assets_base ?? null,
    runKey: session.session?.session_id ?? null,
    goTo,
    personas: document.personas ?? [],
    ai,
    renderBlocks,
  };
  const shown = page ? walk(page.blocks, visibleBlock) : [];
  const gated = shown.some(
    (block) =>
      NAVIGATING.has(block.type) ||
      // A hand-in or a conversation that names what follows it is the way forward.
      (block.type === "hand_in" && Boolean(block.props.next_page)) ||
      (block.type === "ai_chat" && Boolean(block.props.done_page || block.props.done_label)),
  );
  // A surface with scope "page" is the whole stage: it moves on by itself (lab.next / lab.finish).
  const stage = page ? page.blocks.filter(visibleBlock).find(isPageSurface) : undefined;
  const last = page ? !serverPicks && !localNext(page) : false;

  return (
    <KitProvider value={kit}>
      <LabShell
        lab={lab}
        step={step}
        // The result always keeps a way back to the labs, whatever frame the app asked for.
        chrome={result && document.chrome === "none" ? "minimal" : document.chrome ?? "full"}
      >
        {session.refusal ? (
          <AiStartRefused refusal={session.refusal} message={session.error} slug={runtime.card.slug} />
        ) : session.error ? (
          <div role="alert" className="rounded-panel border border-pink/50 bg-pink/10 p-4 text-sm leading-7 text-fg">
            {session.error}
          </div>
        ) : null}

        {result ? (
          <LabScorecard lab={lab} result={result} onRetry={retry} standard={!resultPage || document.result?.standard !== false}>
            {resultPage ? (
              <div className="flex flex-col gap-6">
                {resultPage.title ? <h2 className="m-0 text-xl leading-8 font-bold">{text(resultPage.title)}</h2> : null}
                {renderBlocks(resultPage.blocks)}
              </div>
            ) : null}
          </LabScorecard>
        ) : page && stage ? (
          <SurfaceBlock key={stage.id} block={stage} />
        ) : page ? (
          <div className="flex flex-col gap-6">
            {page.title ? <h2 className="m-0 text-xl leading-8 font-bold">{text(page.title)}</h2> : null}
            {page.id === firstPage?.id && document.intro ? <p className="m-0 text-sm leading-7 text-fg-muted">{text(document.intro)}</p> : null}
            {renderBlocks(page.blocks)}

            {!gated && !result ? (
              <div className="flex justify-end">
                <Button size="lg" onClick={() => (last ? void finish() : advance())} disabled={busy}>
                  {!last ? "متابعة" : busy ? "جارٍ التقييم…" : "اعرض تقييمي"}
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
    case "checklist":
      return <BriefListBlock block={block} />;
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
    case "surface":
      return <SurfaceBlock block={block} />;
    case "ai_chat":
      return <AiChatBlock block={block} />;
    case "hand_in":
      return <HandInBlock block={block} />;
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
  const inline = (line: string) => line.split(/\*\*(.+?)\*\*/g).map((chunk, index) => (index % 2 ? <strong key={index}>{chunk}</strong> : chunk));
  const BULLET = /^\s*[-*•]\s+/;
  return (
    <div className="flex flex-col gap-3 text-sm leading-7">
      {paragraphs.flatMap((part, index) => {
        // Lines that start with "-" become one list; the lines around them stay a paragraph.
        const groups: { list: boolean; lines: string[] }[] = [];
        for (const line of part.split("\n").filter((candidate) => candidate.trim())) {
          const list = BULLET.test(line);
          const last = groups.at(-1);
          if (last && last.list === list) last.lines.push(line);
          else groups.push({ list, lines: [line] });
        }
        return groups.map((group, groupIndex) =>
          group.list ? (
            <ul key={`${index}:${groupIndex}`} className="m-0 flex list-none flex-col gap-1.5 p-0">
              {group.lines.map((line, lineIndex) => (
                <li key={lineIndex} className="flex items-start gap-2.5">
                  <span aria-hidden className="mt-[0.7rem] size-1.5 shrink-0 rounded-full bg-accent" />
                  <span className="min-w-0">{inline(line.replace(BULLET, ""))}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p key={`${index}:${groupIndex}`} className="m-0">
              {group.lines.map((line, lineIndex) => (
                <span key={lineIndex}>
                  {lineIndex ? <br /> : null}
                  {inline(line)}
                </span>
              ))}
            </p>
          ),
        );
      })}
    </div>
  );
}
