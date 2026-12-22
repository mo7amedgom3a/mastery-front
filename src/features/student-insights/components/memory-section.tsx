"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Brain, LoaderCircle, Network, RefreshCw, Sparkles } from "lucide-react";
import { MotionConfig } from "motion/react";
import { useId, useState, type FormEvent } from "react";

import { BidiText } from "@/components/content/bidi";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/features/student-study-agent/components/switch";
import {
  addStudentMemory,
  confirmStudentMemory,
  forgetAllStudentMemory,
  forgetStudentMemory,
  getStudentMemoryProfile,
  setStudentMemoryEnabled,
  studentMemoryErrorCode,
  studentMemoryKeys,
  studentMemoryQueries,
  type StudentMemory,
  type StudentMemoryItem,
  type StudentMemoryKind,
  type StudentMemoryOwnKind,
} from "@/lib/api/student-memory";
import { cn } from "@/lib/cn";
import { formatDateTime } from "@/lib/format";

import {
  ChallengeBoard,
  ConfirmDeck,
  GoalsChart,
  KIND_TITLES,
  MemoryActionsProvider,
  MemoryMonitor,
  MindMap,
  Portrait,
  TimeBudget,
} from "./memory-visuals";

export const MEMORY_SECTION_ID = "memory";

const OWN_KIND_LABELS: Record<StudentMemoryOwnKind, { label: string; example: string }> = {
  goal: { label: "هدف", example: "مثال: أريد أن أصبح مدير مبيعات خلال سنة" },
  preference: { label: "تفضيل", example: "مثال: أفضّل الأمثلة العملية والفيديوهات القصيرة" },
  difficulty: { label: "صعوبة", example: "مثال: أجد الإحصاء صعبًا" },
  schedule: { label: "وقت متاح", example: "مثال: ساعتان مساء الجمعة والسبت" },
  background: { label: "خلفية", example: "مثال: أعمل محاسبًا منذ خمس سنوات" },
  constraint: { label: "قيد", example: "مثال: لا أستطيع حضور جلسات مباشرة صباحًا" },
};

/**
 * «ما فهمناه عنك»: everything Mastery's assistants keep about the student, in one place, with a short
 * profile written from it. The student confirms a guess, corrects, deletes, adds, deletes everything or
 * pauses it, and every assistant follows.
 */
export function MemorySection() {
  const queryClient = useQueryClient();
  const memory = useQuery(studentMemoryQueries.list());
  const [error, setError] = useState<string | null>(null);

  const changed = () => {
    setError(null);
    void queryClient.invalidateQueries({ queryKey: studentMemoryKeys.all });
  };
  const failed = (message: string) => () => setError(message);
  const patchItem = (item: StudentMemoryItem) =>
    queryClient.setQueryData<StudentMemory>(studentMemoryKeys.list(), (old) =>
      old ? { ...old, items: old.items.map((current) => (current.memory_id === item.memory_id ? item : current)) } : old,
    );

  const forget = useMutation({ mutationFn: forgetStudentMemory, onSuccess: changed, onError: failed("تعذّر حذف هذه المعلومة. حاول مجددًا.") });
  const confirm = useMutation({
    mutationFn: confirmStudentMemory,
    onSuccess: (item) => {
      patchItem(item);
      changed();
    },
    onError: failed("تعذّر التأكيد. حاول مجددًا."),
  });
  const turn = useMutation({ mutationFn: setStudentMemoryEnabled, onSuccess: changed, onError: failed("تعذّر حفظ التغيير. حاول مجددًا.") });

  // The shared memory is switched off on this backend (404): nothing to show.
  if (memory.isError && studentMemoryErrorCode(memory.error) === "disabled") return null;

  const data = memory.data;
  const pending = data?.items.filter((item) => item.status === "pending_confirm") ?? [];
  const known = data?.items.filter((item) => item.status === "active") ?? [];
  const busy = forget.isPending || confirm.isPending || turn.isPending;
  const actions = { busy, forget: forget.mutate, confirm: confirm.mutate, edited: changed };

  return (
    <MotionConfig reducedMotion="user">
    <section
      id={MEMORY_SECTION_ID}
      aria-labelledby="memory-section-title"
      className="flex scroll-mt-24 flex-col gap-5 rounded-panel border border-line-strong p-5 md:p-6"
    >
      <header className="flex min-w-0 items-start gap-3">
        <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full bg-(--fill-soft) text-fg">
          <Brain className="size-5" />
        </span>
        <div className="flex min-w-0 flex-col gap-1">
          <h2 id="memory-section-title" className="m-0 text-lg leading-8 font-bold md:text-xl">
            ما فهمناه عنك
          </h2>
          <p className="m-0 text-sm leading-6 text-fg-muted">
            ما تعلّمه مساعدو ماستري عنك من محادثاتك: ماستري الذكي والمستشار ومخطِّط المسار. يستخدمونه جميعًا ليجيبوك بما يناسبك دون أن يسألوك من جديد.
          </p>
        </div>
      </header>

      {memory.isPending ? (
        <div role="status" className="flex flex-col gap-3">
          <span className="sr-only">جارٍ تحميل ما فهمناه عنك…</span>
          <Skeleton className="h-20" />
          <Skeleton className="h-40" />
        </div>
      ) : !data ? (
        <div className="flex flex-col items-start gap-3">
          <p className="m-0 text-sm leading-6">تعذّر تحميل ما فهمناه عنك.</p>
          <Button size="sm" variant="secondary" onClick={() => void memory.refetch()} disabled={memory.isFetching}>
            إعادة المحاولة
          </Button>
        </div>
      ) : (
        <>
          {data.enabled && known.length >= 2 ? <ProfileCard /> : null}

          <Switch
            label="يتذكّر المساعدون ما يفهمونه عنك"
            hint={
              data.enabled
                ? "يحفظون أهدافك وما تفضّله وما تجده صعبًا عندما تذكره في المحادثة."
                : "متوقف: لا يحفظ أي مساعد شيئًا جديدًا ولا يستخدم ما أدناه. يبقى المحفوظ حتى تحذفه."
            }
            checked={data.enabled}
            onChange={(on) => turn.mutate(on)}
          />

          {error ? (
            <p role="alert" className="m-0 text-sm text-danger">
              {error}
            </p>
          ) : null}

          {known.length === 0 && pending.length === 0 ? (
            <p className="m-0 rounded-ctl bg-(--fill-soft) px-4 py-3 text-sm leading-6">
              {data.enabled ? "لم نفهم شيئًا عنك بعد. حدّث ماستري الذكي أو المستشار عن هدفك، أو أضفه هنا." : "لا شيء محفوظ."}
            </p>
          ) : (
            <MemoryActionsProvider value={actions}>
              <MemoryMonitor known={known} pending={pending} />
              {pending.length > 0 ? <ConfirmDeck items={pending} /> : null}
              <MemoryBoard known={known} dimmed={!data.enabled} />
            </MemoryActionsProvider>
          )}

          {data.enabled ? <AddMemory ownKinds={data.own_kinds} onAdded={changed} /> : null}

          <ForgetAll count={data.items.length} onDone={changed} />

          <p className="m-0 border-t border-line pt-4 text-[13px] leading-6 text-fg-muted">
            لا يؤثر ما فهمناه عنك في درجاتك أو شهاداتك، ولا يراه أحد غيرك وغير مساعدي ماستري.
          </p>
        </>
      )}
    </section>
    </MotionConfig>
  );
}

function ProfileCard() {
  const queryClient = useQueryClient();
  const profile = useQuery(studentMemoryQueries.profile());
  const refresh = useMutation({
    mutationFn: () => getStudentMemoryProfile(true),
    onSuccess: (data) => queryClient.setQueryData(studentMemoryKeys.profile(), data),
  });

  if (profile.isPending) {
    return (
      <div role="status" className="flex flex-col gap-2 rounded-photo border border-line bg-surface-alt p-4">
        <span className="sr-only">جارٍ كتابة ملخص ما فهمناه عنك…</span>
        <Skeleton className="h-4 w-1/3" />
        <Skeleton className="h-12" />
      </div>
    );
  }
  const data = profile.data;
  if (profile.isError || !data?.text) return null;
  return (
    <div className="flex flex-col gap-2 rounded-photo border border-line bg-surface-alt p-4">
      <div className="flex items-center justify-between gap-3">
        <p className="m-0 flex items-center gap-2 text-[13px] font-semibold text-fg-muted">
          <Sparkles aria-hidden="true" className="size-4 fill-none" />
          باختصار
        </p>
        <Button variant="ghost" size="sm" onClick={() => refresh.mutate()} disabled={refresh.isPending} aria-label="أعد كتابة الملخص">
          <RefreshCw aria-hidden="true" className={cn("size-4 fill-none", refresh.isPending && "animate-spin")} />
          تحديث
        </Button>
      </div>
      <BidiText text={data.text} className="text-[15px] leading-7" />
      <p className="m-0 text-xs text-fg-muted">
        مكتوب آليًا مما يلي فقط{data.generated_at ? ` · ${formatDateTime(data.generated_at)}` : ""}
        {refresh.isError ? " · تعذّر التحديث الآن." : null}
      </p>
    </div>
  );
}

/** Each kind in the visual that fits it; a card is left out when it has nothing to show. */
function MemoryBoard({ known, dimmed }: { known: StudentMemoryItem[]; dimmed: boolean }) {
  const of = (...kinds: StudentMemoryKind[]) => known.filter((item) => kinds.includes(item.kind));
  const goals = of("goal");
  const strengths = of("strength");
  const challenges = of("pain_point", "weakness", "difficulty");
  const time = of("schedule", "budget");
  const portrait = of("preference", "background", "constraint");
  return (
    <div className={cn("grid gap-4 lg:grid-cols-12", dimmed && "opacity-70")}>
      {goals.length ? (
        <div className={cn("min-w-0", strengths.length ? "lg:col-span-6" : "lg:col-span-12")}>
          <GoalsChart items={goals} />
        </div>
      ) : null}
      {strengths.length ? (
        <div className={cn("min-w-0", goals.length ? "lg:col-span-6" : "lg:col-span-12")}>
          <MindMap
            id="memory-strengths"
            title={KIND_TITLES.strength}
            subtitle="خريطة ما تُحسنه كما لاحظه المساعدون. اختر فرعًا لتصحيحه أو حذفه."
            centre="أنت"
            items={strengths}
            color="green"
            icon={Network}
          />
        </div>
      ) : null}
      {challenges.length ? <ChallengeBoard items={challenges} className={time.length ? "lg:col-span-7" : "lg:col-span-12"} /> : null}
      {time.length ? <TimeBudget items={time} className={challenges.length ? "lg:col-span-5" : "lg:col-span-12"} /> : null}
      {portrait.length ? <Portrait items={portrait} className="lg:col-span-12" /> : null}
    </div>
  );
}

function AddMemory({ ownKinds, onAdded }: { ownKinds: StudentMemoryOwnKind[]; onAdded: () => void }) {
  const id = useId();
  const [kind, setKind] = useState<StudentMemoryOwnKind>(ownKinds[0] ?? "goal");
  const [text, setText] = useState("");
  const add = useMutation({
    mutationFn: () => addStudentMemory({ kind, text: text.trim() }),
    onSuccess: () => {
      setText("");
      onAdded();
    },
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (text.trim().length >= 2 && !add.isPending) add.mutate();
  };
  const code = add.isError ? studentMemoryErrorCode(add.error) : null;
  const error = !add.isError
    ? null
    : code === "memory_not_allowed"
      ? "لا يمكن حفظ هذا. اكتب جملة قصيرة عنك، من دون بريد أو أرقام تواصل."
      : code === "memory_full"
        ? "وصلت إلى الحد الأقصى. احذف معلومة أولًا."
        : "تعذّر الحفظ. حاول مجددًا.";

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 border-t border-line pt-4">
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="ma-field sm:w-40 sm:shrink-0">
          <label htmlFor={`${id}-kind`} className="ma-label">
            النوع
          </label>
          <select id={`${id}-kind`} className="ma-select" value={kind} onChange={(event) => setKind(event.target.value as StudentMemoryOwnKind)}>
            {ownKinds.map((value) => (
              <option key={value} value={value}>
                {OWN_KIND_LABELS[value].label}
              </option>
            ))}
          </select>
        </div>
        <div className="ma-field min-w-0 flex-1">
          <label htmlFor={`${id}-text`} className="ma-label">
            أضف ما تريد أن يعرفه المساعدون عنك
          </label>
          <input
            id={`${id}-text`}
            className="ma-input"
            value={text}
            maxLength={300}
            placeholder={OWN_KIND_LABELS[kind]?.example}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-error` : undefined}
            onChange={(event) => {
              setText(event.target.value);
              if (add.isError) add.reset();
            }}
          />
        </div>
      </div>
      {error ? (
        <p id={`${id}-error`} role="alert" className="m-0 text-sm text-danger">
          {error}
        </p>
      ) : null}
      <Button type="submit" size="sm" className="self-start" disabled={text.trim().length < 2 || add.isPending}>
        إضافة
      </Button>
    </form>
  );
}

function ForgetAll({ count, onDone }: { count: number; onDone: () => void }) {
  const [asking, setAsking] = useState(false);
  const clear = useMutation({
    mutationFn: forgetAllStudentMemory,
    onSuccess: () => {
      setAsking(false);
      onDone();
    },
  });
  if (count === 0) return null;
  if (!asking) {
    return (
      <Button size="sm" variant="ghost" className="-ms-3 self-start" onClick={() => setAsking(true)}>
        احذف كل ما فهمناه عنك
      </Button>
    );
  }
  return (
    <div className="flex flex-col gap-2 rounded-ctl bg-(--fill-soft) p-3 text-sm">
      <p className="m-0">سيُحذف كل ما يتذكّره المساعدون عنك، وملخصات محادثاتك السابقة، نهائيًا. متأكد؟</p>
      {clear.isError ? (
        <p role="alert" className="m-0 text-danger">
          تعذّر الحذف. حاول مجددًا.
        </p>
      ) : null}
      <div className="flex gap-2">
        <Button size="sm" variant="secondary" disabled={clear.isPending} onClick={() => clear.mutate()}>
          {clear.isPending ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : null}
          نعم، احذف الكل
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setAsking(false)}>
          إلغاء
        </Button>
      </div>
    </div>
  );
}
