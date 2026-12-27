/** The product a visitor asks about from its own page, and the questions the page suggests about it. */

/** The backend's names (`FocusProductType` and `Suggestion` in `advisor/application/product_focus.py`). */
export const FOCUS_PRODUCT_TYPES = ["course", "diploma", "live_diploma", "package", "bundle", "consultation", "subscription"] as const;
export type FocusProductType = (typeof FOCUS_PRODUCT_TYPES)[number];

export const PRODUCT_SUGGESTIONS = ["skills", "outcomes", "audience", "similar", "schedule", "expert", "includes", "plans", "cancel", "certificate", "payment", "syllabus"] as const;
export type ProductSuggestion = (typeof PRODUCT_SUGGESTIONS)[number];

export const PRODUCT_SLUG_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,259}$/;

/** The page that lists every plan is asked about under this slug (`SUBSCRIPTIONS_SLUG` in the backend). */
export const SUBSCRIPTIONS_SLUG = "subscriptions";

export type AdvisorProductFocus = { type: FocusProductType; slug: string; title: string };

export const sameProduct = (a: AdvisorProductFocus | null, b: AdvisorProductFocus | null) => a?.type === b?.type && a?.slug === b?.slug;

const NOUN: Record<FocusProductType, string> = {
  course: "هذه الدورة",
  diploma: "هذه الدبلومة",
  live_diploma: "هذه الدبلومة المباشرة",
  package: "هذه الباقة",
  bundle: "هذه الحزمة",
  consultation: "هذه الاستشارة",
  subscription: "اشتراك ماستري",
};

/** What a page offers to ask: the questions its kind of product can answer best. */
const SUGGESTIONS: Record<FocusProductType, readonly ProductSuggestion[]> = {
  course: ["skills", "outcomes", "audience", "certificate", "payment", "similar"],
  diploma: ["syllabus", "skills", "audience", "certificate", "payment", "similar"],
  live_diploma: ["schedule", "syllabus", "skills", "audience", "certificate", "payment", "similar"],
  package: ["skills", "outcomes", "audience", "similar"],
  bundle: ["skills", "outcomes", "audience", "similar"],
  consultation: ["outcomes", "audience", "expert", "similar"],
  subscription: ["includes", "plans", "cancel"],
};

/** Short chip words; the chat shows the whole question (`productQuestion`). */
const LABEL: Record<ProductSuggestion, string> = {
  skills: "ما المهارات التي سأكتسبها؟",
  outcomes: "ما الذي سأستطيع فعله بعدها؟",
  audience: "لمن تناسب؟",
  similar: "هل توجد برامج مشابهة؟",
  schedule: "متى تبدأ وما مواعيدها؟",
  expert: "من الخبير الذي يقدمها؟",
  includes: "ماذا يشمل الاشتراك؟",
  plans: "ما الفرق بين الباقات؟",
  cancel: "هل يمكنني الإلغاء متى شئت؟",
  certificate: "ما الشهادة التي سأحصل عليها؟",
  payment: "كم السعر وما طرق الدفع؟",
  syllabus: "ما المحاور وماذا سأدرس؟",
};

/** The same words the server asks for a suggestion id, so the chat shows what was really asked. */
const QUESTION: Record<ProductSuggestion, (noun: string) => string> = {
  skills: (noun) => `ما المهارات التي سأكتسبها من ${noun}؟`,
  outcomes: (noun) => `ما الذي سأستطيع فعله بعد ${noun}؟`,
  audience: (noun) => `لمن تناسب ${noun}؟`,
  similar: (noun) => `هل توجد برامج مشابهة ل${noun}؟ وما الفرق بينها؟`,
  schedule: (noun) => `متى تبدأ ${noun} وما مواعيدها؟`,
  expert: (noun) => `من الخبير الذي يقدم ${noun}؟`,
  includes: (noun) => `ماذا يشمل ${noun}؟`,
  plans: (noun) => `ما الفرق بين باقات ${noun}؟ وأيها يناسبني؟`,
  cancel: (noun) => `هل يمكنني إلغاء ${noun} متى شئت؟`,
  certificate: (noun) => `ما الشهادة التي سأحصل عليها من ${noun}؟ وهل هي معتمدة؟`,
  payment: (noun) => `كم سعر ${noun}؟ وما طرق الدفع والتقسيط؟`,
  syllabus: (noun) => `ما محاور ${noun} وماذا سأدرس فيها؟`,
};

export const productNoun = (type: FocusProductType) => NOUN[type];
export const productQuestion = (suggestion: ProductSuggestion, type: FocusProductType) => QUESTION[suggestion](NOUN[type]);
export const productSuggestions = (type: FocusProductType) => SUGGESTIONS[type].map((id) => ({ id, label: LABEL[id] }));

/** «هل يفيدني في مجالي؟»: the visitor completes it with their field, then sends it. */
export const FIELD_QUESTION_START = "هل تفيدني إذا كنت أعمل في مجال ";
