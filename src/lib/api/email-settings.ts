import { apiRequest } from "@/lib/api/client";

/**
 * The e-mail settings page behind the unsubscribe link of learning / marketing e-mails (`/emails/unsubscribe`).
 * No sign-in: the signed token from the link names the customer. Handwritten types: two small public endpoints.
 */
export type EmailPreferences = {
  learning: boolean;
  marketing: boolean;
  /** Stopped by the team: shown, but not changeable here. */
  learning_locked: boolean;
  marketing_locked: boolean;
};

export const emailSettingsPaths = {
  read: "/api/v1/emails/preferences/read",
  update: "/api/v1/emails/preferences",
} as const;

export function readEmailPreferences(token: string): Promise<EmailPreferences> {
  return apiRequest<EmailPreferences>("POST", emailSettingsPaths.read, {
    body: { token },
    sameOrigin: typeof window !== "undefined",
  });
}

export function updateEmailPreferences(
  token: string,
  changes: Partial<Pick<EmailPreferences, "learning" | "marketing">>,
): Promise<EmailPreferences> {
  return apiRequest<EmailPreferences>("POST", emailSettingsPaths.update, {
    body: { token, ...changes },
    sameOrigin: typeof window !== "undefined",
  });
}
