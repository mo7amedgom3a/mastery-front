import "server-only";

import { ApiError, apiRequest } from "@/lib/api/client";

export type TrainerApplicationDto = {
  specialized: string;
  programs: string;
  title: string;
  name: string;
  email: string;
  mobile: string;
  nationality: string;
  youtube: boolean;
  instagram: boolean;
  facebook: boolean;
  youtubechannel: string | null;
  instagramprofile: string | null;
  facebookpage: string | null;
  country: string;
  city: string;
  birthdate: string;
  educationalLevel: string;
  major: string;
  totalYearsOfExperience: string;
  scopedExperience: string;
  languages: string;
  additionalServices: string;
  personalProgram: string;
  consultancy: boolean;
  cvUrl: string;
  recorded: boolean;
  categoryIds: string[];
  skillIds: string[];
  cvAttachmentId: string | null;
  portfolioAttachmentIds: string[];
};

export type CompanyTrainingRequestDto = {
  draftToken?: string | null;
  companyName: string;
  contactName: string;
  companyEmail: string;
  contactPhone: string;
  jobTitle: string;
  companyRange: string;
  country: string;
  city: string;
  /** An industry code, or the company's own wording when it picked "other". */
  industry: string;
  websiteUrl: string | null;
  teamSize: number;
  trainingTypes: Array<"recorded" | "live" | "in_person">;
  trainingGoals: Array<"solve_problem" | "employee_performance" | "increase_sales" | "knowledge_skills" | "disclosure_compliance" | "other">;
  otherTrainingGoal: string | null;
  departments: Array<"sales" | "finance" | "it" | "quality_control" | "top_management" | "warehouses" | "ohs" | "all" | "other">;
  otherDepartment: string | null;
  hasTrainingBudget: boolean | "maybe" | null;
  hasInternalLms: boolean;
  usedPlatformBefore: boolean;
  previousPlatforms: Array<"coursera" | "udemy" | "linkedin_learning" | "other">;
  otherPlatform: string | null;
  categoryIds: string[];
  otherCategory: string | null;
  skillIds: string[];
  otherSkill: string | null;
  summary: string;
};

async function submit(path: string, body: unknown): Promise<boolean> {
  try {
    await apiRequest("POST", path, {
      body,
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    return true;
  } catch (error) {
    console.error(`[public-requests] POST ${path} failed`, error);
    return false;
  }
}

/** "exists" carries the status of the email's pending or accepted application (BUG-004: no second application). */
export type TrainerApplicationResult = { ok: true } | { ok: false; existing: "new" | "in_review" | "approved" | null };

export async function submitTrainerApplication(dto: TrainerApplicationDto): Promise<TrainerApplicationResult> {
  const path = "/api/v1/requests/trainer-applications";
  try {
    await apiRequest("POST", path, { body: dto, cache: "no-store", signal: AbortSignal.timeout(15_000) });
    return { ok: true };
  } catch (error) {
    if (error instanceof ApiError && error.status === 409) {
      const detail = error.details.detail as { code?: string; status?: string } | undefined;
      if (detail?.code === "trainer_application_exists") {
        const status = detail.status === "approved" || detail.status === "in_review" ? detail.status : "new";
        return { ok: false, existing: status };
      }
    }
    console.error(`[public-requests] POST ${path} failed`, error);
    return { ok: false, existing: null };
  }
}

export function submitCompanyTrainingRequest(dto: CompanyTrainingRequestDto): Promise<boolean> {
  return submit("/api/v1/requests/company-training", dto);
}
