"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Download, FileText, LoaderCircle, Plus, Trash2, X } from "lucide-react";
import { useRef, useState } from "react";

import { BidiText } from "@/components/content/bidi";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import {
  deleteStudyFile,
  StudyFileError,
  studyFileLink,
  studyKeys,
  uploadStudyFile,
  type StudyFile,
  type StudyFileLimits,
  type StudyFiles,
} from "@/lib/api/study";
import { formatCount, formatNumber } from "@/lib/format";

import { FILE_FORMS, PAGE_FORMS } from "../model/copy";
import { FULL, hasFile, toggleFile, type Everything, type Selection } from "../model/scope";

/** A file read less than this long ago may not be found by a search yet. */
const SETTLING_MS = 2 * 60_000;

/** One upload from this page. `fileId` once its place is reserved; `file` is kept to try again. */
type Upload = { key: string; name: string; share: number; error: string | null; fileId: string | null; file: File | null };

/** The student's own files: upload with progress, what became of each, and a tick for each ready one. */
export function MyFiles({
  data,
  selection,
  all,
  needle,
  tick,
  onChange,
}: {
  data: StudyFiles;
  selection: Selection;
  all: Everything;
  needle: string;
  /** The checkbox style of the course list, so that both lists look alike. */
  tick: string;
  onChange: (selection: Selection | typeof FULL) => void;
}) {
  const queryClient = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [uploads, setUploads] = useState<Upload[]>([]);
  const { limits } = data;
  const accept = limits.extensions.map((extension) => (extension.startsWith(".") ? extension : `.${extension}`));
  const blocked = limits.files_used >= limits.files ? "files_limit" : limits.uploads_today >= limits.uploads ? "uploads_limit" : null;
  // A file being uploaded from this page shows once, as its upload.
  const mine = new Set(uploads.flatMap((item) => (item.fileId ? [item.fileId] : [])));
  const listed = data.files.filter((file) => !mine.has(file.file_id));
  const shown = needle ? listed.filter((file) => file.name.toLowerCase().includes(needle)) : listed;

  const patch = (key: string, change: Partial<Upload>) => setUploads((list) => list.map((item) => (item.key === key ? { ...item, ...change } : item)));
  const upload = async (file: File) => {
    const key = crypto.randomUUID();
    const suffix = file.name.includes(".") ? `.${file.name.split(".").pop()?.toLowerCase()}` : "";
    const refused = !accept.includes(suffix) ? "unsupported" : file.size > limits.max_mb * 1024 * 1024 ? "too_large" : file.size === 0 ? "empty" : null;
    setUploads((list) => [...list, { key, name: file.name, share: 0, error: refused ? uploadError(refused, limits) : null, fileId: null, file: refused ? null : file }]);
    if (!refused) await send(key, file);
  };
  /** First time or again: the same key returns the same file, so trying again does not count another upload. */
  const send = async (key: string, file: File) => {
    patch(key, { error: null, share: 0 });
    try {
      const saved = await uploadStudyFile(file, key, (share) => patch(key, { share }), (fileId) => patch(key, { fileId }));
      queryClient.setQueryData<StudyFiles>(studyKeys.files(), (current) =>
        current ? { ...current, files: [saved, ...current.files.filter((item) => item.file_id !== saved.file_id)] } : current,
      );
      setUploads((list) => list.filter((item) => item.key !== key));
    } catch (error) {
      const code = error instanceof StudyFileError ? error.code : "";
      // Only a failed transfer is worth trying again; a refusal stays refused.
      patch(key, { error: uploadError(code, limits), ...(code === "upload_failed" || code === "" ? {} : { file: null }) });
    } finally {
      // The counts changed either way: a refused or broken upload may still have used one of today's.
      void queryClient.invalidateQueries({ queryKey: studyKeys.files() });
    }
  };

  return (
    <section aria-labelledby="study-my-files" className="flex flex-col gap-1 border-b border-line pb-3">
      <div className="flex min-h-11 items-center justify-between gap-2">
        <h3 id="study-my-files" className="m-0 text-sm leading-6 font-bold">
          ملفاتي
        </h3>
        <input
          ref={input}
          type="file"
          multiple
          accept={accept.join(",")}
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(event) => {
            const chosen = [...(event.target.files ?? [])].slice(0, Math.max(0, limits.uploads - limits.uploads_today));
            event.target.value = "";
            for (const file of chosen) void upload(file);
          }}
        />
        <Button size="sm" variant="secondary" disabled={blocked !== null} onClick={() => input.current?.click()}>
          <Plus aria-hidden="true" className="size-4" />
          رفع ملف
        </Button>
      </div>
      <p className="m-0 text-[13px] leading-5 text-fg-muted">
        {blocked
          ? uploadError(blocked, limits)
          : data.files.length === 0
            ? "ارفع ملخصاتك أو ملفات دوراتك بصيغة PDF أو Word أو PowerPoint أو نص، ويجيبك منها مع رقم الصفحة. الملف الذي ليس عن دوراتك يُحفظ ولا يُجاب منه."
            : `${formatNumber(limits.files_used)} من ${formatCount(limits.files, FILE_FORMS)} · حتى ${formatNumber(limits.max_mb)} ميغابايت و${formatNumber(limits.max_pages)} صفحة للملف`}
      </p>
      {uploads.length + shown.length > 0 ? (
        <ul aria-label="ملفاتي" className="m-0 flex list-none flex-col p-0">
          {uploads.map((item) => (
            <UploadRow
              key={item.key}
              upload={item}
              onRetry={item.file ? () => void send(item.key, item.file as File) : null}
              onDismiss={() => {
                setUploads((list) => list.filter((other) => other.key !== item.key));
                // A reserved place is given back; the upload still counts for today.
                if (item.fileId) {
                  void deleteStudyFile(item.fileId)
                    .catch(() => undefined)
                    .then(() => queryClient.invalidateQueries({ queryKey: studyKeys.files() }));
                }
              }}
            />
          ))}
          {shown.map((file) => (
            <FileRow
              key={file.file_id}
              file={file}
              limits={limits}
              tick={tick}
              checked={file.status === "ready" && hasFile(selection, file.file_id)}
              onToggle={() => onChange(toggleFile(selection, file.file_id, all))}
            />
          ))}
        </ul>
      ) : needle && data.files.length > 0 ? (
        <p className="m-0 py-1 text-[13px] leading-5 text-fg-muted">لا يوجد ملف بهذا الاسم.</p>
      ) : null}
    </section>
  );
}

function UploadRow({ upload, onRetry, onDismiss }: { upload: Upload; onRetry: (() => void) | null; onDismiss: () => void }) {
  const percent = Math.round(upload.share * 100);
  return (
    <li className="flex items-center gap-2.5 py-1.5 ps-1">
      {upload.error ? <FileText aria-hidden="true" className="size-4 shrink-0 text-danger" /> : <LoaderCircle aria-hidden="true" className="size-4 shrink-0 animate-spin text-fg-muted" />}
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <BidiText text={upload.name} className="truncate text-sm leading-5" />
        {upload.error ? (
          <span role="alert" className="text-[13px] leading-5 text-danger">
            {upload.error}
            {onRetry ? (
              <>
                {" "}
                <button type="button" onClick={onRetry} className="cursor-pointer border-0 bg-transparent p-0 font-[inherit] font-semibold text-fg underline underline-offset-4">
                  حاول مجددًا
                </button>
              </>
            ) : null}
          </span>
        ) : (
          <span
            role="progressbar"
            aria-label={`رفع ${upload.name}`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            className="block h-1.5 overflow-hidden rounded-full bg-(--fill-soft)"
          >
            <span className="block h-full rounded-full bg-fg transition-[width] duration-200" style={{ width: `${Math.max(4, percent)}%` }} />
          </span>
        )}
      </span>
      {upload.error ? (
        <button type="button" onClick={onDismiss} aria-label={`إلغاء: ${upload.name}`} className="ma-btn ma-btn--bare ma-btn--icon size-11 min-h-11 shrink-0">
          <X aria-hidden="true" className="size-4 text-fg-muted" />
        </button>
      ) : (
        <span className="w-11 shrink-0 text-center text-[13px] text-fg-muted tabular-nums">{formatNumber(percent)}٪</span>
      )}
    </li>
  );
}

function FileRow({ file, limits, tick, checked, onToggle }: { file: StudyFile; limits: StudyFileLimits; tick: string; checked: boolean; onToggle: () => void }) {
  const queryClient = useQueryClient();
  const [asking, setAsking] = useState(false);
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");
  const ready = file.status === "ready";
  const busy = file.status === "processing";

  const remove = async () => {
    setState("busy");
    try {
      await deleteStudyFile(file.file_id);
      queryClient.setQueryData<StudyFiles>(studyKeys.files(), (current) =>
        current ? { ...current, files: current.files.filter((item) => item.file_id !== file.file_id), limits: { ...current.limits, files_used: Math.max(0, current.limits.files_used - 1) } } : current,
      );
      void queryClient.invalidateQueries({ queryKey: studyKeys.files() });
    } catch {
      setState("failed");
    }
  };
  const download = async () => {
    setState("busy");
    try {
      // The link answers with a file to save, so the page stays.
      window.location.assign((await studyFileLink(file.file_id)).url);
      setState("idle");
    } catch {
      setState("failed");
    }
  };

  if (asking) {
    return (
      <li className="my-1 flex flex-col gap-2 rounded-ctl bg-(--fill-soft) p-3 text-sm">
        <p className="m-0">
          حذف «<BidiText text={file.name} />»؟ لن يُجاب منه بعد ذلك.
        </p>
        {state === "failed" ? (
          <p role="alert" className="m-0 text-danger">
            تعذّر الحذف.
          </p>
        ) : null}
        <div className="flex gap-2">
          <Button size="sm" variant="secondary" disabled={state === "busy"} onClick={() => void remove()}>
            {state === "busy" ? "يحذف…" : "حذف"}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setAsking(false)}>
            إلغاء
          </Button>
        </div>
      </li>
    );
  }
  return (
    <li className="flex items-center gap-1">
      <label className={cn("ma-check min-h-11 min-w-0 flex-1 items-start gap-2.5 py-1.5 ps-1", !ready && "cursor-default")}>
        {busy ? (
          <LoaderCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0 animate-spin text-fg-muted" />
        ) : (
          <input type="checkbox" className={cn("mt-0.5", tick)} checked={checked} disabled={!ready} onChange={onToggle} />
        )}
        <span className="flex min-w-0 flex-col">
          <BidiText text={file.name} className={cn("truncate text-sm leading-5", !ready && "text-fg-muted")} />
          <span role={busy ? "status" : undefined} className={cn("text-[13px] leading-5", file.status === "failed" ? "text-danger" : "text-fg-muted")}>
            {state === "failed" ? "تعذّر تنزيل الملف. حاول مجددًا." : fileState(file, limits)}
          </span>
        </span>
      </label>
      {ready || file.status === "unrelated" ? (
        <button
          type="button"
          disabled={state === "busy"}
          onClick={() => void download()}
          aria-label={`تنزيل: ${file.name}`}
          className="ma-btn ma-btn--bare ma-btn--icon size-11 min-h-11 shrink-0"
        >
          <Download aria-hidden="true" className="size-4 text-fg-muted" />
        </button>
      ) : null}
      <button
        type="button"
        disabled={state === "busy"}
        onClick={() => {
          setState("idle");
          setAsking(true);
        }}
        aria-label={`حذف: ${file.name}`}
        className="ma-btn ma-btn--bare ma-btn--icon size-11 min-h-11 shrink-0"
      >
        <Trash2 aria-hidden="true" className="size-4 text-fg-muted" />
      </button>
    </li>
  );
}

/** What became of a file, in a line under its name. */
function fileState(file: StudyFile, limits: StudyFileLimits): string {
  switch (file.status) {
    case "uploading":
      // Being uploaded from this page shows as an upload; here it was left unfinished, on this device or another.
      return "لم يكتمل رفعه";
    case "processing":
      return "نقرأ الملف…";
    case "unrelated":
      return "ليس عن دوراتك، لذلك لا يُجاب منه";
    case "failed":
      return fileError(file.error_code, limits);
    default: {
      const settling = file.processed_at !== null && Date.now() - utcTime(file.processed_at) < SETTLING_MS;
      if (settling) return "جاهز، ويدخل في الإجابات خلال دقيقة أو دقيقتين";
      return [file.pages ? formatCount(file.pages, PAGE_FORMS) : null, megabytes(file.size_bytes)].filter(Boolean).join(" · ");
    }
  }
}

/** The API's times are UTC, written without a zone. */
function utcTime(value: string): number {
  return new Date(/(Z|[+-]\d\d:?\d\d)$/.test(value) ? value : `${value}Z`).getTime();
}

function megabytes(bytes: number): string {
  const size = bytes / (1024 * 1024);
  return size < 0.1 ? "أقل من 0.1 ميغابايت" : `${formatNumber(Math.round(size * 10) / 10)} ميغابايت`;
}

/** Why a file could not be read. */
function fileError(code: string | null, limits: StudyFileLimits): string {
  switch (code) {
    case "too_large":
      return `أكبر من ${formatNumber(limits.max_mb)} ميغابايت`;
    case "too_many_pages":
      return `أكثر من ${formatNumber(limits.max_pages)} صفحة`;
    case "unsupported":
      return "نوع الملف غير مدعوم";
    case "scanned":
      return "صفحاته صور بلا نص، ولا نقرأ الملفات الممسوحة ضوئيًا بعد";
    case "empty":
      return "لا يوجد فيه نص";
    case "not_uploaded":
      return "لم يكتمل رفعه. احذفه وارفعه مجددًا";
    default:
      return "تعذّرت قراءته. احذفه وارفعه مجددًا";
  }
}

/** Why an upload was refused. */
function uploadError(code: string, limits: StudyFileLimits): string {
  switch (code) {
    case "files_limit":
      return limits.plan
        ? `وصلت إلى حد الملفات (${formatNumber(limits.files)}). احذف ملفًا لترفع غيره.`
        : `وصلت إلى حد الملفات (${formatNumber(limits.files)}). احذف ملفًا لترفع غيره، أو اشترك في ماستري بلس لملفات أكثر.`;
    case "uploads_limit":
      return `رفعت ${formatNumber(limits.uploads)} ملفات اليوم، وهو الحد اليومي. يمكنك الرفع مجددًا غدًا.`;
    case "too_large":
      return `الملف أكبر من ${formatNumber(limits.max_mb)} ميغابايت.`;
    case "unsupported":
      return "نوع الملف غير مدعوم. ارفع PDF أو Word أو PowerPoint أو ملفًا نصيًا.";
    case "empty":
      return "الملف فارغ.";
    case "no_access":
      return "رفع الملفات متاح لمن لديه دورة فعّالة.";
    case "upload_failed":
      return "تعذّر رفع الملف. تحقق من اتصالك.";
    default:
      return "تعذّر رفع الملف. حاول مجددًا.";
  }
}
