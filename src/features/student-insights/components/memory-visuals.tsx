"use client";

import { useMutation } from "@tanstack/react-query";
import {
  Check,
  Clock,
  Compass,
  Flag,
  LoaderCircle,
  Pencil,
  Sparkles,
  Trash2,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react";
import { AnimatePresence, animate, motion, useInView, useReducedMotion } from "motion/react";
import { createContext, useContext, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Cell, PolarAngleAxis, RadialBar, RadialBarChart } from "recharts";

import { BidiText } from "@/components/content/bidi";
import { brandBg, type BrandColor } from "@/components/ui/brand-colors";
import { ChartContainer, kitColor, type ChartConfig } from "@/components/ui/chart";
import { editStudentMemory, studentMemoryErrorCode, type StudentMemoryItem, type StudentMemoryKind } from "@/lib/api/student-memory";
import { cn } from "@/lib/cn";
import { formatDate, formatNumber } from "@/lib/format";

import { ChartSummary } from "./panel-states";
import { RadialMap } from "./radial-map";

// ---------------------------------------------------------------------------------------------
// Shared vocabulary
// ---------------------------------------------------------------------------------------------

export const KIND_TITLES: Record<StudentMemoryKind, string> = {
  goal: "أهدافك",
  background: "خلفيتك",
  schedule: "وقتك المتاح",
  budget: "ميزانيتك",
  preference: "ما تفضّله",
  strength: "نقاط قوتك",
  difficulty: "ما تجده صعبًا",
  weakness: "ما تحتاج تقويته",
  pain_point: "التحديات التي تواجهك",
  constraint: "ما يجب مراعاته",
};
export const KIND_ORDER = Object.keys(KIND_TITLES) as StudentMemoryKind[];

/** One colour per kind, the same in the overview bars and in the kind's own card. */
export const KIND_COLORS: Record<StudentMemoryKind, BrandColor> = {
  goal: "coral",
  strength: "green",
  pain_point: "pink",
  weakness: "yellow",
  difficulty: "lilac",
  schedule: "sky",
  budget: "teal",
  preference: "purple",
  constraint: "cream",
  background: "sky",
};

/** The card each kind lives in, so an overview bar can jump to it. */
export const KIND_ANCHOR: Record<StudentMemoryKind, string> = {
  goal: "memory-goals",
  strength: "memory-strengths",
  pain_point: "memory-challenges",
  weakness: "memory-challenges",
  difficulty: "memory-challenges",
  schedule: "memory-time",
  budget: "memory-time",
  preference: "memory-portrait",
  constraint: "memory-portrait",
  background: "memory-portrait",
};

const ASSISTANTS: Record<string, string> = {
  study: "ماستري الذكي",
  advisor: "المستشار",
  learning_path: "مخطِّط المسار",
  recommendations: "الترشيحات",
};

export function learnedBy(item: StudentMemoryItem): string {
  if (item.learned_by === "person") return "أضفتها أنت";
  const assistant = (item.learned_by && ASSISTANTS[item.learned_by]) || "أحد المساعدين";
  // ل + ال → لل (للمستشار), otherwise ل joins the word (لماستري الذكي, لأحد المساعدين).
  const toAssistant = assistant.startsWith("ال") ? `ل${assistant.slice(1)}` : `ل${assistant}`;
  return item.source === "student" ? `قلتها ${toAssistant}` : `استنتجها ${assistant}`;
}

/** Who a memory came from, for the "where it came from" bar. */
function origin(item: StudentMemoryItem): string {
  if (item.learned_by === "person") return "person";
  return item.learned_by && ASSISTANTS[item.learned_by] ? item.learned_by : "other";
}
const ORIGINS: { key: string; label: string; color: BrandColor }[] = [
  { key: "person", label: "أنت", color: "coral" },
  { key: "study", label: "ماستري الذكي", color: "sky" },
  { key: "advisor", label: "المستشار", color: "green" },
  { key: "learning_path", label: "مخطِّط المسار", color: "lilac" },
  { key: "recommendations", label: "الترشيحات", color: "yellow" },
  { key: "other", label: "مساعدون آخرون", color: "cream" },
];

const DAY = 86_400_000;
/** A memory confirmed or said again recently is fresh; it fades over three months. */
const FRESH_DAYS = 90;

function ageDays(item: StudentMemoryItem, now: number): number {
  const at = Date.parse(item.updated_at ?? item.created_at ?? "");
  return Number.isFinite(at) ? Math.max(0, Math.floor((now - at) / DAY)) : FRESH_DAYS;
}
function freshness(item: StudentMemoryItem, now: number): number {
  return Math.max(8, Math.round(100 - (ageDays(item, now) / FRESH_DAYS) * 100));
}
function ageLabel(days: number): string {
  if (days === 0) return "اليوم";
  if (days === 1) return "أمس";
  return `منذ ${formatNumber(days)} يومًا`;
}

function clip(text: string, size: number): string {
  return text.length > size ? `${text.slice(0, size - 1)}…` : text;
}

// ---------------------------------------------------------------------------------------------
// Actions shared by every visual: confirm, correct, delete.
// ---------------------------------------------------------------------------------------------

type MemoryActions = {
  busy: boolean;
  forget: (id: string) => void;
  confirm: (id: string) => void;
  edited: () => void;
};
const ActionsContext = createContext<MemoryActions | null>(null);
export const MemoryActionsProvider = ActionsContext.Provider;
function useActions(): MemoryActions {
  const actions = useContext(ActionsContext);
  if (!actions) throw new Error("MemoryActionsProvider is missing");
  return actions;
}

/** The selected item, open: full text, who learned it and when, and the controls. */
export function MemoryDetail({ item, onClose, className }: { item: StudentMemoryItem; onClose?: () => void; className?: string }) {
  const { busy, forget, confirm, edited } = useActions();
  const id = useId();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(item.text);
  const edit = useMutation({
    mutationFn: () => editStudentMemory(item.memory_id, text.trim()),
    onSuccess: () => {
      setEditing(false);
      edited();
    },
  });
  const save = (event: FormEvent) => {
    event.preventDefault();
    if (text.trim() && text.trim() !== item.text) edit.mutate();
    else setEditing(false);
  };
  const [now] = useState(() => Date.now());
  const days = ageDays(item, now);

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 8 }}
      transition={{ duration: 0.2 }}
      className={cn("flex flex-col gap-2 rounded-ctl border border-line bg-surface p-3", className)}
    >
      {editing ? (
        <form onSubmit={save} className="flex flex-col gap-2">
          <label htmlFor={`${id}-text`} className="sr-only">
            صحّح: {item.text}
          </label>
          <div className="flex items-center gap-2">
            <input
              id={`${id}-text`}
              className="ma-input min-w-0 flex-1"
              value={text}
              maxLength={300}
              autoFocus
              aria-invalid={edit.isError ? true : undefined}
              aria-describedby={edit.isError ? `${id}-error` : undefined}
              onChange={(event) => setText(event.target.value)}
            />
            <button type="submit" disabled={edit.isPending} aria-label="احفظ التصحيح" className="ma-btn ma-btn--bare ma-btn--icon size-11 min-h-11 shrink-0">
              {edit.isPending ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <Check aria-hidden="true" className="size-4" />}
            </button>
            <button
              type="button"
              onClick={() => {
                setText(item.text);
                setEditing(false);
              }}
              aria-label="إلغاء التصحيح"
              className="ma-btn ma-btn--bare ma-btn--icon size-11 min-h-11 shrink-0"
            >
              <X aria-hidden="true" className="size-4 text-fg-muted" />
            </button>
          </div>
          {edit.isError ? (
            <p id={`${id}-error`} role="alert" className="m-0 text-sm text-danger">
              {studentMemoryErrorCode(edit.error) === "memory_not_allowed" ? "اكتب جملة قصيرة من دون بريد أو أرقام تواصل." : "تعذّر حفظ التصحيح. حاول مجددًا."}
            </p>
          ) : null}
        </form>
      ) : (
        <div className="flex items-start gap-1">
          <div className="min-w-0 flex-1 py-1">
            <BidiText text={item.text} className="block text-sm leading-6 font-semibold wrap-anywhere" />
            <span className="block text-xs leading-5 text-fg-muted">
              {learnedBy(item)} · {ageLabel(days)}
              {item.updated_at ? <span className="sr-only">{` (${formatDate(item.updated_at)})`}</span> : null}
            </span>
          </div>
          {item.status === "pending_confirm" ? (
            <button type="button" onClick={() => confirm(item.memory_id)} disabled={busy} aria-label={`صحيح: ${item.text}`} className="ma-btn ma-btn--bare ma-btn--icon size-11 min-h-11 shrink-0">
              <Check aria-hidden="true" className="size-4 text-fg" />
            </button>
          ) : null}
          <button type="button" onClick={() => setEditing(true)} disabled={busy} aria-label={`صحّح: ${item.text}`} className="ma-btn ma-btn--bare ma-btn--icon size-11 min-h-11 shrink-0">
            <Pencil aria-hidden="true" className="size-4 text-fg-muted" />
          </button>
          <button
            type="button"
            onClick={() => {
              forget(item.memory_id);
              onClose?.();
            }}
            disabled={busy}
            aria-label={`احذف: ${item.text}`}
            className="ma-btn ma-btn--bare ma-btn--icon size-11 min-h-11 shrink-0"
          >
            <Trash2 aria-hidden="true" className="size-4 text-fg-muted" />
          </button>
          {onClose ? (
            <button type="button" onClick={onClose} aria-label="إغلاق التفاصيل" className="ma-btn ma-btn--bare ma-btn--icon size-11 min-h-11 shrink-0">
              <X aria-hidden="true" className="size-4 text-fg-muted" />
            </button>
          ) : null}
        </div>
      )}
    </motion.div>
  );
}

/** Keeps a selection valid: a deleted item closes its detail. */
function useSelection(items: StudentMemoryItem[]) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = items.find((item) => item.memory_id === selectedId) ?? null;
  const toggle = (id: string) => setSelectedId((current) => (current === id ? null : id));
  return { selected, toggle, close: () => setSelectedId(null) };
}

// ---------------------------------------------------------------------------------------------
// Frame
// ---------------------------------------------------------------------------------------------

export function MemoryCard({
  id,
  title,
  subtitle,
  icon: Icon,
  color,
  count,
  className,
  children,
}: {
  id: string;
  title: string;
  subtitle?: string;
  icon: LucideIcon;
  color: BrandColor;
  count?: number;
  className?: string;
  children: ReactNode;
}) {
  return (
    <motion.section
      id={id}
      aria-labelledby={`${id}-title`}
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-40px" }}
      transition={{ duration: 0.45, ease: "easeOut" }}
      className={cn("flex min-w-0 scroll-mt-24 flex-col gap-4 rounded-panel border border-line bg-surface p-4 md:p-5", className)}
    >
      <header className="flex min-w-0 items-start gap-3">
        <span aria-hidden="true" className={cn("grid size-9 shrink-0 place-items-center rounded-full text-ink", brandBg[color])}>
          <Icon className="size-[18px] fill-none" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <h3 id={`${id}-title`} className="m-0 text-[15px] leading-7 font-bold">
            {title}
            {count !== undefined ? <span className="ms-1.5 font-normal text-fg-muted tabular-nums">({formatNumber(count)})</span> : null}
          </h3>
          {subtitle ? <p className="m-0 text-[13px] leading-5 text-fg-muted">{subtitle}</p> : null}
        </div>
      </header>
      {children}
    </motion.section>
  );
}

function CountUp({ value }: { value: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (!inView || reduce) return;
    const controls = animate(0, value, { duration: 0.9, ease: "easeOut", onUpdate: (latest) => setShown(Math.round(latest)) });
    return () => controls.stop();
  }, [inView, reduce, value]);
  return (
    <span ref={ref} aria-hidden="true">
      {formatNumber(reduce ? value : shown)}
    </span>
  );
}

// ---------------------------------------------------------------------------------------------
// Overview: the monitor strip
// ---------------------------------------------------------------------------------------------

/** Tiles, where the memory came from, and how it splits by kind (each bar jumps to its card). */
export function MemoryMonitor({ known, pending }: { known: StudentMemoryItem[]; pending: StudentMemoryItem[] }) {
  const all = [...known, ...pending];
  const mine = known.filter((item) => item.learned_by === "person").length;
  const latest = all.reduce<string | null>((max, item) => {
    const at = item.updated_at ?? item.created_at;
    return at && (!max || at > max) ? at : max;
  }, null);
  const origins = ORIGINS.map((entry) => ({ ...entry, count: known.filter((item) => origin(item) === entry.key).length })).filter((entry) => entry.count > 0);
  const kinds = KIND_ORDER.map((kind) => ({ kind, count: known.filter((item) => item.kind === kind).length })).filter((entry) => entry.count > 0);
  const top = Math.max(1, ...kinds.map((entry) => entry.count));

  const tiles = [
    { label: "معلومة يتذكّرها المساعدون", value: known.length },
    { label: "تنتظر تأكيدك", value: pending.length, hot: pending.length > 0 },
    { label: "أضفتها بنفسك", value: mine },
    { label: "أنواع مختلفة عنك", value: kinds.length },
  ];

  return (
    <div className="flex flex-col gap-4">
      <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0 md:grid-cols-4">
        {tiles.map((tile, index) => (
          <motion.li
            key={tile.label}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.06, duration: 0.35 }}
            className={cn("flex flex-col gap-1 rounded-photo border border-line bg-surface-alt p-3", tile.hot && "border-coral")}
          >
            <span className="text-2xl leading-8 font-bold tabular-nums">
              <CountUp value={tile.value} />
              <span className="sr-only">{formatNumber(tile.value)}</span>
            </span>
            <span className="text-[13px] leading-5 text-fg-muted">{tile.label}</span>
          </motion.li>
        ))}
      </ul>

      {origins.length > 0 ? (
        <div className="flex flex-col gap-2">
          <p className="m-0 text-[13px] font-semibold">من أين عرفنا ما نعرفه</p>
          <div aria-hidden="true" className="flex h-3 w-full gap-0.5 overflow-hidden rounded-full bg-(--fill-soft)">
            {origins.map((entry, index) => (
              <motion.span
                key={entry.key}
                className={cn("h-full", brandBg[entry.color])}
                initial={{ width: 0 }}
                animate={{ width: `${(entry.count / known.length) * 100}%` }}
                transition={{ delay: 0.15 + index * 0.08, duration: 0.6, ease: "easeOut" }}
              />
            ))}
          </div>
          <ul className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-[13px]">
            {origins.map((entry) => (
              <li key={entry.key} className="flex items-center gap-1.5">
                <span aria-hidden="true" className={cn("size-2.5 rounded-full", brandBg[entry.color])} />
                {entry.label}
                <span className="text-fg-muted tabular-nums">{formatNumber(entry.count)}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {kinds.length > 0 ? (
        <div className="flex flex-col gap-2">
          <p className="m-0 text-[13px] font-semibold">
            توزيع ما نعرفه عنك
            {latest ? <span className="ms-2 font-normal text-fg-muted">آخر تحديث {formatDate(latest)}</span> : null}
          </p>
          <ul className="m-0 grid list-none gap-x-6 gap-y-1 p-0 sm:grid-cols-2">
            {kinds.map((entry, index) => (
              <li key={entry.kind}>
                <a
                  href={`#${KIND_ANCHOR[entry.kind]}`}
                  className="group flex min-h-9 items-center gap-3 rounded-ctl px-1 text-fg no-underline hover:bg-(--fill-soft) focus-visible:bg-(--fill-soft)"
                >
                  <span className="w-28 shrink-0 truncate text-[13px]">{KIND_TITLES[entry.kind]}</span>
                  <span aria-hidden="true" className="relative h-2.5 flex-1 overflow-hidden rounded-full bg-(--fill-soft)">
                    <motion.span
                      className={cn("absolute inset-y-0 start-0 rounded-full", brandBg[KIND_COLORS[entry.kind]])}
                      initial={{ width: 0 }}
                      whileInView={{ width: `${(entry.count / top) * 100}%` }}
                      viewport={{ once: true }}
                      transition={{ delay: index * 0.05, duration: 0.5, ease: "easeOut" }}
                    />
                  </span>
                  <span className="w-6 shrink-0 text-end text-[13px] font-bold tabular-nums">{formatNumber(entry.count)}</span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Pending guesses: a deck the student answers one card at a time.
// ---------------------------------------------------------------------------------------------

export function ConfirmDeck({ items }: { items: StudentMemoryItem[] }) {
  const { busy, confirm, forget } = useActions();
  const [index, setIndex] = useState(0);
  const [editing, setEditing] = useState(false);
  const current = items[Math.min(index, items.length - 1)];
  if (!current) return null;
  const position = Math.min(index, items.length - 1);

  return (
    <div className="flex flex-col gap-3 rounded-photo border border-coral bg-surface-alt p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <h3 className="m-0 flex items-center gap-2 text-sm font-bold">
            <Sparkles aria-hidden="true" className="size-4 fill-none" />
            هل فهمناك صحيحًا؟
          </h3>
          <p className="m-0 text-[13px] leading-6 text-fg-muted">استنتج المساعدون ما يلي ولن يستخدموه حتى تؤكده أو تصحّحه.</p>
        </div>
        <span className="shrink-0 text-[13px] text-fg-muted tabular-nums" aria-live="polite">
          {formatNumber(position + 1)} من {formatNumber(items.length)}
        </span>
      </div>

      <div className="relative">
        {/* The cards waiting behind the current one. */}
        {items.length > 1 ? <span aria-hidden="true" className="absolute inset-x-3 -bottom-1.5 h-4 rounded-ctl border border-line bg-surface" /> : null}
        {items.length > 2 ? <span aria-hidden="true" className="absolute inset-x-6 -bottom-3 h-4 rounded-ctl border border-line bg-surface" /> : null}
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={current.memory_id}
            initial={{ opacity: 0, x: -24, rotate: -1 }}
            animate={{ opacity: 1, x: 0, rotate: 0 }}
            exit={{ opacity: 0, x: 24, rotate: 1 }}
            transition={{ duration: 0.25 }}
            className="relative"
          >
            {editing ? (
              <MemoryDetail item={current} onClose={() => setEditing(false)} />
            ) : (
              <div className="flex flex-col gap-3 rounded-ctl border border-line bg-surface p-4">
                <span className={cn("self-start rounded-full px-2.5 py-0.5 text-xs font-semibold text-ink", brandBg[KIND_COLORS[current.kind]])}>{KIND_TITLES[current.kind]}</span>
                <BidiText text={current.text} className="block text-[15px] leading-7 font-semibold wrap-anywhere" />
                <span className="text-xs text-fg-muted">{learnedBy(current)}</span>
                <div className="flex flex-wrap gap-2">
                  <button type="button" disabled={busy} onClick={() => confirm(current.memory_id)} className="ma-btn ma-btn--primary ma-btn--sm">
                    <Check aria-hidden="true" className="size-4" />
                    نعم، صحيح
                  </button>
                  <button type="button" disabled={busy} onClick={() => setEditing(true)} className="ma-btn ma-btn--secondary ma-btn--sm">
                    <Pencil aria-hidden="true" className="size-4 fill-none" />
                    صحّح
                  </button>
                  <button type="button" disabled={busy} onClick={() => forget(current.memory_id)} className="ma-btn ma-btn--ghost ma-btn--sm">
                    <X aria-hidden="true" className="size-4" />
                    ليس صحيحًا
                  </button>
                  {items.length > 1 ? (
                    <button type="button" onClick={() => setIndex((position + 1) % items.length)} className="ma-btn ma-btn--ghost ma-btn--sm ms-auto">
                      لاحقًا
                    </button>
                  ) : null}
                </div>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Goals: a radial chart, one ring per goal, its length = how fresh the goal is.
// ---------------------------------------------------------------------------------------------

const GOAL_RINGS = 6;
const GOAL_COLORS: BrandColor[] = ["coral", "yellow", "sky", "green", "lilac", "teal"];
const goalConfig = { freshness: { label: "الحداثة", color: kitColor("coral") } } satisfies ChartConfig;

export function GoalsChart({ items }: { items: StudentMemoryItem[] }) {
  const { selected, toggle, close } = useSelection(items);
  const [hover, setHover] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const [now] = useState(() => Date.now());
  const ringed = items.slice(0, GOAL_RINGS);
  const active = hover ?? selected?.memory_id ?? null;
  // The first datum is the innermost ring: reverse so the newest goal is the outer one.
  const rows = ringed
    .map((item, index) => ({ id: item.memory_id, name: clip(item.text, 40), freshness: freshness(item, now), color: kitColor(GOAL_COLORS[index % GOAL_COLORS.length]) }))
    .reverse();
  const listed = all ? items : ringed;

  return (
    <MemoryCard id="memory-goals" title={KIND_TITLES.goal} subtitle="كل حلقة هدف، وطولها حداثته: آخر مرة ذكرته أو أكّدته" icon={Flag} color="coral" count={items.length}>
      <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
        <div className="relative aspect-square w-full max-w-[220px] shrink-0">
          <ChartContainer config={goalConfig} className="aspect-square w-full">
            <RadialBarChart data={rows} innerRadius="34%" outerRadius="100%" startAngle={90} endAngle={-270} barCategoryGap="18%">
              <PolarAngleAxis type="number" domain={[0, 100]} tick={false} axisLine={false} />
              <RadialBar
                dataKey="freshness"
                background={{ fill: "var(--fill-soft)" }}
                cornerRadius={8}
                className="cursor-pointer"
                onClick={(_, index) => toggle(rows[index].id)}
                onMouseEnter={(_, index) => setHover(rows[index].id)}
                onMouseLeave={() => setHover(null)}
              >
                {rows.map((row) => (
                  <Cell key={row.id} fill={row.color} fillOpacity={!active || active === row.id ? 1 : 0.3} />
                ))}
              </RadialBar>
            </RadialBarChart>
          </ChartContainer>
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 grid place-items-center">
            <div className="flex flex-col items-center">
              <span className="text-3xl leading-9 font-bold tabular-nums">
                <CountUp value={items.length} />
              </span>
              <span className="text-xs text-fg-muted">أهداف</span>
            </div>
          </div>
          <ChartSummary>
            {ringed.map((item) => `${item.text}: آخر ذكر ${ageLabel(ageDays(item, now))}`).join("، ")}
          </ChartSummary>
        </div>

        <ol className="m-0 flex w-full min-w-0 list-none flex-col gap-1 p-0">
          {listed.map((item, index) => {
            const days = ageDays(item, now);
            const on = selected?.memory_id === item.memory_id;
            return (
              <li key={item.memory_id}>
                <button
                  type="button"
                  aria-expanded={on}
                  onClick={() => toggle(item.memory_id)}
                  onMouseEnter={() => setHover(item.memory_id)}
                  onMouseLeave={() => setHover(null)}
                  onFocus={() => setHover(item.memory_id)}
                  onBlur={() => setHover(null)}
                  className={cn(
                    "flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-ctl border-0 bg-transparent px-2 py-1.5 text-start font-[inherit] text-fg transition-colors hover:bg-(--fill-soft)",
                    on && "bg-(--fill-soft)",
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn("size-3 shrink-0 rounded-full", index < GOAL_RINGS ? brandBg[GOAL_COLORS[index % GOAL_COLORS.length]] : "border border-line-strong")}
                  />
                  <span className="min-w-0 flex-1 truncate text-sm">{item.text}</span>
                  <span className="shrink-0 text-xs text-fg-muted">{ageLabel(days)}</span>
                </button>
              </li>
            );
          })}
          {items.length > GOAL_RINGS ? (
            <li>
              <button type="button" onClick={() => setAll(!all)} aria-expanded={all} className="ma-btn ma-btn--ghost ma-btn--sm">
                {all ? "اعرض أقل" : `اعرض الكل (${formatNumber(items.length)})`}
              </button>
            </li>
          ) : null}
        </ol>
      </div>
      <AnimatePresence>{selected ? <MemoryDetail key={selected.memory_id} item={selected} onClose={close} /> : null}</AnimatePresence>
    </MemoryCard>
  );
}

// ---------------------------------------------------------------------------------------------
// Strengths: a mind map — «أنت» in the middle, each strength a branch that draws itself in.
// ---------------------------------------------------------------------------------------------

const MAP_NODES = 8;

export function MindMap({
  id,
  title,
  subtitle,
  centre,
  items,
  color,
  icon,
}: {
  id: string;
  title: string;
  subtitle: string;
  centre: string;
  items: StudentMemoryItem[];
  color: BrandColor;
  icon: LucideIcon;
}) {
  const { selected, toggle, close } = useSelection(items);
  const [all, setAll] = useState(false);
  const nodes = items.slice(0, MAP_NODES);
  const rest = items.slice(MAP_NODES);
  const node = (item: StudentMemoryItem) => {
    const on = selected?.memory_id === item.memory_id;
    return (
      <button
        type="button"
        aria-expanded={on}
        onClick={() => toggle(item.memory_id)}
        className={cn(
          "max-w-[16rem] cursor-pointer rounded-ctl border px-3 py-2 text-start font-[inherit] text-[13px] leading-5 font-semibold",
          on ? cn(brandBg[color], "border-ink text-ink") : "border-line bg-surface text-fg hover:border-line-strong",
        )}
      >
        <span className="line-clamp-2">{item.text}</span>
      </button>
    );
  };

  return (
    <MemoryCard id={id} title={title} subtitle={subtitle} icon={icon} color={color} count={items.length}>
      <RadialMap
        centre={centre}
        color={color}
        nodes={nodes.map((item) => ({ id: item.memory_id, label: <span className="line-clamp-2">{item.text}</span> }))}
        selectedId={selected?.memory_id ?? null}
        onSelect={toggle}
      />

      {rest.length > 0 ? (
        <div className="flex flex-col gap-2">
          <button type="button" onClick={() => setAll(!all)} aria-expanded={all} className="ma-btn ma-btn--ghost ma-btn--sm self-start">
            {all ? "اعرض أقل" : `و${formatNumber(rest.length)} أخرى`}
          </button>
          {all ? (
            <div className="flex flex-wrap gap-2">
              {rest.map((item) => (
                <span key={item.memory_id}>{node(item)}</span>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
      <AnimatePresence>{selected ? <MemoryDetail key={selected.memory_id} item={selected} onClose={close} /> : null}</AnimatePresence>
    </MemoryCard>
  );
}

// ---------------------------------------------------------------------------------------------
// Challenges: tabs over pain points, weaknesses and difficulties; cards expand in place.
// ---------------------------------------------------------------------------------------------

const CHALLENGE_KINDS: StudentMemoryKind[] = ["pain_point", "weakness", "difficulty"];
const CHALLENGE_SHOWN = 6;
/** Short tab names, so three tabs fit a phone; the card's subtitle carries the long ones. */
const CHALLENGE_TABS: Partial<Record<StudentMemoryKind, string>> = { pain_point: "التحديات", weakness: "للتقوية", difficulty: "صعب عليك" };

export function ChallengeBoard({ items, className }: { items: StudentMemoryItem[]; className?: string }) {
  const tabs = CHALLENGE_KINDS.map((kind) => ({ kind, items: items.filter((item) => item.kind === kind) })).filter((tab) => tab.items.length > 0);
  const [kind, setKind] = useState<StudentMemoryKind | null>(null);
  const current = tabs.find((tab) => tab.kind === kind) ?? tabs[0];
  const { selected, toggle, close } = useSelection(current?.items ?? []);
  const [all, setAll] = useState(false);
  const tabsId = useId();
  if (!current) return null;
  const shown = all ? current.items : current.items.slice(0, CHALLENGE_SHOWN);

  return (
    <MemoryCard
      id="memory-challenges"
      title="ما يعيقك"
      subtitle="التحديات وما تحتاج تقويته وما تجده صعبًا، كما فهمها المساعدون. اختر بطاقة لتصحيحها أو حذفها."
      icon={Compass}
      color="pink"
      count={items.length}
      className={className}
    >
      <div role="tablist" aria-label="أنواع ما يعيقك" className="flex flex-wrap gap-1 rounded-ctl bg-(--fill-soft) p-1">
        {tabs.map((tab) => {
          const on = tab.kind === current.kind;
          return (
            <button
              key={tab.kind}
              type="button"
              role="tab"
              id={`${tabsId}-${tab.kind}`}
              aria-selected={on}
              aria-controls={`${tabsId}-panel`}
              onClick={() => {
                setKind(tab.kind);
                setAll(false);
                close();
              }}
              className="relative min-h-10 flex-1 cursor-pointer rounded-ctl whitespace-nowrap border-0 bg-transparent px-3 font-[inherit] text-[13px] font-semibold text-fg"
            >
              {on ? <motion.span layoutId={`${tabsId}-pill`} className="absolute inset-0 rounded-ctl bg-surface" transition={{ type: "spring", stiffness: 380, damping: 32 }} /> : null}
              <span className="relative flex items-center justify-center gap-1.5">
                <span aria-hidden="true" className={cn("size-2 rounded-full", brandBg[KIND_COLORS[tab.kind]])} />
                {CHALLENGE_TABS[tab.kind] ?? KIND_TITLES[tab.kind]}
                <span className="text-fg-muted tabular-nums">{formatNumber(tab.items.length)}</span>
              </span>
            </button>
          );
        })}
      </div>

      <div id={`${tabsId}-panel`} role="tabpanel" aria-labelledby={`${tabsId}-${current.kind}`}>
        <motion.ul layout className="m-0 grid list-none gap-2 p-0 sm:grid-cols-2">
          <AnimatePresence mode="popLayout" initial={false}>
            {shown.map((item, index) => {
              const on = selected?.memory_id === item.memory_id;
              return (
                <motion.li
                  key={item.memory_id}
                  layout
                  initial={{ opacity: 0, scale: 0.94 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.94 }}
                  transition={{ delay: index * 0.03, duration: 0.25 }}
                  className={cn(on && "sm:col-span-2")}
                >
                  {on ? (
                    <MemoryDetail item={item} onClose={close} className="border-ink" />
                  ) : (
                    <motion.button
                      type="button"
                      aria-expanded={false}
                      onClick={() => toggle(item.memory_id)}
                      whileHover={{ y: -2 }}
                      className="relative flex h-full min-h-16 w-full cursor-pointer flex-col gap-1 overflow-hidden rounded-ctl border border-line bg-surface-alt py-2.5 ps-4 pe-3 text-start font-[inherit] text-fg hover:border-line-strong"
                    >
                      <span aria-hidden="true" className={cn("absolute inset-y-0 start-0 w-1.5", brandBg[KIND_COLORS[item.kind]])} />
                      <span className="line-clamp-3 text-sm leading-6">{item.text}</span>
                      <span className="text-xs text-fg-muted">{learnedBy(item)}</span>
                    </motion.button>
                  )}
                </motion.li>
              );
            })}
          </AnimatePresence>
        </motion.ul>
      </div>
      {current.items.length > CHALLENGE_SHOWN ? (
        <button type="button" onClick={() => setAll(!all)} aria-expanded={all} className="ma-btn ma-btn--ghost ma-btn--sm self-start">
          {all ? "اعرض أقل" : `اعرض الكل (${formatNumber(current.items.length)})`}
        </button>
      ) : null}
    </MemoryCard>
  );
}

// ---------------------------------------------------------------------------------------------
// Time and budget: stat cards.
// ---------------------------------------------------------------------------------------------

export function TimeBudget({ items, className }: { items: StudentMemoryItem[]; className?: string }) {
  const { selected, toggle, close } = useSelection(items);
  const ordered = [...items.filter((item) => item.kind === "budget"), ...items.filter((item) => item.kind === "schedule")];
  if (!ordered.length) return null;
  return (
    <MemoryCard id="memory-time" title="وقتك وميزانيتك" subtitle="ما يراعيه المساعدون حين يقترحون خطة أو برنامجًا" icon={Clock} color="sky" className={className}>
      <ul className="m-0 grid list-none gap-2 p-0">
        {ordered.map((item, index) => {
          const Icon = item.kind === "budget" ? Wallet : Clock;
          const on = selected?.memory_id === item.memory_id;
          return (
            <motion.li key={item.memory_id} initial={{ opacity: 0, x: 12 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ delay: index * 0.07 }}>
              {on ? (
                <MemoryDetail item={item} onClose={close} className="border-ink" />
              ) : (
                <motion.button
                  type="button"
                  aria-expanded={false}
                  onClick={() => toggle(item.memory_id)}
                  whileHover={{ scale: 1.01 }}
                  className="flex min-h-16 w-full cursor-pointer items-center gap-3 rounded-ctl border border-line bg-surface-alt p-3 text-start font-[inherit] text-fg hover:border-line-strong"
                >
                  <span aria-hidden="true" className={cn("grid size-10 shrink-0 place-items-center rounded-ctl text-ink", brandBg[KIND_COLORS[item.kind]])}>
                    <Icon className="size-5 fill-none" />
                  </span>
                  <span className="flex min-w-0 flex-col">
                    <span className="text-xs text-fg-muted">{KIND_TITLES[item.kind]}</span>
                    <span className="line-clamp-2 text-[15px] leading-6 font-bold">{item.text}</span>
                  </span>
                </motion.button>
              )}
            </motion.li>
          );
        })}
      </ul>
    </MemoryCard>
  );
}

// ---------------------------------------------------------------------------------------------
// Portrait: preferences, background and constraints as chip clouds.
// ---------------------------------------------------------------------------------------------

const PORTRAIT_KINDS: StudentMemoryKind[] = ["preference", "background", "constraint"];

export function Portrait({ items, className }: { items: StudentMemoryItem[]; className?: string }) {
  const { selected, toggle, close } = useSelection(items);
  const reduce = useReducedMotion();
  const groups = PORTRAIT_KINDS.map((kind) => ({ kind, items: items.filter((item) => item.kind === kind) })).filter((group) => group.items.length > 0);
  if (!groups.length) return null;
  return (
    <MemoryCard id="memory-portrait" title="صورتك كمتعلّم" subtitle="ما تفضّله وخلفيتك وما يجب مراعاته" icon={Sparkles} color="purple" className={className}>
      <div className={cn("grid gap-4", groups.length === 3 ? "md:grid-cols-3" : groups.length === 2 ? "md:grid-cols-2" : "")}>
        {groups.map((group) => (
          <div key={group.kind} className="flex min-w-0 flex-col gap-2">
            <p className="m-0 flex items-center gap-1.5 text-[13px] font-semibold">
              <span aria-hidden="true" className={cn("size-2.5 rounded-full", brandBg[KIND_COLORS[group.kind]])} />
              {KIND_TITLES[group.kind]}
              <span className="font-normal text-fg-muted tabular-nums">{formatNumber(group.items.length)}</span>
            </p>
            <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
              {group.items.map((item, index) => {
                const on = selected?.memory_id === item.memory_id;
                return (
                  <motion.li
                    key={item.memory_id}
                    initial={reduce ? false : { opacity: 0, scale: 0.8 }}
                    whileInView={{ opacity: 1, scale: 1 }}
                    viewport={{ once: true }}
                    transition={{ delay: index * 0.04, type: "spring", stiffness: 300, damping: 22 }}
                    className="max-w-full"
                  >
                    <motion.button
                      type="button"
                      aria-expanded={on}
                      onClick={() => toggle(item.memory_id)}
                      whileHover={reduce ? undefined : { y: -2 }}
                      className={cn(
                        "max-w-full cursor-pointer rounded-full border px-3 py-1.5 text-start font-[inherit] text-[13px] leading-5",
                        on ? cn(brandBg[KIND_COLORS[group.kind]], "border-ink font-semibold text-ink") : "border-line bg-surface-alt text-fg hover:border-line-strong",
                      )}
                    >
                      <span className="line-clamp-2">{item.text}</span>
                    </motion.button>
                  </motion.li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
      <AnimatePresence>{selected ? <MemoryDetail key={selected.memory_id} item={selected} onClose={close} /> : null}</AnimatePresence>
    </MemoryCard>
  );
}
