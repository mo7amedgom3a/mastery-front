"use client";

import { AlertTriangle, Clock, Search, TrendingDown, TrendingUp } from "lucide-react";
import { useEffect, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";

import type { LabCondition, LiveBlock } from "../../../api";
import { formatVar } from "../../../model/blocks-state";
import { TONE_CLASS, useKit } from "./runtime";

// Fixed categorical order; a series' `color` names a slot, otherwise it takes the next one.
const SLOTS = ["purple", "teal", "coral", "sky", "pink", "yellow"] as const;
const slotVar = (index: number) => `var(--chart-${(index % SLOTS.length) + 1})`;
const HEIGHT = { sm: 180, md: 260, lg: 360 } as const;
/** Room above the top tick so markers on the maximum are not clipped. */
const PLOT_MARGIN = { top: 12, right: 4, bottom: 0, left: 4 };
const AXIS = { fontSize: 11, fill: "var(--text-muted)" };

type Series = { id: string; label?: string; color?: string; data?: number[]; source?: string };

function seriesColor(series: Series, index: number): string {
  const slot = series.color ? SLOTS.indexOf(series.color as (typeof SLOTS)[number]) : -1;
  return slotVar(slot >= 0 ? slot : index);
}

function numberFormat(format: string, unit?: string) {
  return (value: unknown) => {
    const number = Number(value);
    if (!Number.isFinite(number)) return String(value ?? "");
    const text = Math.abs(number) >= 10_000
      ? new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(number)
      : number.toLocaleString("en-US", { maximumFractionDigits: 1 });
    if (format === "percent") return `${text}%`;
    if (format === "currency") return `${text} ${unit || "ر.س"}`;
    return unit ? `${text} ${unit}` : text;
  };
}

export function ChartBlock({ block }: { block: LiveBlock }) {
  const kit = useKit();
  const props = block.props;
  const kind = String(props.kind ?? "line");
  const series = ((props.series as Series[] | undefined) ?? []).slice(0, SLOTS.length);
  // `result.dimensions` (result page): one value per scored dimension, named by the dimension.
  const dimensions = series.some((item) => item.source === "result.dimensions") ? kit.result?.dimensions ?? [] : [];
  const values = series.map((item) => {
    if (item.source === "result.dimensions") return dimensions.map((dimension) => Number(dimension.score));
    if (item.source?.startsWith("var:")) {
      return (kit.state.history[item.source.slice(4)] ?? []).map((value) => Number(value));
    }
    if (item.source?.startsWith("metric:")) {
      // A step where the formula gave no number is a gap in the line.
      return (kit.state.metricHistory[item.source.slice(7)] ?? []).map((value) => (value == null ? Number.NaN : Number(value)));
    }
    return (item.data ?? []).map(Number);
  });
  const length = Math.max(0, ...values.map((list) => list.length));
  const given = (props.x_labels as string[] | undefined) ?? [];
  const labels = given.length || !dimensions.length ? given : dimensions.map((dimension) => dimension.label);
  const live = series.some((item) => item.source?.startsWith("var:") || item.source?.startsWith("metric:"));
  const rows = Array.from({ length }, (_, index) => ({
    x: labels[index] ?? (live ? (index === 0 ? "البداية" : `خطوة ${index}`) : String(index + 1)),
    ...Object.fromEntries(series.map((item, s) => [item.id, Number.isFinite(values[s][index]) ? values[s][index] : null])),
  }));
  const format = numberFormat(String(props.format ?? "number"), props.unit as string | undefined);
  const height = HEIGHT[(props.height as keyof typeof HEIGHT) ?? "md"] ?? HEIGHT.md;
  const legend = series.length >= 2 && props.show_legend !== false;
  const reference = props.reference as { value?: number; label?: string } | undefined;
  const title = kit.text(props.title);
  const tooltip = (
    <Tooltip
      formatter={(value) => format(value)}
      contentStyle={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 8, color: "var(--text)", fontSize: 12 }}
      labelStyle={{ color: "var(--text-muted)" }}
      cursor={{ stroke: "var(--line)", fill: "color-mix(in oklab, var(--text) 6%, transparent)" }}
    />
  );
  const axes = (
    <>
      <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="0" />
      <XAxis dataKey="x" tick={AXIS} tickLine={false} axisLine={{ stroke: "var(--line)" }} reversed />
      <YAxis tick={AXIS} tickLine={false} axisLine={false} width={56} tickFormatter={format} orientation="right" />
      {reference?.value != null ? (
        <ReferenceLine y={reference.value} stroke="var(--text-muted)" strokeDasharray="4 4" label={{ value: reference.label ?? "", fill: "var(--text-muted)", fontSize: 11, position: "insideTopLeft" }} />
      ) : null}
      {tooltip}
      {legend ? <Legend wrapperStyle={{ fontSize: 12, color: "var(--text)" }} /> : null}
    </>
  );

  let chart: React.ReactElement;
  if (kind === "pie" || kind === "donut") {
    const first = values[0] ?? [];
    const slices = first.map((value, index) => ({ name: labels[index] ?? String(index + 1), value }));
    chart = (
      <PieChart>
        <Pie data={slices} dataKey="value" nameKey="name" innerRadius={kind === "donut" ? "55%" : 0} outerRadius="85%" stroke="var(--surface)" strokeWidth={2} isAnimationActive={false}>
          {slices.map((slice, index) => <Cell key={slice.name} fill={slotVar(index)} />)}
        </Pie>
        {tooltip}
        <Legend wrapperStyle={{ fontSize: 12, color: "var(--text)" }} />
      </PieChart>
    );
  } else if (kind === "funnel") {
    const first = values[0] ?? [];
    const steps = first.map((value, index) => ({ x: labels[index] ?? String(index + 1), value }));
    chart = (
      <BarChart data={steps} layout="vertical" margin={{ left: 8, right: 8 }}>
        <XAxis type="number" hide />
        <YAxis type="category" dataKey="x" tick={AXIS} tickLine={false} axisLine={false} width={110} orientation="right" />
        {tooltip}
        <Bar dataKey="value" name={series[0]?.label} fill={seriesColor(series[0] ?? { id: "" }, 0)} radius={4} barSize={22} isAnimationActive={false} />
      </BarChart>
    );
  } else if (kind === "bar" || kind === "stacked_bar") {
    chart = (
      <BarChart data={rows} barGap={2} margin={PLOT_MARGIN}>
        {axes}
        {series.map((item, index) => (
          <Bar key={item.id} dataKey={item.id} name={item.label} fill={seriesColor(item, index)} stackId={kind === "stacked_bar" ? "s" : undefined}
               radius={kind === "stacked_bar" && index < series.length - 1 ? 0 : [4, 4, 0, 0]} stroke="var(--surface)" strokeWidth={kind === "stacked_bar" ? 2 : 0} isAnimationActive={false} />
        ))}
      </BarChart>
    );
  } else if (kind === "area") {
    chart = (
      <AreaChart data={rows} margin={PLOT_MARGIN}>
        {axes}
        {series.map((item, index) => (
          <Area key={item.id} type="monotone" dataKey={item.id} name={item.label} stroke={seriesColor(item, index)} fill={seriesColor(item, index)} fillOpacity={0.15} strokeWidth={2} dot={rows.length === 1 ? { r: 4, strokeWidth: 2, stroke: "var(--surface)", fill: seriesColor(item, index) } : false} isAnimationActive={false} />
        ))}
      </AreaChart>
    );
  } else {
    chart = (
      <LineChart data={rows} margin={PLOT_MARGIN}>
        {axes}
        {series.map((item, index) => (
          <Line key={item.id} type="monotone" dataKey={item.id} name={item.label} stroke={seriesColor(item, index)} strokeWidth={2} dot={{ r: 4, strokeWidth: 2, stroke: "var(--surface)", fill: seriesColor(item, index) }} activeDot={{ r: 5 }} isAnimationActive={false} />
        ))}
      </LineChart>
    );
  }

  return (
    <figure className="m-0 rounded-panel border border-line bg-surface p-4 text-fg">
      {title ? <figcaption className="text-sm font-semibold">{title}</figcaption> : null}
      {props.subtitle ? <p className="m-0 mt-0.5 text-xs text-fg-muted">{kit.text(props.subtitle)}</p> : null}
      <div className="mt-3" style={{ height }} dir="ltr">
        {length ? (
          <ResponsiveContainer width="100%" height="100%" minWidth={0} initialDimension={{ width: 320, height }}>{chart}</ResponsiveContainer>
        ) : (
          <p className="m-0 grid h-full place-items-center text-sm text-fg-muted">لا توجد بيانات بعد.</p>
        )}
      </div>
      <details className="mt-2 text-xs text-fg-muted">
        <summary className="cursor-pointer">عرض البيانات كجدول</summary>
        <table className="mt-2 w-full border-collapse">
          <thead>
            <tr>
              <th className="border-b border-line p-1 text-start">—</th>
              {series.map((item) => <th key={item.id} className="border-b border-line p-1 text-start">{item.label}</th>)}
            </tr>
          </thead>
          <tbody>
            {(kind === "pie" || kind === "donut" || kind === "funnel" ? (values[0] ?? []).map((_, i) => ({ x: labels[i] ?? String(i + 1), i })) : rows.map((row, i) => ({ x: row.x, i }))).map(({ x, i }) => (
              <tr key={i}>
                <td className="border-b border-line p-1">{x}</td>
                {series.map((item, s) => <td key={item.id} className="border-b border-line p-1 tabular-nums">{format(values[s][i])}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

function Sparkline({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const points = values.map((value, index) => `${(index / (values.length - 1)) * 100},${28 - ((value - min) / span) * 24 - 2}`).join(" ");
  return (
    <svg viewBox="0 0 100 30" preserveAspectRatio="none" className="h-7 w-full" aria-hidden>
      <polyline points={points} fill="none" stroke="var(--chart-1)" strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  );
}

export function StatsBlock({ block }: { block: LiveBlock }) {
  const kit = useKit();
  const items = ((block.props.items as Record<string, unknown>[] | undefined) ?? []).filter((item) => kit.visible(item.visible_when as LabCondition[] | undefined));
  const columns = Number(block.props.columns ?? 3);
  return (
    // Sized by its own width, not the viewport: the same block sits in a full row or a narrow column.
    <div className="@container">
      <div className={cn("grid gap-3 @sm:grid-cols-2", columns >= 4 ? "@3xl:grid-cols-4" : columns === 3 ? "@2xl:grid-cols-3" : "")}>
        {items.map((item) => {
          const variable = item.var ? String(item.var) : "";
          const history = variable ? (kit.state.history[variable] ?? []).map(Number) : [];
          const last = history.at(-1);
          const before = history.length > 1 ? history.at(-2) : undefined;
          const delta = kit.text(item.delta) || (last != null && before != null && last !== before
            ? `${last > before ? "▲" : "▼"} ${formatVar(kit.specs.find((spec) => spec.id === variable), Math.abs(last - before))}`
            : "");
          const up = last != null && before != null ? last > before : null;
          return (
            <div key={String(item.id)} className={cn("rounded-panel border p-4 text-fg", TONE_CLASS[String(item.tone ?? "neutral")] ?? TONE_CLASS.neutral)}>
              <span className="block text-xs text-fg-muted">{kit.text(item.label)}</span>
              <strong className="mt-1 block truncate text-[clamp(1.15rem,2vw,1.5rem)] leading-9 tabular-nums whitespace-nowrap" title={kit.text(item.value)}>{kit.text(item.value)}</strong>
              {delta ? (
                <span className="mt-1 flex items-center gap-1 text-xs text-fg-muted">
                  {up === true ? <TrendingUp aria-hidden className="size-3.5" /> : up === false ? <TrendingDown aria-hidden className="size-3.5" /> : null}
                  {delta}
                </span>
              ) : null}
              {kit.text(item.hint) ? <span className="mt-1 block text-xs text-fg-muted">{kit.text(item.hint)}</span> : null}
              {history.length > 1 ? <Sparkline values={history} /> : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}

type Column = { key: string; label: string; kind?: string };

function cell(value: unknown, kind: string | undefined, currency: string): React.ReactNode {
  if (value == null || value === "") return "—";
  if (kind === "money") return <span className="tabular-nums">{Number(value).toLocaleString("en-US", { maximumFractionDigits: 2 })} {currency}</span>;
  if (kind === "number") return <span className="tabular-nums">{Number(value).toLocaleString("en-US")}</span>;
  if (kind === "percent") return <span className="tabular-nums">{String(value)}%</span>;
  if (kind === "badge") return <span className="rounded-full border border-line px-2 py-0.5 text-xs">{String(value)}</span>;
  return String(value);
}

export function DataTableBlock({ block }: { block: LiveBlock }) {
  const kit = useKit();
  const props = block.props;
  const columns = (props.columns as Column[] | undefined) ?? [];
  const rows = (props.rows as Record<string, unknown>[] | undefined) ?? [];
  const mode = String(props.select ?? "none");
  const submitted = kit.state.tasks[block.id]?.rows;
  const [picked, setPicked] = useState<string[]>(submitted ?? []);
  const [query, setQuery] = useState("");
  const currency = String(props.currency ?? "ر.س").replace("SAR", "ر.س");
  const filtered = query.trim()
    ? rows.filter((row) => columns.some((column) => String(row[column.key] ?? "").includes(query.trim())))
    : rows;
  const toggle = (id: string) =>
    setPicked((current) => (mode === "single" ? [id] : current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  const task = mode === "single" || mode === "multi";
  return (
    <section className="rounded-panel border border-line bg-surface p-4 text-fg">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <strong className="text-sm">{kit.text(props.title)}</strong>
        {props.searchable ? (
          <label className="flex items-center gap-2 rounded-photo border border-line px-2 py-1 text-sm">
            <Search aria-hidden className="size-4 text-fg-muted" />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="بحث" className="w-36 border-0 bg-transparent text-fg outline-none" />
          </label>
        ) : null}
      </div>
      {task && kit.text(props.prompt) ? <p className="m-0 mb-3 text-sm leading-7 text-fg-muted">{kit.text(props.prompt)}</p> : null}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr>
              {task ? <th className="w-10 border-b border-line p-2" aria-label="تحديد" /> : null}
              {columns.map((column) => <th key={column.key} className="border-b border-line p-2 text-start font-semibold whitespace-nowrap">{column.label}</th>)}
            </tr>
          </thead>
          <tbody>
            {filtered.map((row) => {
              const id = String(row.id ?? "");
              const checked = picked.includes(id);
              return (
                <tr key={id} className={cn(checked ? "bg-accent/10" : "", task && !submitted ? "cursor-pointer hover:bg-[color-mix(in_oklab,var(--text)_6%,transparent)]" : "")} onClick={task && !submitted ? () => toggle(id) : undefined}>
                  {task ? (
                    <td className="border-b border-line p-2">
                      <input type={mode === "single" ? "radio" : "checkbox"} checked={checked} disabled={Boolean(submitted)} onChange={() => toggle(id)} onClick={(event) => event.stopPropagation()} aria-label={`تحديد ${id}`} />
                    </td>
                  ) : null}
                  {columns.map((column) => <td key={column.key} className="border-b border-line p-2 whitespace-nowrap">{cell(row[column.key], column.kind, currency)}</td>)}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {task ? (
        <div className="mt-3 flex items-center justify-between gap-2">
          <span className="text-xs text-fg-muted">{submitted ? "تم تسجيل اختيارك." : `المحدد: ${picked.length}`}</span>
          {!submitted ? <Button size="sm" onClick={() => kit.submitTask(block, { rows: picked })} disabled={!picked.length && mode === "single"}>اعتمد التحديد</Button> : null}
        </div>
      ) : null}
    </section>
  );
}

type Stage = { id: string; label: string; tone?: string };
type Card = { id: string; title: string; subtitle?: string; value?: string; owner?: string; tags?: string[]; stage: string; details?: string };

export function BoardBlock({ block }: { block: LiveBlock }) {
  const kit = useKit();
  const props = block.props;
  const stages = (props.stages as Stage[] | undefined) ?? [];
  const cards = (props.cards as Card[] | undefined) ?? [];
  const sorting = props.mode === "sort";
  const submitted = kit.state.tasks[block.id]?.placement;
  const [placement, setPlacement] = useState<Record<string, string>>(() => submitted ?? Object.fromEntries(cards.map((card) => [card.id, card.stage])));
  const [open, setOpen] = useState<string | null>(null);
  const stageOf = (card: Card) => (submitted ?? placement)[card.id] ?? card.stage;
  return (
    <section className="rounded-panel border border-line bg-surface p-4 text-fg">
      <strong className="text-sm">{kit.text(props.title)}</strong>
      {sorting && kit.text(props.prompt) ? <p className="m-0 mt-1 text-sm leading-7 text-fg-muted">{kit.text(props.prompt)}</p> : null}
      <div className="mt-3 grid gap-3 overflow-x-auto pb-1" style={{ gridTemplateColumns: `repeat(${Math.max(1, stages.length)}, minmax(200px, 1fr))` }}>
        {stages.map((stage) => (
          <div key={stage.id} className={cn("flex min-h-24 flex-col gap-2 rounded-panel border p-2", TONE_CLASS[stage.tone ?? "neutral"] ?? TONE_CLASS.neutral)}>
            <span className="flex items-center justify-between px-1 text-xs font-semibold">
              {stage.label}
              <span className="text-fg-muted">{cards.filter((card) => stageOf(card) === stage.id).length}</span>
            </span>
            {cards.filter((card) => stageOf(card) === stage.id).map((card) => (
              <article key={card.id} className="rounded-photo border border-line bg-surface p-3 text-sm leading-6 shadow-sm">
                <button type="button" onClick={() => setOpen(open === card.id ? null : card.id)} className="w-full border-0 bg-transparent p-0 text-start text-fg" aria-expanded={open === card.id}>
                  <strong className="block">{card.title}</strong>
                  {card.subtitle ? <span className="block text-xs text-fg-muted">{card.subtitle}</span> : null}
                  <span className="mt-1 flex flex-wrap items-center gap-1 text-xs text-fg-muted">
                    {card.value ? <span className="tabular-nums">{card.value}</span> : null}
                    {card.owner ? <span>· {card.owner}</span> : null}
                    {(card.tags ?? []).map((tag) => <span key={tag} className="rounded-full bg-[color-mix(in_oklab,var(--text)_6%,transparent)] px-1.5">{tag}</span>)}
                  </span>
                </button>
                {open === card.id && card.details ? <p className="m-0 mt-2 text-xs leading-6 text-fg-muted">{card.details}</p> : null}
                {sorting && !submitted ? (
                  <select
                    value={placement[card.id] ?? card.stage}
                    onChange={(event) => setPlacement((current) => ({ ...current, [card.id]: event.target.value }))}
                    aria-label={`مرحلة ${card.title}`}
                    className="mt-2 w-full rounded-photo border border-line bg-surface p-1 text-xs text-fg"
                  >
                    {stages.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
                  </select>
                ) : null}
              </article>
            ))}
          </div>
        ))}
      </div>
      {sorting ? (
        <div className="mt-3 flex items-center justify-between gap-2">
          <span className="text-xs text-fg-muted">{submitted ? "تم تسجيل الترتيب." : "انقل كل بطاقة إلى مرحلتها ثم اعتمد."}</span>
          {!submitted ? <Button size="sm" onClick={() => kit.submitTask(block, { placement })}>اعتمد الترتيب</Button> : null}
        </div>
      ) : null}
    </section>
  );
}

export function TimelineBlock({ block }: { block: LiveBlock }) {
  const kit = useKit();
  const style = String(block.props.style ?? "timeline");
  const items = ((block.props.items as Record<string, unknown>[] | undefined) ?? []).filter((item) => kit.visible(item.visible_when as LabCondition[] | undefined));
  return (
    <section className="rounded-panel border border-line bg-surface p-4 text-fg">
      {kit.text(block.props.title) ? <strong className="text-sm">{kit.text(block.props.title)}</strong> : null}
      <ol className={cn("m-0 mt-3 flex list-none flex-col p-0", style === "timeline" ? "gap-4 border-s border-line ps-4" : "gap-2")} aria-live="polite">
        {items.map((item) => (
          <li key={String(item.id)} className={cn("relative text-sm leading-6", style !== "timeline" ? cn("rounded-photo border p-3", TONE_CLASS[String(item.tone ?? "neutral")]) : "")}>
            {style === "timeline" ? <span aria-hidden className="absolute -start-[21px] top-2 size-2.5 rounded-full border-2 border-surface bg-accent" /> : null}
            <span className="flex items-center gap-2 text-xs text-fg-muted">
              {style === "alerts" ? <AlertTriangle aria-hidden className="size-3.5" /> : null}
              {kit.text(item.at)}
              {item.source ? <span>· {kit.text(item.source)}</span> : null}
            </span>
            <strong className="block">{kit.text(item.title)}</strong>
            {item.text ? <p className="m-0 text-fg-muted">{kit.text(item.text)}</p> : null}
          </li>
        ))}
      </ol>
    </section>
  );
}

export function CountdownBlock({ block }: { block: LiveBlock }) {
  const kit = useKit();
  const total = Math.max(1, Number(block.props.seconds ?? 300));
  const [left, setLeft] = useState(total);
  const expire = String(block.props.expire_page ?? "");
  useEffect(() => {
    const timer = setInterval(() => setLeft((value) => Math.max(0, value - 1)), 1000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (left === 0 && expire) kit.goTo(expire);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left === 0]);
  const minutes = String(Math.floor(left / 60)).padStart(2, "0");
  const seconds = String(left % 60).padStart(2, "0");
  return (
    <div role="timer" aria-live="off" className={cn("flex items-center gap-3 rounded-panel border p-3 text-fg", TONE_CLASS[String(block.props.tone ?? "warning")] ?? TONE_CLASS.warning)}>
      <Clock aria-hidden className="size-5" />
      <span className="flex-1 text-sm">{kit.text(block.props.label) || "الوقت المتبقي"}</span>
      <strong className="text-xl tabular-nums" dir="ltr">{minutes}:{seconds}</strong>
      <span className="h-1.5 w-24 overflow-hidden rounded-full bg-[color-mix(in_oklab,var(--text)_6%,transparent)]" aria-hidden>
        <span className="block h-full bg-accent transition-[width]" style={{ width: `${(left / total) * 100}%` }} />
      </span>
    </div>
  );
}

