"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Loader2, Pencil, Plus, Trash2, X } from "lucide-react";
import { useState, type FormEvent } from "react";

import { textDir } from "@/components/content/bidi";
import { ApiError } from "@/lib/api/client";
import {
  addExpertMemory,
  confirmExpertMemory,
  editExpertMemory,
  expertWorkspaceKeys,
  expertWorkspaceQueries,
  forgetAllExpertMemory,
  forgetExpertMemory,
  setExpertMemoryEnabled,
  type ExpertMemoryItem,
  type ExpertMemoryKind,
} from "@/lib/api/expert-workspace";

const KIND_LABEL: Record<ExpertMemoryKind, string> = {
  audience: "جمهورك",
  focus: "تركيزك الآن",
  preference: "تفضيل",
  style: "أسلوب الكتابة",
};

const KIND_ORDER: ExpertMemoryKind[] = ["style", "audience", "focus", "preference"];

function errorText(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 409) return "وصلت إلى الحد الأقصى. احذف معلومة أولًا.";
    if (error.status === 422) return "اكتب جملة قصيرة واحدة، بلا بيانات تواصل أو كلمات مرور.";
    if (error.status === 404) return "الذاكرة غير متاحة الآن.";
  }
  return "تعذّر الحفظ. حاول مرة أخرى.";
}

/** What the assistant keeps about the expert across conversations: see, correct, confirm, forget, pause. */
export function ExpertMemoryView() {
  const queryClient = useQueryClient();
  const memory = useQuery(expertWorkspaceQueries.agentMemory());
  const [kind, setKind] = useState<ExpertMemoryKind>("style");
  const [text, setText] = useState("");
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);
  const [confirmAll, setConfirmAll] = useState(false);
  const [error, setError] = useState("");

  const refresh = () => queryClient.invalidateQueries({ queryKey: expertWorkspaceKeys.agentMemory() });
  const options = { onSuccess: () => { setError(""); void refresh(); }, onError: (e: unknown) => setError(errorText(e)) };
  const add = useMutation({ mutationFn: () => addExpertMemory(kind, text.trim()), ...options, onSuccess: () => { setText(""); options.onSuccess(); } });
  const edit = useMutation({ mutationFn: (v: { id: string; text: string }) => editExpertMemory(v.id, v.text), ...options, onSuccess: () => { setEditing(null); options.onSuccess(); } });
  const confirm = useMutation({ mutationFn: confirmExpertMemory, ...options });
  const forget = useMutation({ mutationFn: forgetExpertMemory, ...options });
  const forgetAll = useMutation({ mutationFn: forgetAllExpertMemory, ...options, onSuccess: () => { setConfirmAll(false); options.onSuccess(); } });
  const pause = useMutation({ mutationFn: setExpertMemoryEnabled, ...options });

  if (memory.isPending) {
    return (
      <p className="m-0 flex items-center gap-2 text-sm text-fg-muted">
        <Loader2 aria-hidden="true" className="size-4 animate-spin fill-none" /> جارٍ التحميل…
      </p>
    );
  }
  if (memory.isError || !memory.data) {
    return <p className="m-0 text-sm text-fg-muted">الذاكرة غير متاحة الآن.</p>;
  }

  const { enabled, items, limit } = memory.data;
  const onAdd = (event: FormEvent) => {
    event.preventDefault();
    if (text.trim().length >= 2 && !add.isPending) add.mutate();
  };

  return (
    <div className="flex flex-col gap-4">
      <p className="m-0 text-sm leading-7 text-fg-muted">
        يتذكّر المساعد ما يفيده في الكتابة لك عبر المحادثات: أسلوبك وجمهورك وما تعمل عليه. لا يحفظ بيانات تواصل، ويمكنك تصحيح أي معلومة أو حذفها.
      </p>

      <label className="flex items-center justify-between gap-3 rounded-ctl border border-line bg-surface-alt px-3 py-2 text-sm text-fg">
        <span>{enabled ? "التعلّم من محادثاتك مفعّل" : "التعلّم متوقف: لا يحفظ المساعد شيئًا ولا يستخدم ما حفظه"}</span>
        <input
          type="checkbox"
          role="switch"
          checked={enabled}
          disabled={pause.isPending}
          onChange={(event) => pause.mutate(event.target.checked)}
          className="size-4 accent-[var(--color-accent)]"
        />
      </label>

      {error ? (
        <p role="alert" className="m-0 rounded-ctl bg-danger/10 px-3 py-2 text-sm text-danger">
          {error}
        </p>
      ) : null}

      {items.length === 0 ? (
        <p className="m-0 text-sm text-fg-muted">لا يتذكّر المساعد شيئًا عنك بعد.</p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {items.map((item) => (
            <MemoryRow
              key={item.memory_id}
              item={item}
              editing={editing?.id === item.memory_id ? editing.text : null}
              busy={edit.isPending || confirm.isPending || forget.isPending}
              onEdit={(value) => setEditing(value == null ? null : { id: item.memory_id, text: value })}
              onSave={() => editing && editing.text.trim().length >= 2 && edit.mutate({ id: item.memory_id, text: editing.text.trim() })}
              onConfirm={() => confirm.mutate(item.memory_id)}
              onForget={() => forget.mutate(item.memory_id)}
            />
          ))}
        </ul>
      )}

      {items.length < limit ? (
        <form onSubmit={onAdd} className="flex flex-col gap-2 rounded-ctl border border-dashed border-line p-3">
          <p className="m-0 text-xs font-semibold text-fg">أخبر المساعد بشيء يتذكّره</p>
          <div className="flex gap-2">
            <select
              value={kind}
              onChange={(event) => setKind(event.target.value as ExpertMemoryKind)}
              aria-label="نوع المعلومة"
              className="ma-input w-32 shrink-0 text-sm"
            >
              {KIND_ORDER.map((k) => (
                <option key={k} value={k}>
                  {KIND_LABEL[k]}
                </option>
              ))}
            </select>
            <input
              value={text}
              onChange={(event) => setText(event.target.value.slice(0, 300))}
              dir={text ? textDir(text) : "rtl"}
              placeholder="مثال: أكتب بلهجة سعودية بسيطة"
              aria-label="المعلومة"
              className="ma-input min-w-0 flex-1 text-sm"
            />
            <button type="submit" disabled={text.trim().length < 2 || add.isPending} aria-label="إضافة" className="ma-btn ma-btn--primary ma-btn--icon size-10">
              {add.isPending ? <Loader2 aria-hidden="true" className="size-4 animate-spin fill-none" /> : <Plus aria-hidden="true" className="size-4 fill-none" />}
            </button>
          </div>
        </form>
      ) : null}

      {items.length ? (
        confirmAll ? (
          <div className="flex flex-wrap items-center gap-2 rounded-ctl bg-danger/10 px-3 py-2 text-sm text-danger">
            <span className="flex-1">سيُحذف كل ما يتذكّره المساعد وملخّصات محادثاتك. متأكد؟</span>
            <button type="button" disabled={forgetAll.isPending} onClick={() => forgetAll.mutate()} className="ma-btn ma-btn--sm bg-danger text-white hover:bg-danger/90">
              احذف الكل
            </button>
            <button type="button" onClick={() => setConfirmAll(false)} className="ma-btn ma-btn--bare ma-btn--sm">
              إلغاء
            </button>
          </div>
        ) : (
          <button type="button" onClick={() => setConfirmAll(true)} className="self-start text-xs text-danger underline-offset-4 hover:underline">
            انسَ كل شيء
          </button>
        )
      ) : null}
    </div>
  );
}

function MemoryRow({
  item,
  editing,
  busy,
  onEdit,
  onSave,
  onConfirm,
  onForget,
}: {
  item: ExpertMemoryItem;
  editing: string | null;
  busy: boolean;
  onEdit: (value: string | null) => void;
  onSave: () => void;
  onConfirm: () => void;
  onForget: () => void;
}) {
  const pending = item.status === "pending_confirm";
  return (
    <li className="flex flex-col gap-1.5 rounded-ctl border border-line bg-surface px-3 py-2">
      <div className="flex items-center gap-2 text-xs text-fg-muted">
        <span className="rounded-full bg-accent/10 px-2 py-0.5 text-accent">{KIND_LABEL[item.kind]}</span>
        {pending ? <span>استنتاج من المساعد، لا يستخدمه قبل تأكيدك</span> : item.source === "expert" ? <span>أضفتها أنت</span> : null}
      </div>
      {editing != null ? (
        <div className="flex gap-2">
          <input
            value={editing}
            onChange={(event) => onEdit(event.target.value.slice(0, 300))}
            dir={textDir(editing || item.text)}
            aria-label="تعديل المعلومة"
            className="ma-input min-w-0 flex-1 text-sm"
          />
          <button type="button" disabled={busy || editing.trim().length < 2} onClick={onSave} aria-label="حفظ" className="ma-btn ma-btn--primary ma-btn--icon size-9">
            <Check aria-hidden="true" className="size-4 fill-none" />
          </button>
          <button type="button" onClick={() => onEdit(null)} aria-label="إلغاء" className="ma-btn ma-btn--bare ma-btn--icon size-9">
            <X aria-hidden="true" className="size-4 fill-none" />
          </button>
        </div>
      ) : (
        <div className="flex items-start gap-2">
          <p className="m-0 min-w-0 flex-1 text-sm leading-6 text-fg" dir={textDir(item.text)}>
            {item.text}
          </p>
          {pending ? (
            <button type="button" disabled={busy} onClick={onConfirm} className="ma-btn ma-btn--secondary ma-btn--sm shrink-0">
              صحيح
            </button>
          ) : null}
          <button type="button" disabled={busy} onClick={() => onEdit(item.text)} aria-label="تعديل" className="ma-btn ma-btn--bare ma-btn--icon size-8 shrink-0">
            <Pencil aria-hidden="true" className="size-3.5 fill-none" />
          </button>
          <button type="button" disabled={busy} onClick={onForget} aria-label="انسَ هذه" className="ma-btn ma-btn--bare ma-btn--icon size-8 shrink-0">
            <Trash2 aria-hidden="true" className="size-3.5 fill-none" />
          </button>
        </div>
      )}
    </li>
  );
}
