"use client";

import { ArrowRight, BookOpen, ChevronsDownUp, ChevronsUpDown, Download, List, LoaderCircle, Maximize2, MessageCircleQuestion, Minimize2, Network, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { BidiText } from "@/components/content/bidi";
import { Button } from "@/components/ui/button";
import type { StudyArtifactDetail, StudyDiagramNode } from "@/lib/api/study";
import { cn } from "@/lib/cn";
import { formatNumber } from "@/lib/format";

import { SourceList } from "../components/source-list";
import { artifactKindLabel } from "../model/copy";
import { DiagramCanvas } from "./canvas";
import { download, toPng, toSvg } from "./export";
import { layout } from "./layout";
import { DiagramList } from "./list";
import { measure } from "./measure";
import { allOpen, firstOpen, isMap, questionAbout, visibleNodes, type Boxes, type Drawing } from "./model";

const ALL_SOURCES = "sources";
type Ready = { drawing: Drawing; boxes: Boxes; open: ReadonlySet<string>; toggled: string | null; family: string };

/** A finished mind map or flowchart, in place of the chat. */
export default function DiagramViewer({
  item,
  onClose,
  onAsk,
  askBlocked,
}: {
  item: StudyArtifactDetail;
  onClose: () => void;
  onAsk: (question: string) => void;
  /** Why a question cannot be sent now, or null. */
  askBlocked: string | null;
}) {
  const root = useRef<HTMLElement>(null);
  const boxes = useRef<Boxes | null>(null);
  const [open, setOpen] = useState<{ ids: ReadonlySet<string>; toggled: string | null }>(() => ({ ids: firstOpen(item), toggled: null }));
  const [ready, setReady] = useState<Ready | null>(null);
  const [failed, setFailed] = useState(false);
  const [asList, setAsList] = useState(false);
  const [full, setFull] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [saving, setSaving] = useState<"idle" | "busy" | "failed">("idle");
  const map = isMap(item);
  const everything = useMemo(() => allOpen(item), [item]);
  const listed = asList || failed;

  useEffect(() => {
    let current = true;
    (async () => {
      const family = getComputedStyle(root.current!).fontFamily;
      const measured = (boxes.current ??= await measure(item.nodes, family));
      const drawing = await layout(item, visibleNodes(item, open.ids), measured);
      if (current) setReady({ drawing, boxes: measured, open: open.ids, toggled: open.toggled, family });
    })().catch((error: unknown) => {
      console.error("The diagram could not be laid out", error);
      if (current) setFailed(true);
    });
    return () => {
      current = false;
    };
  }, [item, open]);

  useEffect(() => {
    if (!full) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) setFull(false);
    };
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener("keydown", onKey);
    };
  }, [full]);

  const toggle = (id: string) =>
    setOpen(({ ids }) => {
      const next = new Set(ids);
      if (!next.delete(id)) next.add(id);
      return { ids: next, toggled: id };
    });

  const save = async (kind: "png" | "svg") => {
    if (!ready) return;
    const { boxes: measured, family } = ready;
    setSaving("busy");
    try {
      const drawing = await layout(item, item.nodes, measured);
      const file = kind === "png" ? await toPng(item, drawing, measured, family) : new Blob([toSvg(item, drawing, measured, family)], { type: "image/svg+xml" });
      download(file, item.title, kind);
      setSaving("idle");
    } catch (error) {
      console.error("The diagram could not be downloaded", error);
      setSaving("failed");
    }
  };

  const closeDetails = () => {
    const id = selected;
    setSelected(null);
    root.current?.querySelector<HTMLElement>(`[data-node="${id}"]`)?.focus({ preventScroll: true });
  };
  const node = item.nodes.find((entry) => entry.id === selected);
  const isFull = everything.size === open.ids.size;

  return (
    <section
      ref={root}
      aria-labelledby="study-item-title"
      className={cn("flex min-h-0 flex-1 flex-col overflow-hidden border-line bg-surface", full ? "fixed inset-0 z-50" : "rounded-panel border")}
    >
      <header className="flex flex-wrap items-center gap-x-1 gap-y-1 border-b border-line p-2">
        <Tool label="العودة إلى المحادثة" onClick={onClose}>
          <ArrowRight aria-hidden="true" className="size-4" />
        </Tool>
        <div className="min-w-0 flex-1 basis-40">
          <h2 id="study-item-title" className="m-0 line-clamp-2 text-sm leading-6 font-bold">
            <BidiText text={item.title} />
          </h2>
          <p className="m-0 text-xs leading-5 text-fg-muted">{artifactKindLabel(item.kind)}</p>
        </div>
        <div className="flex items-center">
          {map && !listed ? (
            <Tool label={isFull ? "طيّ الفروع" : "إظهار كل الفروع"} onClick={() => setOpen({ ids: isFull ? firstOpen(item) : everything, toggled: null })}>
              {isFull ? <ChevronsDownUp aria-hidden="true" className="size-4" /> : <ChevronsUpDown aria-hidden="true" className="size-4" />}
            </Tool>
          ) : null}
          <Tool label={`مصادر الرسم: ${formatNumber(item.citations.length)}`} pressed={selected === ALL_SOURCES} onClick={() => setSelected(selected === ALL_SOURCES ? null : ALL_SOURCES)}>
            <BookOpen aria-hidden="true" className="size-4" />
          </Tool>
          {failed ? null : (
            <Tool label={asList ? "عرض الرسم" : "عرض كقائمة"} onClick={() => setAsList(!asList)}>
              {asList ? <Network aria-hidden="true" className="size-4" /> : <List aria-hidden="true" className="size-4" />}
            </Tool>
          )}
          {failed
            ? null
            : (["png", "svg"] as const).map((kind) => (
                <button
                  key={kind}
                  type="button"
                  disabled={saving === "busy" || !ready}
                  onClick={() => void save(kind)}
                  aria-label={`تنزيل الرسم ${kind.toUpperCase()}`}
                  title={`تنزيل الرسم ${kind.toUpperCase()}`}
                  className="inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-ctl border-0 bg-transparent px-2 font-[inherit] text-xs font-bold text-fg hover:bg-(--fill-soft) disabled:opacity-50"
                >
                  {saving === "busy" ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <Download aria-hidden="true" className="size-4" />}
                  {kind.toUpperCase()}
                </button>
              ))}
          <Tool label={full ? "إنهاء ملء الشاشة" : "ملء الشاشة"} onClick={() => setFull(!full)}>
            {full ? <Minimize2 aria-hidden="true" className="size-4" /> : <Maximize2 aria-hidden="true" className="size-4" />}
          </Tool>
        </div>
      </header>
      {saving === "failed" ? (
        <p role="alert" className="m-0 px-4 py-2 text-sm text-danger">
          تعذّر تنزيل الرسم. حاول مجددًا.
        </p>
      ) : null}
      {failed ? (
        <p role="status" className="m-0 px-4 py-2 text-sm text-fg-muted">
          تعذّر عرض الرسم في هذا المتصفح، وهذا محتواه كقائمة.
        </p>
      ) : null}
      <div className="relative min-h-0 flex-1 overflow-hidden">
        {listed ? (
          <DiagramList item={item} selected={selected} onSelect={setSelected} />
        ) : ready ? (
          <DiagramCanvas drawing={ready.drawing} boxes={ready.boxes} open={ready.open} toggled={ready.toggled} full={full} item={item} selected={selected} onSelect={setSelected} onToggle={toggle} />
        ) : (
          <p role="status" className="absolute inset-0 m-0 grid place-items-center text-sm text-fg-muted">
            يرتّب الرسم…
          </p>
        )}
        {node || selected === ALL_SOURCES ? (
          <Details key={selected} item={item} node={node ?? null} askBlocked={askBlocked} onAsk={onAsk} onClose={closeDetails} />
        ) : null}
      </div>
    </section>
  );
}

function Tool({ label, pressed, onClick, children }: { label: string; pressed?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      onClick={onClick}
      className={cn("grid size-11 shrink-0 cursor-pointer place-items-center rounded-ctl border-0 text-fg hover:bg-(--fill-soft)", pressed ? "bg-(--fill-soft)" : "bg-transparent")}
    >
      {children}
    </button>
  );
}

/** One idea: its explanation, where it was said, and a question about it. Or every source of the diagram. */
function Details({
  item,
  node,
  askBlocked,
  onAsk,
  onClose,
}: {
  item: StudyArtifactDetail;
  node: StudyDiagramNode | null;
  askBlocked: string | null;
  onAsk: (question: string) => void;
  onClose: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => box.current?.focus({ preventScroll: true }), []);
  const citations = node ? item.citations.filter((citation) => node.sources.includes(citation.number)) : item.citations;
  return (
    <div
      ref={box}
      role="dialog"
      aria-labelledby="study-node-title"
      tabIndex={-1}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        onClose();
      }}
      className="absolute inset-x-2 bottom-2 z-20 flex max-h-[80%] md:max-h-[60%] flex-col gap-3 overflow-y-auto overscroll-contain rounded-panel border border-line-strong bg-surface p-4 shadow-lg transition-[opacity,translate] duration-200 outline-none motion-reduce:transition-none starting:translate-y-3 starting:opacity-0 md:inset-x-auto md:start-3 md:bottom-3 md:w-88"
    >
      <div className="flex items-start gap-2">
        <h3 id="study-node-title" className="m-0 min-w-0 flex-1 pt-1.5 text-base leading-7 font-bold">
          {node ? <BidiText text={node.label} /> : "مصادر الرسم"}
        </h3>
        <button type="button" aria-label="إغلاق" onClick={onClose} className="-me-2 -mt-1 grid size-11 shrink-0 cursor-pointer place-items-center rounded-ctl border-0 bg-transparent text-fg-muted hover:bg-(--fill-soft) hover:text-fg">
          <X aria-hidden="true" className="size-4" />
        </button>
      </div>
      {node?.note ? (
        <p className="m-0 text-sm leading-7">
          <BidiText text={node.note} />
        </p>
      ) : null}
      <SourceList citations={citations} label={node ? "مصادر الفكرة" : "مصادر الرسم"} />
      {node ? (
        <div className="flex flex-col items-start gap-1">
          <Button size="sm" variant="soft" disabled={askBlocked !== null} onClick={() => onAsk(questionAbout(node, item))} className="min-h-11 gap-2">
            <MessageCircleQuestion aria-hidden="true" className="size-4" />
            اشرح هذه الفكرة
          </Button>
          {askBlocked ? <p className="m-0 text-xs leading-5 text-fg-muted">{askBlocked}</p> : null}
        </div>
      ) : null}
    </div>
  );
}
