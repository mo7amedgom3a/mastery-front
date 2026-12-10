"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useId, useState, type FormEvent } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import {
  cancelExpertDraft,
  expertChangeKeys,
  expertChangeQueries,
  saveExpertDraft,
  submitExpertDraft,
  updateExpertDraft,
  type ExpertChangeRequest,
} from "@/lib/api/expert-changes";
import { consultationKeys, consultationQueries, deleteExpertService, updateExpertService, type ExpertService } from "@/lib/api/consultations";
import { formatDate, formatMoney, formatNumber } from "@/lib/format";

import { StatusPill } from "./changes-page";
import { draftErrorMessage } from "./drafts/use-expert-draft";

/** What a service draft holds: what customers see and pay. Pausing is not part of it. */
type ServiceFields = { title: string; short_description: string | null; description: string | null; price_amount: string };

const OPEN = new Set(["draft", "submitted"]);
const RECENT_MS = 30 * 24 * 60 * 60 * 1000;

function priceText(amount: string | number | null | undefined): string {
  if (amount === null || amount === undefined || amount === "") return "بلا سعر";
  const value = Number(amount);
  // Prices are USD for now; the formatter already shows the $ sign.
  return value === 0 ? "مجانية" : formatMoney(value);
}

function fieldsOf(value: Record<string, unknown> | null | undefined): ServiceFields {
  return {
    title: String(value?.title ?? ""),
    short_description: (value?.short_description as string | null) ?? null,
    description: (value?.description as string | null) ?? null,
    price_amount: String(value?.price_amount ?? ""),
  };
}

function liveFields(service: ExpertService): ServiceFields {
  return {
    title: service.title ?? "",
    short_description: service.short_description ?? null,
    description: service.description ?? null,
    price_amount: service.price_amount === null ? "" : Number(service.price_amount).toFixed(2),
  };
}

/** Labels of the fields a draft changes, for the "proposed change" line. */
function changedLabels(live: ServiceFields, proposed: ServiceFields): string[] {
  const labels: string[] = [];
  if (live.title !== proposed.title) labels.push("العنوان");
  if ((live.short_description ?? "") !== (proposed.short_description ?? "")) labels.push("الوصف المختصر");
  if ((live.description ?? "") !== (proposed.description ?? "")) labels.push("التفاصيل");
  if (Number(live.price_amount || 0) !== Number(proposed.price_amount || 0)) labels.push(`السعر (${priceText(proposed.price_amount)})`);
  return labels;
}

function newest(items: ExpertChangeRequest[]): ExpertChangeRequest | undefined {
  return [...items].sort((a, b) => (b.decided_at ?? b.updated_at).localeCompare(a.decided_at ?? a.updated_at))[0];
}

/**
 * The consultations the expert sells. A new consultation and changes to what customers see and pay (title,
 * descriptions, price) are drafts a Mastery admin approves; pausing, resuming and removing apply at once.
 */
export function ExpertServicesPage() {
  const services = useQuery(consultationQueries.expertServices());
  const profile = useQuery(consultationQueries.expert());
  const changes = useQuery(expertChangeQueries.list());
  const [creating, setCreating] = useState(false);
  // "Recently returned" is judged against when the page opened (render stays pure).
  const [openedAt] = useState(() => Date.now());

  const serviceChanges = (changes.data ?? []).filter((item) => item.target_type === "consultation_service");
  const pendingNew = serviceChanges.filter((item) => !item.target_id && OPEN.has(item.status));
  const returnedNew = serviceChanges.filter(
    (item) =>
      !item.target_id &&
      item.status === "rejected" &&
      item.decided_at !== null &&
      openedAt - new Date(item.decided_at).getTime() < RECENT_MS,
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex max-w-[65ch] flex-col gap-2 text-sm leading-6 text-fg-muted">
          <p className="m-0">
            مدة كل جلسة {profile.data?.session_minutes ?? "—"} دقيقة لكل الاستشارات (تُغيَّر من الإعدادات). يحجز العميل جلسة أو عدة
            جلسات متتالية من مواعيدك في التقويم، ويُحتسب السعر لكل جلسة.
          </p>
          <p className="m-0">
            الاستشارة الجديدة وتعديل العنوان أو الوصف أو السعر تُرسل لمراجعة فريق ماستري قبل ظهورها للعملاء. الإيقاف والتفعيل والحذف
            تُطبَّق فورًا.
          </p>
        </div>
        {creating ? null : (
          <button type="button" onClick={() => setCreating(true)} className="ma-btn ma-btn--primary ma-btn--sm gap-2">
            <Plus aria-hidden="true" className="size-4" />
            اقتراح استشارة جديدة
          </button>
        )}
      </div>

      {creating ? <ServiceDraftForm initial={fieldsOf(null)} onDone={() => setCreating(false)} /> : null}

      {pendingNew.length || returnedNew.length ? (
        <section aria-labelledby="new-services" className="flex flex-col gap-3">
          <h2 id="new-services" className="m-0 text-base font-bold">استشارات جديدة اقترحتها</h2>
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {pendingNew.map((request) => (
              <li key={request.change_request_id}>
                <NewServiceCard request={request} />
              </li>
            ))}
            {returnedNew.map((request) => (
              <li key={request.change_request_id}>
                <NewServiceCard request={request} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {services.isPending ? <Skeleton className="h-32" /> : null}
      {services.isError ? <p className="m-0 text-sm text-fg-muted">تعذّر تحميل الاستشارات.</p> : null}
      {services.isSuccess && services.data.length === 0 && !creating && !pendingNew.length ? (
        <p className="m-0 text-sm text-fg-muted">لا توجد لك استشارات معروضة بعد. اقترح استشارة جديدة لتراجعها ماستري وتنشرها.</p>
      ) : null}
      {services.isSuccess && services.data.length > 0 ? (
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {services.data.map((service) => (
            <li key={service.service_id}>
              <ServiceRow service={service} requests={serviceChanges.filter((item) => item.target_id?.toLowerCase() === service.service_id.toLowerCase())} />
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/** A proposed new consultation: still a draft, waiting for review, or sent back with a note. */
function NewServiceCard({ request }: { request: ExpertChangeRequest }) {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const fields = fieldsOf(request.payload);
  const returned = request.status === "rejected";
  const withdraw = useMutation({
    mutationFn: () => cancelExpertDraft(request.change_request_id),
    onSettled: () => void queryClient.invalidateQueries({ queryKey: expertChangeKeys.all }),
  });

  if (editing) {
    // A returned proposal starts a new draft from it; an open one is edited in place.
    return <ServiceDraftForm request={returned ? undefined : request} initial={fields} onDone={() => setEditing(false)} />;
  }
  return (
    <article className="flex flex-col gap-3 rounded-panel border border-dashed border-line-strong bg-surface p-5">
      <div className="flex flex-wrap items-center gap-2">
        <StatusPill status={request.status} />
        <span className="text-sm text-fg-muted">{priceText(fields.price_amount)} للجلسة</span>
      </div>
      <h3 className="m-0 text-base font-bold"><bdi>{fields.title}</bdi></h3>
      {fields.short_description ? <p className="m-0 text-sm text-fg-muted">{fields.short_description}</p> : null}
      {returned && request.decision_note ? (
        <div className="ma-alert ma-alert--warning" role="note">
          <p className="ma-alert__text"><strong>ملاحظة فريق ماستري:</strong> {request.decision_note}</p>
        </div>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setEditing(true)} className="ma-btn ma-btn--soft ma-btn--sm gap-1.5">
          <Pencil aria-hidden className="size-4" />
          {returned ? "تعديل وإعادة الإرسال" : "تعديل"}
        </button>
        {returned ? null : (
          <button type="button" onClick={() => withdraw.mutate()} disabled={withdraw.isPending} className="ma-btn ma-btn--ghost ma-btn--sm">
            {request.status === "submitted" ? "سحب من المراجعة" : "حذف المسودة"}
          </button>
        )}
      </div>
      {withdraw.isError ? <p role="alert" className="m-0 text-sm text-fg-muted">{draftErrorMessage(withdraw.error)}</p> : null}
    </article>
  );
}

function ServiceRow({ service, requests }: { service: ExpertService; requests: ExpertChangeRequest[] }) {
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<"view" | "edit" | "delete">("view");
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: consultationKeys.all });
    void queryClient.invalidateQueries({ queryKey: expertChangeKeys.all });
  };
  const toggle = useMutation({
    mutationFn: () => updateExpertService(service.service_id, { is_active: !service.is_active }),
    onSettled: refresh,
  });
  const remove = useMutation({
    mutationFn: () => deleteExpertService(service.service_id),
    onSettled: refresh,
  });
  const withdraw = useMutation({
    mutationFn: (id: string) => cancelExpertDraft(id),
    onSettled: refresh,
  });

  const live = liveFields(service);
  const open = requests.find((item) => OPEN.has(item.status)) ?? null;
  const decided = newest(requests.filter((item) => !OPEN.has(item.status) && item.status !== "cancelled"));
  const lastDecision = !open && decided && decided.status !== "approved" ? decided : null;

  if (mode === "edit") {
    return <ServiceDraftForm serviceId={service.service_id} request={open ?? undefined} initial={open ? fieldsOf(open.payload) : live} onDone={() => setMode("view")} />;
  }

  return (
    <article className="flex flex-col gap-4 rounded-panel border border-line-strong bg-surface p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className={service.is_active ? "ma-tag ma-tag--green" : "ma-tag ma-tag--soft"}>
              {service.is_active ? "معروضة للحجز" : "متوقفة"}
            </span>
            <span className="text-sm text-fg-muted">
              {priceText(service.price_amount)} · {service.duration_minutes} دقيقة للجلسة
            </span>
          </div>
          <h3 className="m-0 text-base font-bold">{service.title ?? service.slug}</h3>
          {service.short_description ? <p className="m-0 text-sm text-fg-muted">{service.short_description}</p> : null}
          <p className="m-0 text-xs text-fg-muted">
            {formatNumber(service.bookings_count)} حجز
            {service.created_at ? ` · أُضيفت ${formatDate(service.created_at)}` : null}
          </p>
        </div>
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => toggle.mutate()} disabled={toggle.isPending} className="ma-btn ma-btn--soft ma-btn--sm disabled:opacity-50">
            {service.is_active ? "إيقاف" : "تفعيل"}
          </button>
          <button
            type="button"
            onClick={() => setMode("edit")}
            aria-label={`تعديل ${service.title ?? "الاستشارة"}`}
            className="ma-btn ma-btn--bare ma-btn--icon size-9 min-h-9"
          >
            <Pencil aria-hidden="true" className="size-4" />
          </button>
          <button
            type="button"
            onClick={() => setMode("delete")}
            aria-label={`حذف ${service.title ?? "الاستشارة"}`}
            className="ma-btn ma-btn--bare ma-btn--icon size-9 min-h-9"
          >
            <Trash2 aria-hidden="true" className="size-4" />
          </button>
        </div>
      </div>

      {open ? (
        <div className="flex flex-wrap items-center gap-2 rounded-ctl bg-surface-alt p-3 text-sm">
          <StatusPill status={open.status} />
          <span className="min-w-0 flex-1">
            تعديل مقترح على {changedLabels(live, fieldsOf(open.payload)).join("، ") || "الاستشارة"}. يبقى المعروض الآن كما هو حتى الاعتماد.
          </span>
          <button type="button" onClick={() => setMode("edit")} className="ma-btn ma-btn--soft ma-btn--sm">متابعة التعديل</button>
          <button type="button" onClick={() => withdraw.mutate(open.change_request_id)} disabled={withdraw.isPending} className="ma-btn ma-btn--ghost ma-btn--sm">
            {open.status === "submitted" ? "سحب" : "حذف المسودة"}
          </button>
        </div>
      ) : null}
      {lastDecision?.status === "rejected" ? (
        <div className="ma-alert ma-alert--warning" role="note">
          <p className="ma-alert__text"><strong>أعاد فريق ماستري آخر تعديل مع ملاحظة:</strong> {lastDecision.decision_note}</p>
        </div>
      ) : null}
      {lastDecision?.status === "stale" ? (
        <div className="ma-alert ma-alert--info" role="note">
          <p className="ma-alert__text">تغيّرت الاستشارة قبل اعتماد تعديلك السابق، فلم يُطبَّق. عدّلها من جديد إن أردت.</p>
        </div>
      ) : null}

      {mode === "delete" ? (
        <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3 text-sm">
          <span>
            {service.bookings_count > 0
              ? "لهذه الاستشارة حجوزات، لذا ستُوقف وتُخفى بدلاً من حذفها. متابعة؟"
              : "حذف هذه الاستشارة نهائياً؟"}
            {open ? " وسيُسحب تعديلها المقترح." : ""}
          </span>
          <button
            type="button"
            onClick={() => {
              setMode("view");
              remove.mutate();
            }}
            className="ma-btn ma-btn--secondary ma-btn--sm"
          >
            {service.bookings_count > 0 ? "إيقاف" : "حذف"}
          </button>
          <button type="button" onClick={() => setMode("view")} className="ma-btn ma-btn--ghost ma-btn--sm">
            تراجع
          </button>
        </div>
      ) : null}
      {remove.data?.outcome === "archived" ? (
        <p role="status" className="m-0 text-sm text-fg-muted">
          أُوقفت الاستشارة لأنها مرتبطة بحجوزات أو طلبات سابقة.
        </p>
      ) : null}
      {toggle.isError || remove.isError || withdraw.isError ? (
        <p role="alert" className="m-0 text-sm text-fg-muted">
          تعذّر الحفظ. حدّث الصفحة وحاول مجدداً.
        </p>
      ) : null}
    </article>
  );
}

/**
 * A new consultation or an edit to one, as a draft: «حفظ مسودة» keeps it private, «إرسال للمراجعة» sends it to a
 * Mastery admin. Nothing customers see changes before approval.
 */
function ServiceDraftForm({
  serviceId,
  request,
  initial,
  onDone,
}: {
  serviceId?: string;
  request?: ExpertChangeRequest;
  initial: ServiceFields;
  onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const ids = { title: useId(), short: useId(), description: useId(), price: useId() };
  const [title, setTitle] = useState(initial.title);
  const [short, setShort] = useState(initial.short_description ?? "");
  const [description, setDescription] = useState(initial.description ?? "");
  const [price, setPrice] = useState(initial.price_amount);

  const save = useMutation({
    mutationFn: async (send: boolean) => {
      const payload = {
        title: title.trim(),
        short_description: short.trim() || null,
        description: description.trim() || null,
        price_amount: price.trim(),
      };
      const saved = request
        ? await updateExpertDraft(request.change_request_id, { payload, revision: request.revision })
        : await saveExpertDraft({ target_type: "consultation_service", target_id: serviceId ?? null, payload });
      return send ? submitExpertDraft(saved.change_request_id) : saved;
    },
    onSuccess: onDone,
    onSettled: () => void queryClient.invalidateQueries({ queryKey: expertChangeKeys.all }),
  });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    save.mutate(submitter?.value === "send");
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4 rounded-panel border border-accent bg-surface p-5">
      <div className="flex flex-col gap-1">
        <h3 className="m-0 text-base font-bold">{serviceId ? "تعديل الاستشارة" : "استشارة جديدة"}</h3>
        <p className="m-0 text-xs text-fg-muted">
          {serviceId
            ? "يبقى المعروض للعملاء كما هو حتى يعتمد فريق ماستري تعديلك. السعر الجديد يسري على الحجوزات الجديدة فقط."
            : "تظهر الاستشارة للحجز بعد اعتماد فريق ماستري."}
          {request?.status === "submitted" ? " تعديلها الآن يعيدها مسودة حتى ترسلها مجددًا." : ""}
        </p>
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={ids.title} className="text-sm font-bold">العنوان</label>
        <input
          id={ids.title}
          required
          minLength={3}
          maxLength={200}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          className="ma-input"
        />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={ids.short} className="text-sm font-bold">وصف مختصر</label>
        <input id={ids.short} maxLength={500} value={short} onChange={(event) => setShort(event.target.value)} className="ma-input" />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={ids.description} className="text-sm font-bold">التفاصيل</label>
        <textarea
          id={ids.description}
          maxLength={8000}
          rows={4}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          className="ma-input"
        />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={ids.price} className="text-sm font-bold">سعر الجلسة (USD)</label>
        <input
          id={ids.price}
          required
          type="number"
          inputMode="decimal"
          min={0}
          max={100000}
          step="0.01"
          dir="ltr"
          value={price}
          onChange={(event) => setPrice(event.target.value)}
          className="ma-input w-40 tabular-nums"
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="submit" value="send" disabled={save.isPending} className="ma-btn ma-btn--primary ma-btn--sm disabled:opacity-50">
          إرسال للمراجعة
        </button>
        <button type="submit" value="save" disabled={save.isPending} className="ma-btn ma-btn--soft ma-btn--sm disabled:opacity-50">
          حفظ مسودة
        </button>
        <button type="button" onClick={onDone} className="ma-btn ma-btn--ghost ma-btn--sm">تراجع</button>
      </div>
      {save.isError ? <p role="alert" className="m-0 text-sm text-fg-muted">{draftErrorMessage(save.error)}</p> : null}
    </form>
  );
}
