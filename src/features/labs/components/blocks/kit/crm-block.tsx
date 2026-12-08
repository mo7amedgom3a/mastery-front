"use client";

import {
  Calendar,
  CheckSquare,
  CircleDollarSign,
  Mail,
  MessageCircle,
  Phone,
  StickyNote,
  Users,
  type LucideIcon,
} from "lucide-react";
import { useState } from "react";

import { cn } from "@/lib/cn";

import type { LabCondition, LiveBlock } from "../../../api";
import { decisionKey, type DecisionOption } from "../../../model/blocks-state";
import { TONE_CLASS, useKit } from "./runtime";

type Kind = "call" | "email" | "whatsapp" | "meeting" | "note" | "task" | "deal";
type Stage = { id: string; label: string; tone?: string };
type Activity = { kind?: Kind; at?: string; by?: string; text: string };
type NextStep = DecisionOption & { stage?: string; activity_kind?: Kind; activity?: string };
type CrmRecord = {
  id: string;
  name: string;
  company?: string;
  stage: string;
  value?: string;
  owner?: string;
  score?: string;
  tags?: string[];
  details?: { label: string; value: string }[];
  activity?: Activity[];
  prompt?: string;
  options?: NextStep[];
  visible_when?: LabCondition[];
};

const KIND: Record<Kind, { label: string; icon: LucideIcon }> = {
  call: { label: "مكالمة", icon: Phone },
  email: { label: "بريد", icon: Mail },
  whatsapp: { label: "واتساب", icon: MessageCircle },
  meeting: { label: "اجتماع", icon: Calendar },
  note: { label: "ملاحظة", icon: StickyNote },
  task: { label: "مهمة", icon: CheckSquare },
  deal: { label: "صفقة", icon: CircleDollarSign },
};
const OBJECT_LABEL: Record<string, string> = { leads: "عملاء محتملون", deals: "صفقات", contacts: "جهات اتصال", tickets: "تذاكر" };
const TINT = "bg-[color-mix(in_oklab,var(--text)_6%,transparent)]";

function StageBadge({ stage }: { stage?: Stage }) {
  if (!stage) return null;
  return (
    <span className={cn("inline-flex shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold text-fg", TONE_CLASS[stage.tone ?? "neutral"] ?? TONE_CLASS.neutral)}>
      {stage.label}
    </span>
  );
}

/**
 * A simple CRM: a records list and a detail pane (fields, tags, activity). A record with options asks
 * for the next step (`<block>__<record>`); the chosen step is logged and may move the record's stage.
 */
export function CrmBlock({ block }: { block: LiveBlock }) {
  const kit = useKit();
  const props = block.props;
  const stages = (props.stages as Stage[] | undefined) ?? [];
  const records = ((props.records as CrmRecord[] | undefined) ?? []).filter((record) => kit.visible(record.visible_when));
  const learner = String(props.learner_name ?? "أنت");
  const currency = String(props.currency ?? "").replace("SAR", "ر.س");
  const [openId, setOpenId] = useState<string | null>(() => records.find((record) => record.options?.length)?.id ?? records[0]?.id ?? null);
  const [filter, setFilter] = useState<string | null>(null);

  const chosenOf = (record: CrmRecord) => {
    const id = kit.state.choices[decisionKey(block.id, record.id)];
    return (record.options ?? []).find((option) => option.id === id);
  };
  const stageOf = (record: CrmRecord) => chosenOf(record)?.stage || record.stage;
  const stageById = (id: string) => stages.find((stage) => stage.id === id);
  const shown = filter ? records.filter((record) => stageOf(record) === filter) : records;
  const open = records.find((record) => record.id === openId) ?? null;
  const pending = records.filter((record) => record.options?.length && !chosenOf(record)).length;

  return (
    <section className="overflow-hidden rounded-panel border border-line bg-surface text-fg">
      <div className={cn("flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5", TINT)}>
        <Users aria-hidden className="size-4 text-fg-muted" />
        <strong className="text-sm">{kit.text(props.title) || OBJECT_LABEL[String(props.object ?? "leads")]}</strong>
        <span className="text-xs text-fg-muted">{records.length} سجل</span>
        {pending ? <span className="ms-auto rounded-full bg-accent/15 px-2 py-0.5 text-[11px] font-semibold">بانتظار قرارك: {pending}</span> : null}
      </div>
      {kit.text(props.prompt) ? <p className="m-0 border-b border-line px-4 py-2 text-sm leading-7 text-fg-muted">{kit.text(props.prompt)}</p> : null}

      <div className="flex flex-wrap gap-1.5 border-b border-line px-4 py-2">
        <button type="button" onClick={() => setFilter(null)} className={cn("rounded-full border border-line px-2.5 py-0.5 text-xs", filter === null ? "border-accent bg-accent/10" : "")}>
          الكل {records.length}
        </button>
        {stages.map((stage) => (
          <button
            key={stage.id}
            type="button"
            onClick={() => setFilter(filter === stage.id ? null : stage.id)}
            className={cn("rounded-full border border-line px-2.5 py-0.5 text-xs", filter === stage.id ? "border-accent bg-accent/10" : "")}
          >
            {stage.label} {records.filter((record) => stageOf(record) === stage.id).length}
          </button>
        ))}
      </div>

      <div className="grid md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <ul className="m-0 max-h-[520px] list-none overflow-y-auto border-b border-line p-0 md:border-e md:border-b-0">
          {shown.map((record) => {
            const waiting = Boolean(record.options?.length) && !chosenOf(record);
            return (
              <li key={record.id}>
                <button
                  type="button"
                  onClick={() => setOpenId(record.id)}
                  aria-current={openId === record.id}
                  className={cn(
                    "flex w-full items-start gap-3 border-0 border-b border-line bg-transparent px-4 py-3 text-start text-fg last:border-b-0 hover:bg-[color-mix(in_oklab,var(--text)_4%,transparent)]",
                    openId === record.id ? "bg-accent/10 hover:bg-accent/10" : "",
                  )}
                >
                  <span aria-hidden className={cn("grid size-9 shrink-0 place-items-center rounded-full text-sm font-bold", TINT)}>{record.name.trim().slice(0, 1)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <strong className="truncate text-sm">{record.name}</strong>
                      {waiting ? <span className="size-2 shrink-0 rounded-full bg-accent" aria-label="بانتظار قرار" /> : null}
                    </span>
                    {record.company ? <span className="block truncate text-xs text-fg-muted">{record.company}</span> : null}
                    <span className="mt-1 flex flex-wrap items-center gap-2 text-xs text-fg-muted">
                      <StageBadge stage={stageById(stageOf(record))} />
                      {record.value ? <span className="tabular-nums">{record.value} {currency}</span> : null}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
          {!shown.length ? <li className="px-4 py-6 text-center text-sm text-fg-muted">لا سجلات في هذه المرحلة.</li> : null}
        </ul>

        {open ? <RecordDetail block={block} record={open} stages={stages} learner={learner} currency={currency} /> : (
          <div className="grid place-items-center p-8 text-sm text-fg-muted">اختر سجلًا لعرض تفاصيله.</div>
        )}
      </div>
    </section>
  );
}

function RecordDetail({
  block,
  record,
  stages,
  learner,
  currency,
}: {
  block: LiveBlock;
  record: CrmRecord;
  stages: Stage[];
  learner: string;
  currency: string;
}) {
  const kit = useKit();
  const key = decisionKey(block.id, record.id);
  const chosen = (record.options ?? []).find((option) => option.id === kit.state.choices[key]);
  const stage = stages.find((item) => item.id === (chosen?.stage || record.stage));
  const activity: Activity[] = [
    ...(chosen ? [{ kind: chosen.activity_kind ?? "task", at: "الآن", by: learner, text: chosen.activity || kit.text(chosen.label) }] : []),
    ...(record.activity ?? []),
  ];
  return (
    <div className="flex min-w-0 flex-col gap-4 p-4">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <strong className="block text-lg leading-7">{record.name}</strong>
          {record.company ? <span className="text-sm text-fg-muted">{record.company}</span> : null}
        </div>
        <StageBadge stage={stage} />
      </div>

      <dl className="m-0 grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
        {record.value ? <Field label="القيمة" value={`${record.value} ${currency}`.trim()} /> : null}
        {record.owner ? <Field label="المسؤول" value={record.owner} /> : null}
        {record.score ? <Field label="التقييم" value={record.score} /> : null}
        {(record.details ?? []).map((item) => <Field key={item.label} label={item.label} value={kit.text(item.value)} />)}
      </dl>

      {record.tags?.length ? (
        <div className="flex flex-wrap gap-1.5">
          {record.tags.map((tag) => <span key={tag} className={cn("rounded-full px-2 py-0.5 text-[11px]", TINT)}>{tag}</span>)}
        </div>
      ) : null}

      {record.options?.length && !chosen ? (
        <div className="rounded-photo border border-accent/50 bg-accent/5 p-3">
          <span className="mb-2 block text-sm font-semibold">{kit.text(record.prompt) || "ما الخطوة التالية؟"}</span>
          <div className="flex flex-col gap-2">
            {record.options.map((option) => {
              const meta = KIND[option.activity_kind ?? "task"] ?? KIND.task;
              const Icon = meta.icon;
              const move = option.stage ? stages.find((item) => item.id === option.stage) : undefined;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => kit.decide(block, key, option, Boolean(option.next_page))}
                  className="flex items-start gap-2 rounded-photo border border-line bg-surface p-2.5 text-start text-sm leading-6 text-fg transition-colors hover:border-accent"
                >
                  <Icon aria-hidden className="mt-1 size-4 shrink-0 text-fg-muted" />
                  <span className="min-w-0 flex-1">{kit.text(option.label)}</span>
                  {move ? <span className="shrink-0 text-[11px] text-fg-muted">← {move.label}</span> : null}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      <div>
        <span className="mb-2 block text-xs font-semibold text-fg-muted">سجل النشاط</span>
        <ol className="m-0 flex list-none flex-col gap-0 p-0">
          {activity.map((item, index) => {
            const meta = KIND[item.kind ?? "note"] ?? KIND.note;
            const Icon = meta.icon;
            const fresh = Boolean(chosen) && index === 0;
            return (
              <li key={index} className="relative flex gap-3 pb-4 last:pb-0">
                {index < activity.length - 1 ? <span aria-hidden className="absolute start-[15px] top-8 bottom-0 w-px bg-line" /> : null}
                <span className={cn("grid size-8 shrink-0 place-items-center rounded-full border border-line", fresh ? "border-accent bg-accent/15" : "bg-surface")}>
                  <Icon aria-hidden className="size-4" />
                </span>
                <div className="min-w-0 pt-1 text-sm leading-6">
                  <span className="flex flex-wrap gap-x-2 text-xs text-fg-muted">
                    <span className="font-semibold text-fg">{meta.label}</span>
                    {item.by ? <span>{item.by}</span> : null}
                    {item.at ? <span>{item.at}</span> : null}
                  </span>
                  <p className="m-0 break-words">{kit.text(item.text)}</p>
                </div>
              </li>
            );
          })}
          {!activity.length ? <li className="text-sm text-fg-muted">لا يوجد نشاط بعد.</li> : null}
        </ol>
      </div>
    </div>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className={cn("rounded-photo px-3 py-2", "bg-[color-mix(in_oklab,var(--text)_4%,transparent)]")}>
      <dt className="text-[11px] text-fg-muted">{label}</dt>
      <dd className="m-0 truncate font-semibold" title={value}>{value}</dd>
    </div>
  );
}
