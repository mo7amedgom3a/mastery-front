import { queryOptions } from "@tanstack/react-query";

import { ApiError } from "@/lib/api/client";
import { customerRequest, withAuthCookies, type AuthenticatedRequestOptions } from "@/lib/api/customers";
import type { RequestBody, SuccessResponse } from "@/lib/api/operation-types";

/**
 * «ما فهمناه عنك»: the shared memory every Mastery assistant (study, advisor, learning path,
 * recommendations) keeps about the student, with the student's controls over it.
 */
export type StudentMemory = SuccessResponse<"student_memory">;
export type StudentMemoryItem = StudentMemory["items"][number];
export type StudentMemoryKind = StudentMemoryItem["kind"];
export type StudentMemoryOwnKind = StudentMemory["own_kinds"][number];
export type StudentMemoryProfile = SuccessResponse<"student_memory_profile">;
export type StudentMemoryAdd = RequestBody<"student_memory_add">;

const paths = {
  memory: "/api/v1/me/memory",
  profile: "/api/v1/me/memory/profile",
  item: "/api/v1/me/memory/{memory_id}",
  confirm: "/api/v1/me/memory/{memory_id}/confirm",
  settings: "/api/v1/me/memory/settings",
} as const;

export const studentMemoryKeys = {
  all: ["student-memory"] as const,
  list: () => [...studentMemoryKeys.all, "list"] as const,
  profile: () => [...studentMemoryKeys.all, "profile"] as const,
};

export function getStudentMemory(options?: AuthenticatedRequestOptions): Promise<StudentMemory> {
  return customerRequest<StudentMemory>("GET", paths.memory, withAuthCookies(options));
}

export function getStudentMemoryProfile(refresh = false, options?: AuthenticatedRequestOptions): Promise<StudentMemoryProfile> {
  return customerRequest<StudentMemoryProfile>("GET", paths.profile, { ...withAuthCookies(options), query: refresh ? { refresh: true } : undefined });
}

export function addStudentMemory(body: StudentMemoryAdd): Promise<StudentMemoryItem> {
  return customerRequest<StudentMemoryItem>("POST", paths.memory, { ...withAuthCookies(), body });
}

export function editStudentMemory(memoryId: string, text: string): Promise<StudentMemoryItem> {
  return customerRequest<StudentMemoryItem>("PATCH", paths.item, { ...withAuthCookies(), path: { memory_id: memoryId }, body: { text } });
}

export function confirmStudentMemory(memoryId: string): Promise<StudentMemoryItem> {
  return customerRequest<StudentMemoryItem>("POST", paths.confirm, { ...withAuthCookies(), path: { memory_id: memoryId } });
}

export function forgetStudentMemory(memoryId: string): Promise<void> {
  return customerRequest<void>("DELETE", paths.item, { ...withAuthCookies(), path: { memory_id: memoryId } });
}

export function forgetAllStudentMemory(): Promise<SuccessResponse<"student_memory_forget_all">> {
  return customerRequest("DELETE", paths.memory, withAuthCookies());
}

/** Paused: no assistant reads or saves anything about the student; what is kept stays until deleted. */
export function setStudentMemoryEnabled(enabled: boolean): Promise<void> {
  return customerRequest<void>("PUT", paths.settings, { ...withAuthCookies(), body: { enabled } });
}

export function studentMemoryErrorCode(error: unknown): string | null {
  const detail = error instanceof ApiError ? error.details.detail : null;
  const code = detail && typeof detail === "object" ? (detail as { code?: unknown }).code : null;
  return typeof code === "string" ? code : null;
}

export const studentMemoryQueries = {
  list: () =>
    queryOptions({
      queryKey: studentMemoryKeys.list(),
      queryFn: ({ signal }) => getStudentMemory({ signal }),
      staleTime: 30_000,
      retry: 1,
    }),
  profile: () =>
    queryOptions({
      queryKey: studentMemoryKeys.profile(),
      queryFn: ({ signal }) => getStudentMemoryProfile(false, { signal }),
      staleTime: 5 * 60_000,
      retry: false,
    }),
};
