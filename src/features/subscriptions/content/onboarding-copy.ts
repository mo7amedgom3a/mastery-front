import type { OnboardingContact } from "@/lib/api/subscriptions";

/**
 * Company plans are onboarded by the Mastery B2B team: after paying, the company is contacted to set up
 * its team's programs instead of picking courses itself. Copy shared by the plan page, the team review
 * step, the checkout success page and "اشتراكي".
 */
export const onboardingCopy = {
  title: "سيتواصل معك فريق Mastery B2B",
  message: "سيتواصل معك فريق Mastery B2B لبدء التهيئة وإعداد برامج فريقك. لا تحتاج إلى اختيار الدورات بنفسك.",
  contactHeading: "مسؤول التهيئة",
  email: "البريد الإلكتروني",
  phone: "اتصال",
  whatsapp: "واتساب",
  howTitle: "كيف تبدأ",
  steps: [
    "اختر حجم فريقك وأتمّ الدفع",
    "يتواصل معك فريق Mastery B2B خلال يوم عمل",
    "نجهّز معاً برامج فريقك ونضيف الموظفين",
  ],
  reviewNote: "بعد الدفع، يتواصل معك فريق Mastery B2B لبدء التهيئة وإعداد برامج فريقك.",
  choosePerLearner: (n: number) => `حتى ${n} برامج لكل موظف، نختارها معك أثناء التهيئة`,
  planDetails: "تفاصيل الباقة",
  planType: "نوع الباقة",
  billing: "الفوترة",
  yearly: "سنوية",
  monthly: "شهرية",
  seats: "عدد المقاعد",
  company: "الشركة",
  startedOn: "بدأ في",
  coursesPerLearner: "البرامج لكل موظف",
} as const;

/** Shown until the API answers (or if it is down), so the message always carries a person to contact. */
export const DEFAULT_ONBOARDING_CONTACT: OnboardingContact = {
  first_name: "ابراهيم",
  last_name: "حجازي",
  full_name: "ابراهيم حجازي",
  email: "ebrahim@emasteryacademy.com",
  position: "مدير تطوير الأعمال",
  phone: null,
  whatsapp: null,
  message_ar: null,
};
