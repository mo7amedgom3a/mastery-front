import type { GiftDetails } from "@/features/checkout/api/use-start-checkout";

/** Same limits as the backend (`gifts/domain/gifts.py`). */
export const MAX_MESSAGE = 300;
export const MAX_NAME = 80;

export const EMPTY_GIFT: GiftDetails = { recipientName: "", recipientEmail: "", message: "", senderName: "" };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export type GiftErrors = Partial<Record<keyof GiftDetails, string>>;

export function emailProblem(email: string, ownEmail: string | null): string | undefined {
  const value = email.trim();
  if (!EMAIL.test(value)) return "اكتب بريداً إلكترونياً صحيحاً.";
  if (ownEmail && value.toLowerCase() === ownEmail.trim().toLowerCase()) return "هذا بريدك أنت. اكتب بريد الشخص الذي تهديه.";
  return undefined;
}

export function giftErrors(gift: GiftDetails, ownEmail: string | null): GiftErrors {
  const errors: GiftErrors = {};
  if (!gift.recipientName.trim()) errors.recipientName = "اكتب اسم الشخص الذي تهديه.";
  const email = emailProblem(gift.recipientEmail, ownEmail);
  if (email) errors.recipientEmail = email;
  return errors;
}

/** A gifted plan is one period, never renewed. */
export function periodText(interval: string | null | undefined): string | null {
  return interval === "year" ? "سنة كاملة" : interval === "month" ? "شهر كامل" : null;
}
