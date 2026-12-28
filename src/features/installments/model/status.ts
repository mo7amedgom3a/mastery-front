import type { StatusView } from "@/features/orders/model/status";
import type { InstallmentContract, InstallmentPayment } from "@/lib/api/installments";

const CONTRACT: Record<InstallmentContract["status"], StatusView> = {
  pending_payment: { label: "بانتظار الدفع", tag: "ma-tag--yellow" },
  abandoned: { label: "لم يكتمل", tag: "ma-tag--soft" },
  schedule_pending: { label: "منتظم", tag: "ma-tag--green" },
  active: { label: "منتظم", tag: "ma-tag--green" },
  past_due: { label: "قسط متأخر", tag: "ma-tag--pink" },
  collections: { label: "قسط متأخر", tag: "ma-tag--pink" },
  disputed: { label: "معلّق للمراجعة", tag: "ma-tag--yellow" },
  completed: { label: "مكتمل السداد", tag: "ma-tag--green" },
  canceled: { label: "متوقف", tag: "ma-tag--soft" },
};

export const contractStatus = (contract: Pick<InstallmentContract, "status">): StatusView => CONTRACT[contract.status];

const PAYMENT: Record<InstallmentPayment["status"], StatusView> = {
  scheduled: { label: "قادم", tag: "ma-tag--soft" },
  invoiced: { label: "قيد السحب", tag: "ma-tag--yellow" },
  failed: { label: "متأخر", tag: "ma-tag--pink" },
  paid: { label: "مدفوع", tag: "ma-tag--green" },
  void: { label: "أُلغي", tag: "ma-tag--soft" },
};

export const installmentStatus = (payment: Pick<InstallmentPayment, "status">): StatusView => PAYMENT[payment.status];

/** Why the bank refused a payment, for the codes a customer can do something about. */
const FAILURES: Record<string, string> = {
  insufficient_funds: "الرصيد غير كافٍ في البطاقة.",
  expired_card: "انتهت صلاحية البطاقة. غيّرها ثم يُسحب القسط.",
  incorrect_cvc: "بيانات البطاقة غير صحيحة. غيّر البطاقة.",
  lost_card: "البطاقة موقوفة. استخدم بطاقة أخرى.",
  stolen_card: "البطاقة موقوفة. استخدم بطاقة أخرى.",
  authentication_required: "يطلب بنكك تأكيد العملية. أكّدها من رابط السداد.",
};

export function failureText(code: string | null | undefined): string {
  return (code && FAILURES[code]) || "رفض البنك عملية السحب. ادفع من رابط السداد أو غيّر البطاقة.";
}

export function nextPayment(contract: InstallmentContract): InstallmentPayment | null {
  return contract.installments.find((payment) => payment.status !== "paid" && payment.status !== "void") ?? null;
}
