"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { deleteStudyFile, StudyFileError, studyKeys, uploadStudyFile, type StudyFile, type StudyFileLimits, type StudyFiles } from "@/lib/api/study";
import { formatNumber } from "@/lib/format";

/** One upload from this page. `fileId` once its place is reserved; `file` is kept to try again. */
export type Upload = { key: string; name: string; share: number; error: string | null; fileId: string | null; file: File | null };

/**
 * Uploads with progress, for «ملفاتي» and the chat's attach button. A saved file joins the files list and leaves
 * `uploads`; `onSaved` hears of it. A refused or failed one stays in `uploads` with its reason.
 */
export function useFileUploads(limits: StudyFileLimits | undefined, onSaved?: (file: StudyFile) => void) {
  const queryClient = useQueryClient();
  const [uploads, setUploads] = useState<Upload[]>([]);
  const accept = (limits?.extensions ?? []).map((extension) => (extension.startsWith(".") ? extension : `.${extension}`));
  const blocked = !limits ? "loading" : limits.files_used >= limits.files ? "files_limit" : limits.uploads_today >= limits.uploads ? "uploads_limit" : null;
  const left = limits ? Math.max(0, limits.uploads - limits.uploads_today) : 0;

  const patch = (key: string, change: Partial<Upload>) => setUploads((list) => list.map((item) => (item.key === key ? { ...item, ...change } : item)));

  /** First time or again: the same key returns the same file, so trying again does not count another upload. */
  const send = async (key: string, file: File) => {
    if (!limits) return;
    patch(key, { error: null, share: 0 });
    try {
      const saved = await uploadStudyFile(file, key, (share) => patch(key, { share }), (fileId) => patch(key, { fileId }));
      queryClient.setQueryData<StudyFiles>(studyKeys.files(), (current) =>
        current ? { ...current, files: [saved, ...current.files.filter((item) => item.file_id !== saved.file_id)] } : current,
      );
      setUploads((list) => list.filter((item) => item.key !== key));
      onSaved?.(saved);
    } catch (error) {
      const code = error instanceof StudyFileError ? error.code : "";
      // Only a failed transfer is worth trying again; a refusal stays refused.
      patch(key, { error: uploadError(code, limits), ...(code === "upload_failed" || code === "" ? {} : { file: null }) });
    } finally {
      // The counts changed either way: a refused or broken upload may still have used one of today's.
      void queryClient.invalidateQueries({ queryKey: studyKeys.files() });
    }
  };

  const upload = async (file: File) => {
    if (!limits) return;
    const key = crypto.randomUUID();
    const suffix = file.name.includes(".") ? `.${file.name.split(".").pop()?.toLowerCase()}` : "";
    const refused = !accept.includes(suffix) ? "unsupported" : file.size > limits.max_mb * 1024 * 1024 ? "too_large" : file.size === 0 ? "empty" : null;
    setUploads((list) => [...list, { key, name: file.name, share: 0, error: refused ? uploadError(refused, limits) : null, fileId: null, file: refused ? null : file }]);
    if (!refused) await send(key, file);
  };

  /** Files chosen in the picker, up to what is left of today's uploads. */
  const uploadAll = (files: FileList | null) => {
    for (const file of [...(files ?? [])].slice(0, left)) void upload(file);
  };

  const retry = (item: Upload) => (item.file ? () => void send(item.key, item.file as File) : null);

  const dismiss = (item: Upload) => {
    setUploads((list) => list.filter((other) => other.key !== item.key));
    // A reserved place is given back; the upload still counts for today.
    if (item.fileId) {
      void deleteStudyFile(item.fileId)
        .catch(() => undefined)
        .then(() => queryClient.invalidateQueries({ queryKey: studyKeys.files() }));
    }
  };

  return { uploads, accept, blocked, uploadAll, retry, dismiss };
}

export function uploadError(code: string, limits: StudyFileLimits): string {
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
