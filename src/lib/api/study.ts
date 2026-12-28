import { queryOptions } from "@tanstack/react-query";

import { refreshOnce } from "@/lib/auth/client";
import { ApiError } from "@/lib/api/client";
import { customerRequest, withAuthCookies, type AuthenticatedRequestOptions } from "@/lib/api/customers";
import type { RequestBody, SuccessResponse } from "@/lib/api/operation-types";
import { readSse, type TurnFrame } from "@/lib/api/turn-stream";
import { createRequestId, getClientFingerprint } from "@/lib/customer-tracking";
import type { components } from "@/types/openapi";

/** «ماستري الذكي»: the study agent that answers from the student's own lectures (`/me/study`). */
export type StudyHome = SuccessResponse<"study_home">;
export type StudyCourse = StudyHome["courses"][number];
export type StudyLimits = components["schemas"]["StudyLimitsOut"];
export type StudyOutline = SuccessResponse<"study_course_outline">;
export type StudyLesson = StudyOutline["units"][number]["lessons"][number];
export type StudyConversation = SuccessResponse<"study_conversations">[number];
export type StudyConversationDetail = SuccessResponse<"study_conversation">;
export type StudyMessage = StudyConversationDetail["messages"][number];
export type StudyCitation = components["schemas"]["StudyCitationOut"];
export type StudySuggestion = { product_id: string; slug: string; title: string; product_type: string; url: string | null; image: string | null; /** Already theirs. Missing from older answers. */ owned?: boolean };
export type StudyAnswer = Omit<components["schemas"]["StudyAnswerOut"], "suggestions"> & { suggestions: StudySuggestion[] };
export type StudyTurnRequest = RequestBody<"study_turn_start">;
export type StudyMode = StudyTurnRequest["mode"];
export type StudyModeSettings = components["schemas"]["StudyModeSettings"];
export type StudyTurnStarted = components["schemas"]["StudyTurnStartedOut"];
export type StudyConversationPatch = RequestBody<"study_conversation_update">;
export type StudyArtifact = components["schemas"]["StudyArtifactOut"];
export type StudyArtifactDetail = components["schemas"]["StudyArtifactDetailOut"];
export type StudyArtifactRequest = RequestBody<"study_artifact_create">;
export type StudyArtifactKind = StudyArtifactRequest["kind"];
export type StudyArtifactStarted = components["schemas"]["StudyArtifactStartedOut"];
export type StudyArtifactRef = components["schemas"]["StudyArtifactRef"];
export type StudyDiagramNode = StudyArtifactDetail["nodes"][number];
export type StudyDiagramEdge = StudyArtifactDetail["edges"][number];
export type StudySection = StudyArtifactDetail["sections"][number];
export type StudyStatement = StudySection["items"][number];
export type StudyVersionRequest = RequestBody<"study_artifact_regenerate">;
export type StudyCard = StudyArtifactDetail["cards"][number];
export type StudyDifficulty = NonNullable<StudyArtifactRequest["difficulty"]>;
/** A quiz or an exam being taken. A question's answer is in its `result`, which is there only once it is graded. */
export type StudyAttempt = components["schemas"]["StudyAttemptOut"];
export type StudyAttemptSummary = components["schemas"]["StudyAttemptSummaryOut"];
export type StudyAttemptQuestion = StudyAttempt["questions"][number];
export type StudyQuestionResult = components["schemas"]["StudyQuestionResultOut"];
export type StudyDueCards = SuccessResponse<"study_cards_due">;
export type StudyCardReview = RequestBody<"study_card_review">;
export type StudyCardRating = StudyCardReview["rating"];
export type StudyCardReviewed = components["schemas"]["StudyCardReviewOut"];
export type StudyWeakTopic = SuccessResponse<"study_weak_topics">[number];
/** Points of the month, bought points and what each kind of work costs. `charging` false: show no points. */
export type StudyPoints = SuccessResponse<"my_ai_balance">;
export type StudyPointsActivity = SuccessResponse<"my_ai_activity">[number];
/** The packs on sale, with VAT. `packs` is empty while nothing is charged. */
export type StudyPacks = SuccessResponse<"my_ai_packs">;
export type StudyPack = StudyPacks["packs"][number];
/** A study plan being agreed on. It is in the planner only once `saved_plan_id` is set. */
export type StudyPlan = components["schemas"]["StudyPlanOut"];
export type StudyPlanChoices = StudyPlan["choices"];
export type StudyPlanSession = StudyPlan["sessions"][number];
export type StudyWeekday = StudyPlanChoices["days"][number];
export type StudyPlanSave = RequestBody<"study_plan_save">;
export type StudyPlanSaved = components["schemas"]["StudyPlanSavedOut"];
/** What the agent remembers about the student. An answer names the notes it added by id only. */
export type StudyMemory = SuccessResponse<"study_memory">;
export type StudyNote = StudyMemory["notes"][number];
export type StudyNoteAdd = RequestBody<"study_note_add">;
export type StudyMark = components["schemas"]["StudyMarkIn"]["status"];
/** The student's own files («ملفاتي»). Only `ready` ones are used in answers; `unrelated` ones are kept but never used. */
export type StudyFile = components["schemas"]["StudyFileOut"];
export type StudyFiles = components["schemas"]["StudyFilesOut"];
export type StudyFileLimits = components["schemas"]["StudyFileLimitsOut"];
type StudyFileUpload = components["schemas"]["StudyFileUploadOut"];

export type StudyTurnEvent =
  | { type: "accepted"; run_id: string; conversation_id: string }
  | { type: "progress"; step: string; label: string }
  /** The answer is being written again: drop the preview. */
  | { type: "text_reset" }
  | { type: "text"; delta: string }
  | ({ type: "final" } & StudyAnswer)
  | { type: "error"; code: string; message: string };

const paths = {
  home: "/api/v1/me/study",
  outline: "/api/v1/me/study/courses/{course_id}/outline",
  mark: "/api/v1/me/study/lessons/{lesson_id}/mark",
  conversations: "/api/v1/me/study/conversations",
  conversation: "/api/v1/me/study/conversations/{conversation_id}",
  turns: "/api/v1/me/study/turns",
  cancel: "/api/v1/me/study/turns/{run_id}/cancel",
  artifacts: "/api/v1/me/study/artifacts",
  artifact: "/api/v1/me/study/artifacts/{artifact_id}",
  artifactVersions: "/api/v1/me/study/artifacts/{artifact_id}/versions",
  artifactPdf: "/api/v1/me/study/artifacts/{artifact_id}/pdf",
  artifactCancel: "/api/v1/me/study/artifacts/{artifact_id}/cancel",
  attempts: "/api/v1/me/study/artifacts/{artifact_id}/attempts",
  attempt: "/api/v1/me/study/attempts/{attempt_id}",
  answer: "/api/v1/me/study/attempts/{attempt_id}/answers/{question_id}",
  submit: "/api/v1/me/study/attempts/{attempt_id}/submit",
  dueCards: "/api/v1/me/study/cards/due",
  cardReview: "/api/v1/me/study/artifacts/{artifact_id}/cards/{card_id}/review",
  weakTopics: "/api/v1/me/study/weak-topics",
  dismissTopic: "/api/v1/me/study/weak-topics/dismiss",
  memory: "/api/v1/me/study/memory",
  notes: "/api/v1/me/study/memory/notes",
  note: "/api/v1/me/study/memory/notes/{memory_id}",
  planPreview: "/api/v1/me/study/plans/preview",
  plans: "/api/v1/me/study/plans",
  points: "/api/v1/me/ai/balance",
  pointsActivity: "/api/v1/me/ai/activity",
  packs: "/api/v1/me/ai/packs",
  packCheckout: "/api/v1/me/ai/packs/{pack_id}/checkout",
  files: "/api/v1/me/study/files",
  file: "/api/v1/me/study/files/{file_id}",
  fileComplete: "/api/v1/me/study/files/{file_id}/complete",
  fileDownload: "/api/v1/me/study/files/{file_id}/download",
} as const;

export const studyKeys = {
  all: ["study"] as const,
  home: () => [...studyKeys.all, "home"] as const,
  outline: (courseId: string) => [...studyKeys.all, "outline", courseId] as const,
  conversations: () => [...studyKeys.all, "conversations"] as const,
  conversation: (id: string) => [...studyKeys.all, "conversation", id] as const,
  artifacts: () => [...studyKeys.all, "artifacts"] as const,
  artifactDetails: () => [...studyKeys.all, "artifact"] as const,
  artifact: (id: string) => [...studyKeys.artifactDetails(), id] as const,
  attempt: (id: string) => [...studyKeys.all, "attempt", id] as const,
  dueCards: () => [...studyKeys.all, "due-cards"] as const,
  weakTopics: () => [...studyKeys.all, "weak-topics"] as const,
  memory: () => [...studyKeys.all, "memory"] as const,
  points: () => [...studyKeys.all, "points"] as const,
  packs: () => [...studyKeys.all, "packs"] as const,
  files: () => [...studyKeys.all, "files"] as const,
};

/** Being uploaded or read: the list is read again until it settles. */
export const isFileBusy = (file: StudyFile) => file.status === "uploading" || file.status === "processing";

export const isMaking = (artifact: StudyArtifact) => artifact.status === "queued" || artifact.status === "running";

export const studyQueries = {
  home: () =>
    queryOptions({
      queryKey: studyKeys.home(),
      queryFn: ({ signal }) => customerRequest<StudyHome>("GET", paths.home, withAuthCookies({ signal })),
      staleTime: 60_000,
    }),
  outline: (courseId: string) =>
    queryOptions({
      queryKey: studyKeys.outline(courseId),
      queryFn: ({ signal }) => customerRequest<StudyOutline>("GET", paths.outline, { ...withAuthCookies({ signal }), path: { course_id: courseId } }),
      staleTime: 5 * 60_000,
    }),
  conversations: () =>
    queryOptions({
      queryKey: studyKeys.conversations(),
      queryFn: ({ signal }) => customerRequest<StudyConversation[]>("GET", paths.conversations, withAuthCookies({ signal })),
      staleTime: 60_000,
    }),
  conversation: (id: string) =>
    queryOptions({
      queryKey: studyKeys.conversation(id),
      queryFn: ({ signal }) => customerRequest<StudyConversationDetail>("GET", paths.conversation, { ...withAuthCookies({ signal }), path: { conversation_id: id } }),
      staleTime: 60_000,
      retry: (count, error) => !(error instanceof ApiError && error.status === 404) && count < 2,
    }),
  /** Read again every two seconds while something is being made: each read also carries its progress. */
  artifacts: () =>
    queryOptions({
      queryKey: studyKeys.artifacts(),
      queryFn: ({ signal }) => customerRequest<StudyArtifact[]>("GET", paths.artifacts, withAuthCookies({ signal })),
      staleTime: 60_000,
      refetchInterval: (query) => (query.state.data?.some(isMaking) ? 2_000 : false),
    }),
  artifact: (id: string) =>
    queryOptions({
      queryKey: studyKeys.artifact(id),
      queryFn: ({ signal }) => customerRequest<StudyArtifactDetail>("GET", paths.artifact, { ...withAuthCookies({ signal }), path: { artifact_id: id } }),
      staleTime: 5 * 60_000,
      refetchInterval: (query) => (query.state.data && isMaking(query.state.data) ? 2_000 : false),
      retry: (count, error) => !(error instanceof ApiError && error.status === 404) && count < 2,
    }),
  /** Read again every three seconds while it is being graded. */
  attempt: (id: string) =>
    queryOptions({
      queryKey: studyKeys.attempt(id),
      queryFn: ({ signal }) => customerRequest<StudyAttempt>("GET", paths.attempt, { ...withAuthCookies({ signal }), path: { attempt_id: id } }),
      // An open attempt may have moved on another device, and an exam's clock is the server's.
      staleTime: 0,
      refetchInterval: (query) => (query.state.data?.status === "submitted" ? 3_000 : false),
      retry: (count, error) => !(error instanceof ApiError && error.status < 500) && count < 2,
    }),
  dueCards: () =>
    queryOptions({
      queryKey: studyKeys.dueCards(),
      queryFn: ({ signal }) => customerRequest<StudyDueCards>("GET", paths.dueCards, withAuthCookies({ signal })),
      staleTime: 60_000,
      retry: 1,
    }),
  weakTopics: () =>
    queryOptions({
      queryKey: studyKeys.weakTopics(),
      queryFn: ({ signal }) => customerRequest<StudyWeakTopic[]>("GET", paths.weakTopics, withAuthCookies({ signal })),
      staleTime: 60_000,
      retry: 1,
    }),
  /** Fails on a backend older than this page: the notes are not offered then. */
  memory: () =>
    queryOptions({
      queryKey: studyKeys.memory(),
      queryFn: ({ signal }) => customerRequest<StudyMemory>("GET", paths.memory, withAuthCookies({ signal })),
      staleTime: 60_000,
      retry: (count, error) => !(error instanceof ApiError && error.status < 500) && count < 2,
    }),
  /** Read again every three seconds while a file is being read. Fails on a backend older than this page: no files are shown then. */
  files: () =>
    queryOptions({
      queryKey: studyKeys.files(),
      queryFn: ({ signal }) => customerRequest<StudyFiles>("GET", paths.files, withAuthCookies({ signal })),
      staleTime: 60_000,
      refetchInterval: (query) => (query.state.data?.files.some(isFileBusy) ? 3_000 : false),
      retry: (count, error) => !(error instanceof ApiError && error.status < 500) && count < 2,
    }),
  /** Fails on a backend older than this page: no points are shown then. */
  points: () =>
    queryOptions({
      queryKey: studyKeys.points(),
      queryFn: ({ signal }) => customerRequest<StudyPoints>("GET", paths.points, withAuthCookies({ signal })),
      staleTime: 60_000,
      retry: (count, error) => !(error instanceof ApiError && error.status < 500) && count < 2,
    }),
  pointsActivity: (limit: number) =>
    queryOptions({
      queryKey: [...studyKeys.points(), "activity", limit],
      queryFn: ({ signal }) => customerRequest<StudyPointsActivity[]>("GET", paths.pointsActivity, { ...withAuthCookies({ signal }), query: { limit } }),
      staleTime: 0,
      retry: 1,
    }),
  packs: () =>
    queryOptions({
      queryKey: studyKeys.packs(),
      queryFn: ({ signal }) => customerRequest<StudyPacks>("GET", paths.packs, withAuthCookies({ signal })),
      staleTime: 60_000,
      retry: (count, error) => !(error instanceof ApiError && error.status < 500) && count < 2,
    }),
};

/** The card payment page for one pack. The points are added when the payment is confirmed. */
export function startPackCheckout(packId: string, body: RequestBody<"my_ai_pack_checkout">, idempotencyKey: string) {
  return customerRequest<SuccessResponse<"my_ai_pack_checkout">>("POST", paths.packCheckout, {
    ...withAuthCookies(),
    headers: { "Idempotency-Key": idempotencyKey },
    path: { pack_id: packId },
    body,
  });
}

export function updateStudyConversation(id: string, body: StudyConversationPatch): Promise<StudyConversation> {
  return customerRequest<StudyConversation>("PATCH", paths.conversation, { ...withAuthCookies(), path: { conversation_id: id }, body });
}

export function deleteStudyConversation(id: string): Promise<void> {
  return customerRequest<void>("DELETE", paths.conversation, { ...withAuthCookies(), path: { conversation_id: id } });
}

export function markStudyLesson(lessonId: number, status: StudyMark): Promise<void> {
  return customerRequest<void>("PUT", paths.mark, { ...withAuthCookies(), path: { lesson_id: lessonId }, body: { status } });
}

/** Sending the same `client_request_id` again returns the same turn, so a lost reply is safe to repeat. */
export function startStudyTurn(body: StudyTurnRequest, options?: AuthenticatedRequestOptions): Promise<StudyTurnStarted> {
  return customerRequest<StudyTurnStarted>("POST", paths.turns, { ...withAuthCookies(options), body });
}

export function cancelStudyTurn(runId: string): Promise<void> {
  return customerRequest<void>("POST", paths.cancel, { ...withAuthCookies(), path: { run_id: runId } });
}

/** One connection to a turn's events, through this app's streaming door. Renews an expired session once. */
export async function streamStudyTurn(
  runId: string,
  after: string | null,
  onFrame: (frame: TurnFrame<StudyTurnEvent>) => void,
  signal: AbortSignal,
): Promise<void> {
  const url = `/api/study/turns/${encodeURIComponent(runId)}/events${after ? `?after=${encodeURIComponent(after)}` : ""}`;
  const open = () => {
    const headers = new Headers({ Accept: "text/event-stream", "X-Request-ID": createRequestId() });
    const fingerprint = getClientFingerprint();
    if (fingerprint) headers.set("X-Client-Fingerprint", fingerprint);
    return fetch(url, { headers, cache: "no-store", credentials: "include", signal });
  };
  let response = await open();
  if (response.status === 401 && (await refreshOnce())) response = await open();
  if (!response.ok) throw new ApiError(response.status, `Study stream failed: ${response.status}`, { url });
  await readSse<StudyTurnEvent>(response, onFrame);
}

/** The `code` the study API puts in its errors (`limit_reached`, `conversation_busy`…). */
export function studyErrorCode(error: unknown): string | null {
  const detail = error instanceof ApiError ? error.details.detail : null;
  const code = detail && typeof detail === "object" ? (detail as { code?: unknown }).code : null;
  return typeof code === "string" ? code : null;
}

/** Off: nothing is saved or used, and the notes stay until they are deleted. */
export function switchStudyMemory(enabled: boolean): Promise<void> {
  return customerRequest<void>("PUT", paths.memory, { ...withAuthCookies(), body: { enabled } });
}

export function clearStudyMemory(): Promise<void> {
  return customerRequest<void>("DELETE", paths.memory, withAuthCookies());
}

/** A note that says the same as another returns that one. */
export function addStudyNote(body: StudyNoteAdd): Promise<StudyNote> {
  return customerRequest<StudyNote>("POST", paths.notes, { ...withAuthCookies(), body });
}

export function deleteStudyNote(id: string): Promise<void> {
  return customerRequest<void>("DELETE", paths.note, { ...withAuthCookies(), path: { memory_id: id } });
}

/** The student knows this topic now: it comes back only after a new wrong answer. */
export function dismissStudyTopic(topic: string): Promise<void> {
  return customerRequest<void>("POST", paths.dismissTopic, { ...withAuthCookies(), body: { topic } });
}

/** The plan these choices give today. Nothing is saved, and no message or point is spent. */
export function previewStudyPlan(body: StudyPlanChoices, options?: AuthenticatedRequestOptions): Promise<StudyPlan> {
  return customerRequest<StudyPlan>("POST", paths.planPreview, { ...withAuthCookies(options), body });
}

/** Put a draft in the planner. One `draft_id` is saved once, so a lost reply is safe to repeat. */
export function saveStudyPlan(body: StudyPlanSave): Promise<StudyPlanSaved> {
  return customerRequest<StudyPlanSaved>("POST", paths.plans, { ...withAuthCookies(), body });
}

/** The plan as it is now, when a save was refused because it changed since it was shown. */
export function planFromError(error: unknown): StudyPlan | null {
  if (studyErrorCode(error) !== "plan_changed") return null;
  return ((error as ApiError).details.detail as { plan?: StudyPlan }).plan ?? null;
}

/** The least minutes a day that would work, when a plan was refused. */
export function neededMinutes(error: unknown): number | null {
  const detail = error instanceof ApiError ? error.details.detail : null;
  const minutes = detail && typeof detail === "object" ? (detail as { needed_minutes?: unknown }).needed_minutes : null;
  return typeof minutes === "number" ? minutes : null;
}

/** Today's limits as of a refused message. */
export function limitsFromError(error: unknown): StudyLimits | null {
  if (studyErrorCode(error) !== "limit_reached") return null;
  return ((error as ApiError).details.detail as { limits?: StudyLimits }).limits ?? null;
}

/** Sending the same `client_request_id` again returns the same item, so a lost reply is safe to repeat. */
export function createStudyArtifact(body: StudyArtifactRequest): Promise<StudyArtifactStarted> {
  return customerRequest<StudyArtifactStarted>("POST", paths.artifacts, { ...withAuthCookies(), body });
}

/** The next version of a study guide, a briefing or a timeline. Safe to repeat, like creating one. */
export function regenerateStudyArtifact(id: string, body: StudyVersionRequest): Promise<StudyArtifactStarted> {
  return customerRequest<StudyArtifactStarted>("POST", paths.artifactVersions, { ...withAuthCookies(), path: { artifact_id: id }, body });
}

/** A private link to the item's PDF. It works for a few minutes, so ask for it when it is needed. */
export function studyArtifactPdf(id: string): Promise<{ url: string }> {
  return customerRequest<{ url: string }>("POST", paths.artifactPdf, { ...withAuthCookies(), path: { artifact_id: id } });
}

export function cancelStudyArtifact(id: string): Promise<void> {
  return customerRequest<void>("POST", paths.artifactCancel, { ...withAuthCookies(), path: { artifact_id: id } });
}

export function deleteStudyArtifact(id: string): Promise<void> {
  return customerRequest<void>("DELETE", paths.artifact, { ...withAuthCookies(), path: { artifact_id: id } });
}

/** Start a quiz or an exam, or continue the attempt that is open. */
export function startStudyAttempt(artifactId: string): Promise<StudyAttempt> {
  return customerRequest<StudyAttempt>("POST", paths.attempts, { ...withAuthCookies(), path: { artifact_id: artifactId } });
}

/** A quiz grades the answer at once and for good; an exam saves it until it is submitted. */
export function answerStudyQuestion(attemptId: string, questionId: string, response: string): Promise<StudyAttempt> {
  return customerRequest<StudyAttempt>("PUT", paths.answer, { ...withAuthCookies(), path: { attempt_id: attemptId, question_id: questionId }, body: { response } });
}

export function submitStudyAttempt(attemptId: string): Promise<StudyAttempt> {
  return customerRequest<StudyAttempt>("POST", paths.submit, { ...withAuthCookies(), path: { attempt_id: attemptId } });
}

/** Sending the same `client_request_id` again moves the card once, so a lost reply is safe to repeat. */
export function reviewStudyCard(artifactId: string, cardId: string, body: StudyCardReview): Promise<StudyCardReviewed> {
  return customerRequest<StudyCardReviewed>("POST", paths.cardReview, { ...withAuthCookies(), path: { artifact_id: artifactId, card_id: cardId }, body });
}

/** A refused upload: `code` is the API's (`files_limit`, `uploads_limit`, `too_large`, `unsupported`, `no_access`…), or `upload_failed` when the bytes did not arrive. */
export class StudyFileError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

/** Send the bytes to the private link, with progress from 0 to 1. Not through `customerRequest`: the link is the storage's, not the API's. */
function putFile(url: string, headers: Record<string, string>, file: File, onProgress: (share: number) => void, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("PUT", url);
    for (const [name, value] of Object.entries(headers)) request.setRequestHeader(name, value);
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(event.loaded / event.total);
    };
    request.onload = () => (request.status >= 200 && request.status < 300 ? resolve() : reject(new StudyFileError("upload_failed")));
    request.onerror = () => reject(new StudyFileError("upload_failed"));
    request.onabort = () => reject(new DOMException("Aborted", "AbortError"));
    signal?.addEventListener("abort", () => request.abort(), { once: true });
    request.send(file);
  });
}

/**
 * Upload one file: ask for a private link, send the bytes to it, then say it arrived. One `requestId` per file:
 * trying again with it after a failure returns the same file with a new link, and counts one upload.
 * `onStarted` gets the file's id once its place is reserved.
 */
export async function uploadStudyFile(
  file: File,
  requestId: string,
  onProgress: (share: number) => void,
  onStarted?: (fileId: string) => void,
  signal?: AbortSignal,
): Promise<StudyFile> {
  let started: StudyFileUpload;
  try {
    started = await customerRequest<StudyFileUpload>("POST", paths.files, {
      ...withAuthCookies({ signal }),
      body: { name: file.name, size_bytes: file.size, client_request_id: requestId },
    });
  } catch (error) {
    const code = studyErrorCode(error);
    throw code ? new StudyFileError(code) : error;
  }
  onStarted?.(started.file.file_id);
  if (!started.upload_url) return started.file;
  await putFile(started.upload_url, started.upload_headers, file, onProgress, signal);
  return customerRequest<StudyFile>("POST", paths.fileComplete, { ...withAuthCookies({ signal }), path: { file_id: started.file.file_id } });
}

/** Removes the file, its text and its search entries. Answers that cited it keep the citation, shown as no longer available. */
export function deleteStudyFile(id: string): Promise<void> {
  return customerRequest<void>("DELETE", paths.file, { ...withAuthCookies(), path: { file_id: id } });
}

/** A private link to the file itself. It works for a few minutes, so ask for it when it is needed. */
export function studyFileLink(id: string): Promise<{ url: string; expires_in: number }> {
  return customerRequest<{ url: string; expires_in: number }>("GET", paths.fileDownload, { ...withAuthCookies(), path: { file_id: id } });
}
