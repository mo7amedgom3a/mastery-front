"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, Pencil, Plus, Shuffle, TicketPercent } from "lucide-react";
import { useId, useState, type FormEvent } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { ApiError } from "@/lib/api/client";
import {
  cancelExpertDraft,
  expertChangeKeys,
  expertChangeQueries,
  saveExpertDraft,
  submitExpertDraft,
  updateExpertDraft,
  type ExpertChangeRequest,
} from "@/lib/api/expert-changes";
import {
  expertWorkspaceKeys,
  expertWorkspaceQueries,
  stopExpertCoupon,
  type CouponKind,
  type CouponProduct,
  type CouponRequestPayload,
  type ExpertCoupon,
  type ExpertCouponStatus,
} from "@/lib/api/expert-workspace";
import { formatDate, formatMoney, formatNumber } from "@/lib/format";

import { StatusPill } from "./changes-page";
import { draftErrorMessage } from "./drafts/use-expert-draft";

const OPEN = new Set(["draft", "submitted"]);
const RECENT_MS = 30 * 24 * 60 * 60 * 1000;
const CODE_PATTERN = "[A-Za-z0-9][A-Za-z0-9_\\-]{2,39}";

const STATUS: Record<ExpertCouponStatus, { label: string; tone: string }> = {
  live: { label: "يعمل", tone: "ma-tag ma-tag--green" },
  scheduled: { label: "يبدأ لاحقاً", tone: "ma-tag ma-tag--soft" },
  paused: { label: "متوقف", tone: "ma-tag ma-tag--soft" },
  expired: { label: "انتهت مدته", tone: "ma-tag ma-tag--soft" },
  used_up: { label: "نفدت استخداماته", tone: "ma-tag ma-tag--yellow" },
  archived: { label: "مؤرشف", tone: "ma-tag ma-tag--soft" },
};

function discountText(kind: CouponKind | string, value: string | number): string {
  return kind === "percent" ? `خصم ${Number(value)}٪` : `خصم ${formatMoney(Number(value))}`;
}

function payloadOf(value: Record<string, unknown> | null | undefined): CouponRequestPayload {
  return {
    code: String(value?.code ?? ""),
    kind: value?.kind === "fixed" ? "fixed" : "percent",
    value: String(value?.value ?? ""),
    product_ids: Array.isArray(value?.product_ids) ? (value.product_ids as string[]) : [],
    usage_limit: (value?.usage_limit as number | null) ?? null,
    per_customer_limit: value && "per_customer_limit" in value ? ((value.per_customer_limit as number | null) ?? null) : 1,
    starts_at: (value?.starts_at as string | null) ?? null,
    ends_at: (value?.ends_at as string | null) ?? null,
    note: (value?.note as string | null) ?? null,
  };
}

/** "YYYY-MM-DD" of an ISO instant, in the expert's own timezone, for a date input. */
function dateInput(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/** The start of a picked day, or its last second for an end date, as an ISO instant. */
function isoOf(day: string, endOfDay: boolean): string | null {
  return day ? new Date(`${day}T${endOfDay ? "23:59:59" : "00:00:00"}`).toISOString() : null;
}

function couponError(error: unknown): string {
  if (error instanceof ApiError && error.status === 409 && /already used/i.test(error.message)) {
    return "هذا الكود مستخدم من قبل. اختر كوداً آخر.";
  }
  if (error instanceof ApiError && error.status === 422 && /courses you teach/i.test(error.message)) {
    return "يمكن أن يشمل الكوبون الدورات التي تدرّسها فقط.";
  }
  return draftErrorMessage(error);
}

/**
 * The expert's discount codes. Asking for one is a draft a Mastery admin approves; once approved it works at
 * checkout at once. The expert can stop a code themselves, but a new or changed discount is a new request.
 */
export function ExpertCouponsPage() {
  const coupons = useQuery(expertWorkspaceQueries.coupons());
  const changes = useQuery(expertChangeQueries.list());
  const [creating, setCreating] = useState(false);
  const [openedAt] = useState(() => Date.now());

  const requests = (changes.data ?? []).filter((item) => item.target_type === "coupon");
  const pending = requests.filter((item) => OPEN.has(item.status));
  const returned = requests.filter(
    (item) =>
      (item.status === "rejected" || item.status === "stale") &&
      item.decided_at !== null &&
      openedAt - new Date(item.decided_at).getTime() < RECENT_MS,
  );
  const products = coupons.data?.products ?? [];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <ul className="m-0 flex max-w-[65ch] list-disc flex-col gap-1 ps-5 text-sm leading-6 text-fg-muted">
          <li>اختر الكود ونوع الخصم والدورات التي يشملها، ثم أرسله للمراجعة.</li>
          <li>يعمل الكوبون عند الدفع فور اعتماده من فريق ماستري، ويظهر هنا عدد مرات استخدامه.</li>
          <li>يمكنك إيقاف أي كوبون فوراً. تغيير الخصم أو إعادة التشغيل يكون بطلب جديد.</li>
        </ul>
        {creating || !products.length ? null : (
          <button type="button" onClick={() => setCreating(true)} className="ma-btn ma-btn--primary ma-btn--sm gap-2">
            <Plus aria-hidden="true" className="size-4" />
            طلب كوبون جديد
          </button>
        )}
      </div>

      {coupons.isSuccess && !products.length ? (
        <div className="ma-alert ma-alert--info" role="note">
          <p className="ma-alert__text">لا توجد دورات منشورة تدرّسها بعد، فلا يمكن طلب كوبون الآن.</p>
        </div>
      ) : null}

      {creating ? <CouponRequestForm products={products} initial={payloadOf(null)} onDone={() => setCreating(false)} /> : null}

      {pending.length || returned.length ? (
        <section aria-labelledby="coupon-requests" className="flex flex-col gap-3">
          <h2 id="coupon-requests" className="m-0 text-base font-bold">
            طلبات الكوبونات
          </h2>
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {[...pending, ...returned].map((request) => (
              <li key={request.change_request_id}>
                <CouponRequestCard request={request} products={products} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-labelledby="my-coupons" className="flex flex-col gap-3">
        <h2 id="my-coupons" className="m-0 text-base font-bold">
          كوبوناتي
        </h2>
        {coupons.isPending ? <Skeleton className="h-32" /> : null}
        {coupons.isError ? <p className="m-0 text-sm text-fg-muted">تعذّر تحميل الكوبونات.</p> : null}
        {coupons.isSuccess && coupons.data.coupons.length === 0 ? (
          <div className="flex flex-col items-start gap-2 rounded-panel border border-dashed border-line-strong p-5">
            <TicketPercent aria-hidden="true" className="size-6 text-accent" />
            <p className="m-0 font-bold">لا كوبونات معتمدة بعد</p>
            <p className="m-0 text-sm text-fg-muted">اطلب كوداً لحملتك القادمة، وسيظهر هنا بعد اعتماده.</p>
          </div>
        ) : null}
        {coupons.isSuccess && coupons.data.coupons.length > 0 ? (
          <ul className="m-0 grid list-none gap-3 p-0 lg:grid-cols-2">
            {coupons.data.coupons.map((coupon) => (
              <li key={coupon.promotion_id}>
                <CouponCard coupon={coupon} />
              </li>
            ))}
          </ul>
        ) : null}
      </section>
    </div>
  );
}

function CopyCode({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        void navigator.clipboard?.writeText(code).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1800);
        });
      }}
      aria-label={`نسخ الكود ${code}`}
      className="ma-btn ma-btn--soft ma-btn--sm gap-1.5"
    >
      {copied ? <Check aria-hidden="true" className="size-4" /> : <Copy aria-hidden="true" className="size-4" />}
      <span role="status">{copied ? "نُسخ" : "نسخ"}</span>
    </button>
  );
}

function CouponCard({ coupon }: { coupon: ExpertCoupon }) {
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const stop = useMutation({
    mutationFn: () => stopExpertCoupon(coupon.promotion_id),
    onSettled: () => void queryClient.invalidateQueries({ queryKey: expertWorkspaceKeys.coupons() }),
  });
  const status = STATUS[coupon.status];
  const stoppable = coupon.status === "live" || coupon.status === "scheduled";
  const share = coupon.usage_limit ? Math.min(100, Math.round((coupon.uses / coupon.usage_limit) * 100)) : null;

  return (
    <article className="flex h-full flex-col gap-4 rounded-panel border border-line-strong bg-surface p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className={status.tone}>{status.label}</span>
            <span className="text-sm font-bold">{discountText(coupon.kind, coupon.value)}</span>
          </div>
          <p dir="ltr" className="m-0 text-start font-mono text-2xl font-bold tracking-wider">
            {coupon.code}
          </p>
        </div>
        <CopyCode code={coupon.code} />
      </div>

      <dl className="m-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm">
        <dt className="text-fg-muted">يشمل</dt>
        <dd className="m-0">
          {coupon.products.map((product) => product.title ?? "دورة").join("، ") || "—"}
        </dd>
        <dt className="text-fg-muted">لكل عميل</dt>
        <dd className="m-0">{coupon.per_customer_limit ? `${formatNumber(coupon.per_customer_limit)} مرة` : "بلا حد"}</dd>
        <dt className="text-fg-muted">المدة</dt>
        <dd className="m-0">
          {coupon.starts_at ? `من ${formatDate(coupon.starts_at)} ` : ""}
          {coupon.ends_at ? `حتى ${formatDate(coupon.ends_at)}` : coupon.starts_at ? "بلا نهاية" : "بلا نهاية محددة"}
        </dd>
      </dl>

      <div className="flex flex-col gap-1.5">
        <p className="m-0 text-sm">
          <strong className="tabular-nums">{formatNumber(coupon.uses)}</strong>
          {coupon.usage_limit ? ` من ${formatNumber(coupon.usage_limit)}` : ""} استخدام
          <span className="text-fg-muted">
            {" · "}
            {formatNumber(coupon.customers)} عميل
            {coupon.pending_uses ? ` · ${formatNumber(coupon.pending_uses)} قيد الدفع الآن` : ""}
          </span>
        </p>
        {share !== null ? (
          <div
            role="progressbar"
            aria-label="الاستخدامات"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={share}
            className="h-1.5 overflow-hidden rounded-full bg-surface-alt"
          >
            <div className="h-full rounded-full bg-accent" style={{ width: `${share}%` }} />
          </div>
        ) : null}
      </div>

      {stoppable ? (
        confirming ? (
          <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-line pt-3 text-sm">
            <span>إيقاف الكود الآن؟ لن يقبله الدفع بعد ذلك، وإعادة تشغيله تحتاج طلباً جديداً.</span>
            <button
              type="button"
              onClick={() => {
                setConfirming(false);
                stop.mutate();
              }}
              className="ma-btn ma-btn--secondary ma-btn--sm"
            >
              إيقاف
            </button>
            <button type="button" onClick={() => setConfirming(false)} className="ma-btn ma-btn--ghost ma-btn--sm">
              تراجع
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirming(true)}
            disabled={stop.isPending}
            className="ma-btn ma-btn--ghost ma-btn--sm mt-auto self-start disabled:opacity-50"
          >
            إيقاف الكوبون
          </button>
        )
      ) : null}
      {stop.isError ? (
        <p role="alert" className="m-0 text-sm text-fg-muted">
          تعذّر الإيقاف. حدّث الصفحة وحاول مجدداً.
        </p>
      ) : null}
    </article>
  );
}

/** A coupon asked for: a private draft, waiting for review, or sent back with a note. */
function CouponRequestCard({ request, products }: { request: ExpertChangeRequest; products: CouponProduct[] }) {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const payload = payloadOf(request.payload);
  const closed = !OPEN.has(request.status);
  const withdraw = useMutation({
    mutationFn: () => cancelExpertDraft(request.change_request_id),
    onSettled: () => void queryClient.invalidateQueries({ queryKey: expertChangeKeys.all }),
  });
  const titles = new Map(products.map((product) => [product.product_id.toLowerCase(), product.title]));

  if (editing) {
    // A returned request starts a new draft from it; an open one is edited in place.
    return (
      <CouponRequestForm
        products={products}
        request={closed ? undefined : request}
        initial={payload}
        onDone={() => setEditing(false)}
      />
    );
  }
  return (
    <article className="flex flex-col gap-3 rounded-panel border border-dashed border-line-strong bg-surface p-5">
      <div className="flex flex-wrap items-center gap-2">
        <StatusPill status={request.status} />
        <span className="text-sm font-bold">{discountText(payload.kind, payload.value)}</span>
        <span dir="ltr" className="font-mono text-base font-bold tracking-wider">
          {payload.code}
        </span>
      </div>
      <p className="m-0 text-sm text-fg-muted">
        يشمل: {payload.product_ids.map((id) => titles.get(id.toLowerCase()) ?? "دورة").join("، ")}
        {payload.usage_limit ? ` · حتى ${formatNumber(payload.usage_limit)} استخدام` : ""}
        {payload.ends_at ? ` · حتى ${formatDate(payload.ends_at)}` : ""}
      </p>
      {request.status === "rejected" && request.decision_note ? (
        <div className="ma-alert ma-alert--warning" role="note">
          <p className="ma-alert__text">
            <strong>ملاحظة فريق ماستري:</strong> {request.decision_note}
          </p>
        </div>
      ) : null}
      {request.status === "stale" ? (
        <div className="ma-alert ma-alert--info" role="note">
          <p className="ma-alert__text">لم يُعتمد الطلب لأن شيئاً تغيّر قبل المراجعة. راجعه وأرسله من جديد.</p>
        </div>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setEditing(true)} className="ma-btn ma-btn--soft ma-btn--sm gap-1.5">
          <Pencil aria-hidden className="size-4" />
          {closed ? "تعديل وإعادة الإرسال" : "تعديل"}
        </button>
        {closed ? null : (
          <button type="button" onClick={() => withdraw.mutate()} disabled={withdraw.isPending} className="ma-btn ma-btn--ghost ma-btn--sm">
            {request.status === "submitted" ? "سحب من المراجعة" : "حذف المسودة"}
          </button>
        )}
      </div>
      {withdraw.isError ? (
        <p role="alert" className="m-0 text-sm text-fg-muted">
          {draftErrorMessage(withdraw.error)}
        </p>
      ) : null}
    </article>
  );
}

function randomCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return `MASTERY-${Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join("")}`;
}

/** A new coupon as a draft: «حفظ مسودة» keeps it private, «إرسال للمراجعة» sends it to a Mastery admin. */
function CouponRequestForm({
  products,
  request,
  initial,
  onDone,
}: {
  products: CouponProduct[];
  request?: ExpertChangeRequest;
  initial: CouponRequestPayload;
  onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const ids = { code: useId(), value: useId(), limit: useId(), perCustomer: useId(), starts: useId(), ends: useId(), note: useId() };
  const [code, setCode] = useState(initial.code);
  const [kind, setKind] = useState<CouponKind>(initial.kind);
  const [value, setValue] = useState(initial.value);
  const [selected, setSelected] = useState<Set<string>>(() => new Set(initial.product_ids.map((id) => id.toLowerCase())));
  const [limit, setLimit] = useState(initial.usage_limit ? String(initial.usage_limit) : "");
  const [perCustomer, setPerCustomer] = useState(initial.per_customer_limit ? String(initial.per_customer_limit) : "");
  const [starts, setStarts] = useState(dateInput(initial.starts_at));
  const [ends, setEnds] = useState(dateInput(initial.ends_at));
  const [note, setNote] = useState(initial.note ?? "");
  const [today] = useState(() => dateInput(new Date().toISOString()));
  const allSelected = products.length > 0 && products.every((product) => selected.has(product.product_id.toLowerCase()));

  const save = useMutation({
    mutationFn: async (send: boolean) => {
      const payload: CouponRequestPayload = {
        code: code.trim(),
        kind,
        value: value.trim(),
        product_ids: [...selected],
        usage_limit: limit ? Number(limit) : null,
        per_customer_limit: perCustomer ? Number(perCustomer) : null,
        starts_at: isoOf(starts, false),
        ends_at: isoOf(ends, true),
        note: note.trim() || null,
      };
      const saved = request
        ? await updateExpertDraft(request.change_request_id, { payload, revision: request.revision })
        : await saveExpertDraft({ target_type: "coupon", payload });
      return send ? submitExpertDraft(saved.change_request_id) : saved;
    },
    onSuccess: onDone,
    onSettled: () => void queryClient.invalidateQueries({ queryKey: expertChangeKeys.all }),
  });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selected.size) return;
    const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    save.mutate(submitter?.value === "send");
  };
  const toggle = (id: string) =>
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <form onSubmit={submit} className="flex flex-col gap-5 rounded-panel border border-accent bg-surface p-5">
      <div className="flex flex-col gap-1">
        <h3 className="m-0 text-base font-bold">{request ? "تعديل طلب الكوبون" : "كوبون جديد"}</h3>
        <p className="m-0 text-xs text-fg-muted">
          لا يعمل الكود قبل اعتماد فريق ماستري.
          {request?.status === "submitted" ? " تعديله الآن يعيده مسودة حتى ترسله مجدداً." : ""}
        </p>
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor={ids.code} className="text-sm font-bold">
          الكود
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <input
            id={ids.code}
            required
            dir="ltr"
            pattern={CODE_PATTERN}
            maxLength={40}
            value={code}
            onChange={(event) => setCode(event.target.value.toUpperCase().replace(/\s+/g, ""))}
            placeholder="LINKEDIN20"
            aria-describedby={`${ids.code}-hint`}
            className="ma-input w-60 font-mono tracking-wider"
          />
          <button type="button" onClick={() => setCode(randomCode())} className="ma-btn ma-btn--ghost ma-btn--sm gap-1.5">
            <Shuffle aria-hidden="true" className="size-4" />
            اقتراح كود
          </button>
        </div>
        <p id={`${ids.code}-hint`} className="m-0 text-xs text-fg-muted">
          3–40 حرفاً إنجليزياً أو رقماً أو - أو _. يكتبه العميل عند الدفع.
        </p>
      </div>

      <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
        <legend className="mb-1 p-0 text-sm font-bold">الخصم</legend>
        <div className="flex flex-wrap items-center gap-3">
          <div role="radiogroup" aria-label="نوع الخصم" className="flex rounded-full bg-surface-alt p-0.5">
            {(
              [
                ["percent", "نسبة ٪"],
                ["fixed", "مبلغ ثابت $"],
              ] as const
            ).map(([option, label]) => (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={kind === option}
                onClick={() => setKind(option)}
                className={`h-9 rounded-full px-4 text-xs font-bold ${kind === option ? "border border-line bg-surface text-fg" : "text-fg-muted"}`}
              >
                {label}
              </button>
            ))}
          </div>
          <label htmlFor={ids.value} className="sr-only">
            {kind === "percent" ? "نسبة الخصم" : "مبلغ الخصم بالدولار"}
          </label>
          <input
            id={ids.value}
            required
            type="number"
            inputMode="decimal"
            dir="ltr"
            min={kind === "percent" ? 1 : 0.01}
            max={kind === "percent" ? 100 : 100000}
            step={kind === "percent" ? 1 : 0.01}
            value={value}
            onChange={(event) => setValue(event.target.value)}
            className="ma-input w-28 tabular-nums"
          />
          <span className="text-sm text-fg-muted">{kind === "percent" ? "٪ من سعر الدورة" : "دولار من سعر الدورة"}</span>
        </div>
      </fieldset>

      <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
        <legend className="mb-1 flex w-full items-center justify-between gap-2 p-0 text-sm font-bold">
          الدورات التي يشملها
          <button
            type="button"
            onClick={() => setSelected(allSelected ? new Set() : new Set(products.map((product) => product.product_id.toLowerCase())))}
            className="ma-btn ma-btn--ghost ma-btn--sm"
          >
            {allSelected ? "إلغاء الكل" : "تحديد الكل"}
          </button>
        </legend>
        <ul className="m-0 grid max-h-64 list-none gap-2 overflow-y-auto p-0 sm:grid-cols-2">
          {products.map((product) => {
            const id = product.product_id.toLowerCase();
            return (
              <li key={id}>
                <label className="flex cursor-pointer items-start gap-3 rounded-ctl border border-line p-3 text-sm has-[:checked]:border-accent">
                  <input type="checkbox" checked={selected.has(id)} onChange={() => toggle(id)} className="mt-1 size-4 shrink-0 accent-current" />
                  <span className="flex min-w-0 flex-col">
                    <bdi className="font-bold">{product.title ?? "دورة"}</bdi>
                    {product.is_primary ? null : <span className="text-xs text-fg-muted">تشارك في تدريسها</span>}
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
        {selected.size === 0 ? (
          <p role="status" className="m-0 text-xs text-fg-muted">
            اختر دورة واحدة على الأقل.
          </p>
        ) : null}
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1">
          <label htmlFor={ids.limit} className="text-sm font-bold">
            عدد الاستخدامات الكلي
          </label>
          <input
            id={ids.limit}
            type="number"
            inputMode="numeric"
            dir="ltr"
            min={1}
            max={100000}
            value={limit}
            onChange={(event) => setLimit(event.target.value)}
            placeholder="بلا حد"
            className="ma-input w-40 tabular-nums"
          />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor={ids.perCustomer} className="text-sm font-bold">
            لكل عميل
          </label>
          <input
            id={ids.perCustomer}
            type="number"
            inputMode="numeric"
            dir="ltr"
            min={1}
            max={100}
            value={perCustomer}
            onChange={(event) => setPerCustomer(event.target.value)}
            placeholder="بلا حد"
            className="ma-input w-40 tabular-nums"
          />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor={ids.starts} className="text-sm font-bold">
            يبدأ في (اختياري)
          </label>
          <input
            id={ids.starts}
            type="date"
            min={today}
            value={starts}
            onChange={(event) => setStarts(event.target.value)}
            className="ma-input w-48"
          />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor={ids.ends} className="text-sm font-bold">
            ينتهي في (اختياري)
          </label>
          <input
            id={ids.ends}
            type="date"
            min={starts || today}
            value={ends}
            onChange={(event) => setEnds(event.target.value)}
            className="ma-input w-48"
          />
        </div>
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor={ids.note} className="text-sm font-bold">
          ملاحظة لفريق ماستري (اختياري)
        </label>
        <textarea
          id={ids.note}
          maxLength={1000}
          rows={2}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="مثلاً: حملة على لينكدإن لمتابعيّ خلال شهر يناير"
          className="ma-input"
        />
      </div>

      <div className="flex flex-wrap gap-2">
        <button type="submit" value="send" disabled={save.isPending || !selected.size} className="ma-btn ma-btn--primary ma-btn--sm disabled:opacity-50">
          إرسال للمراجعة
        </button>
        <button type="submit" value="save" disabled={save.isPending || !selected.size} className="ma-btn ma-btn--soft ma-btn--sm disabled:opacity-50">
          حفظ مسودة
        </button>
        <button type="button" onClick={onDone} className="ma-btn ma-btn--ghost ma-btn--sm">
          تراجع
        </button>
      </div>
      {save.isError ? (
        <p role="alert" className="m-0 text-sm text-fg-muted">
          {couponError(save.error)}
        </p>
      ) : null}
    </form>
  );
}
