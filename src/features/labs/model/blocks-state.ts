/**
 * Live state of a `blocks` run: variables, effects, decision points and placeholders.
 *
 * Mirror of `newwebsitebackend/app/modules/labs/domain/engines/blocks/state.py`. The server applies
 * the same rules in `apply_action` and its result is the one that is scored; the storefront runs
 * them only so the learner sees numbers, charts and documents react immediately.
 *
 * The mirror covers the first contract only (constant and payload effects). What came later is the
 * server's alone: formulas (`expr`), conditional effects (`when`), list variables, events, metrics
 * and `next` rules. Every action answer carries the state the server holds, and `reconcile` adopts
 * it, so those show a moment after the action instead of being computed twice.
 */
import type { LabCondition } from "../api/contract";
import { evaluateConditions } from "./conditions";

export type VariableSpec = {
  id: string;
  label: { ar: string; en?: string | null };
  kind?: "number" | "text" | "flag" | "list";
  initial?: number | string | boolean | (number | string | boolean)[];
  min?: number | null;
  max?: number | null;
  format?: "number" | "currency" | "percent" | "duration";
  unit?: string | null;
};

export type Effect = { var: string; op?: string; value?: unknown; from?: string; expr?: string; when?: LabCondition[] };
export type VarValue = number | string | boolean | (number | string | boolean)[];
export type Vars = Record<string, VarValue>;
export type History = Record<string, VarValue[]>;

export const HISTORY_CAP = 60;
export const DECISION_SEPARATOR = "__";

export type DecisionOption = {
  id: string;
  label?: unknown;
  next_page?: string;
  effects?: Effect[];
  goto?: string;
  reply?: string;
  text?: string;
  note?: string;
};

export type RunState = {
  vars: Vars;
  history: History;
  fields: Record<string, unknown>;
  choices: Record<string, string>;
  tasks: Record<string, { rows?: string[]; placement?: Record<string, string>; cells?: Record<string, string | number> }>;
  events: Record<string, Record<string, number>>;
  /** Computed by the server after every action (`metric.<id>`). */
  metrics: Record<string, number | string | boolean | null>;
  /** Times each declared event counted (`event.<name>`). */
  fired: Record<string, number>;
  /** Each metric over the run, one point per step (the server's; charts with `metric:<id>`). */
  metricHistory: Record<string, (number | null)[]>;
  entered: string[];
  visited: string[];
  /** Messages written to each live character (`ai.<persona>.turns`). The server's count. */
  ai: Record<string, { turns: number }>;
  /** Open answers handed in (`submission.<key>.sent`). The text itself stays on the server. */
  submissions: Record<string, { sent: boolean; length: number }>;
};

/** The run state as the server reports it with every action (`effects.state`). */
export type ServerRunState = Partial<Pick<RunState, "vars" | "history" | "choices" | "tasks" | "events" | "metrics" | "fired" | "entered" | "visited" | "ai" | "submissions">> & {
  page?: string | null;
  metric_history?: RunState["metricHistory"];
};

/** Adopt what the server holds. Field values stay local: they are the learner's unsent typing. */
export function reconcile(state: RunState, server: ServerRunState | null | undefined): RunState {
  if (!server || typeof server !== "object") return state;
  const record = <T,>(value: T | undefined, fallback: T): T => (value && typeof value === "object" ? value : fallback);
  return {
    ...state,
    vars: record(server.vars, state.vars),
    history: record(server.history, state.history),
    choices: record(server.choices, state.choices),
    tasks: record(server.tasks, state.tasks),
    events: record(server.events, state.events),
    metrics: record(server.metrics, state.metrics),
    fired: record(server.fired, state.fired),
    metricHistory: record(server.metric_history, state.metricHistory),
    entered: Array.isArray(server.entered) ? server.entered : state.entered,
    visited: Array.isArray(server.visited) ? server.visited : state.visited,
    ai: record(server.ai, state.ai),
    submissions: record(server.submissions, state.submissions),
  };
}

export function decisionKey(blockId: string, itemId?: string | null): string {
  return itemId == null ? blockId : `${blockId}${DECISION_SEPARATOR}${itemId}`;
}

function asNumber(value: unknown): number | null {
  if (typeof value === "boolean") return value ? 1 : 0;
  const number = typeof value === "number" ? value : Number(value);
  return Number.isFinite(number) && !(typeof value === "string" && value.trim() === "") ? number : null;
}

function bounded(spec: VariableSpec, value: number): number {
  let out = value;
  if (spec.min != null) out = Math.max(spec.min, out);
  if (spec.max != null) out = Math.min(spec.max, out);
  return Number.isInteger(out) ? out : Math.round(out * 10_000) / 10_000;
}

export function coerce(spec: VariableSpec, value: unknown): VarValue {
  const kind = spec.kind ?? "number";
  if (kind === "number") return bounded(spec, asNumber(value) ?? 0);
  if (kind === "flag") {
    if (typeof value === "string") return ["1", "true", "yes", "on"].includes(value.trim().toLowerCase());
    return Boolean(value);
  }
  if (kind === "list") {
    return Array.isArray(value) ? value.filter((item) => ["number", "string", "boolean"].includes(typeof item)).slice(0, 200) : [];
  }
  return value == null ? "" : String(value).slice(0, 500);
}

export function initialVars(specs: VariableSpec[]): Vars {
  return Object.fromEntries(specs.map((spec) => [spec.id, coerce(spec, spec.initial ?? 0)]));
}

export function initialState(specs: VariableSpec[]): RunState {
  const vars = initialVars(specs);
  return {
    vars,
    history: Object.fromEntries(Object.entries(vars).filter(([, value]) => !Array.isArray(value)).map(([key, value]) => [key, [value]])),
    fields: {},
    choices: {},
    tasks: {},
    events: {},
    metrics: {},
    fired: {},
    metricHistory: {},
    entered: [],
    visited: [],
    ai: {},
    submissions: {},
  };
}

function readPath(context: Record<string, unknown>, path: string): unknown {
  let current: unknown = context;
  for (const part of path.split(".").filter(Boolean)) {
    if (current == null || typeof current !== "object") return undefined;
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}

export function runContext(state: RunState, payload?: Record<string, unknown>): Record<string, unknown> {
  return {
    var: state.vars,
    history: state.history,
    field: state.fields,
    choice: state.choices,
    events: state.events,
    metric: state.metrics,
    event: state.fired,
    visited: state.visited,
    ai: state.ai,
    submission: state.submissions,
    ...(payload ? { payload } : {}),
  };
}

/** Effects applied in order on a copy of the state; one history tick when any effect ran. */
export function applyEffects(
  specs: VariableSpec[],
  state: RunState,
  effects: Effect[] | undefined,
  payload?: Record<string, unknown>,
): RunState {
  if (!effects?.length || !specs.length) return state;
  const byId = new Map(specs.map((spec) => [spec.id, spec]));
  const vars: Vars = { ...state.vars };
  for (const effect of effects) {
    const spec = byId.get(effect.var);
    if (!spec) continue;
    // Formulas, conditional effects and lists are the server's: its answer brings their result.
    if (effect.expr || effect.when?.length || spec.kind === "list") continue;
    const kind = spec.kind ?? "number";
    const op = effect.op ?? (kind === "number" ? "add" : "set");
    const operand = effect.from ? readPath(runContext({ ...state, vars }, payload), effect.from) : effect.value;
    const current = vars[spec.id] ?? coerce(spec, spec.initial ?? 0);
    let next: VarValue | undefined;
    if (kind === "number") {
      const amount = asNumber(operand);
      if (amount == null && op !== "toggle") continue;
      const value = asNumber(current) ?? 0;
      const raw = ({
        set: amount ?? 0,
        add: value + (amount ?? 0),
        sub: value - (amount ?? 0),
        mul: value * (amount ?? 0),
        min: Math.min(value, amount ?? 0),
        max: Math.max(value, amount ?? 0),
        toggle: -value,
      } as Record<string, number>)[op];
      if (raw === undefined) continue;
      next = coerce(spec, raw);
    } else if (kind === "flag") {
      next = op === "toggle" ? !current : coerce(spec, operand);
    } else {
      next = op === "set" ? coerce(spec, operand) : coerce(spec, `${current}${operand ?? ""}`);
    }
    vars[spec.id] = next;
  }
  const history: History = { ...state.history };
  for (const [key, value] of Object.entries(vars)) {
    if (Array.isArray(value)) continue;
    const series = [...(history[key] ?? []), value];
    history[key] = series.length > HISTORY_CAP ? series.slice(series.length - HISTORY_CAP) : series;
  }
  return { ...state, vars, history };
}

function format(value: unknown, grouped: boolean): string {
  if (typeof value === "boolean") return value ? "نعم" : "لا";
  if (typeof value === "number") {
    if (grouped) return value.toLocaleString("en-US", { maximumFractionDigits: Number.isInteger(value) ? 0 : 2 });
    return Number.isInteger(value) ? String(value) : String(Math.round(value * 100) / 100);
  }
  return value == null ? "" : String(value);
}

const PLACEHOLDER = /\{\{\s*([\w.-]+)\s*(?::\s*(n))?\s*\}\}/g;

/** Fill `{{var.x}}`, `{{field.y}}`, `{{choice.z}}`; `{{path:n}}` adds thousands separators. */
export function renderText(text: string, context: Record<string, unknown>): string {
  if (!text || !text.includes("{{")) return text ?? "";
  return text.replace(PLACEHOLDER, (_match, path: string, n?: string) => format(readPath(context, path), Boolean(n)));
}

export function visibleWhen(conditions: LabCondition[] | undefined, context: Record<string, unknown>): boolean {
  return !conditions?.length || evaluateConditions(conditions, context);
}

/** Display a variable with its format and unit (tiles, chart axes). */
export function formatVar(spec: VariableSpec | undefined, value: unknown): string {
  if (typeof value !== "number") return format(value, false);
  const grouped = value.toLocaleString("en-US", { maximumFractionDigits: Number.isInteger(value) ? 0 : 1 });
  if (spec?.format === "percent") return `${grouped}%`;
  return spec?.unit ? `${grouped} ${spec.unit}` : grouped;
}
