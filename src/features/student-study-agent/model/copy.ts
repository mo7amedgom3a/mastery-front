import type { StudyArtifact, StudyArtifactKind, StudyCardRating, StudyDifficulty, StudyMode, StudyModeSettings, StudyNote, StudyPlanSession, StudyWeekday } from "@/lib/api/study";
import { formatClock, formatCount } from "@/lib/format";

/** The API's limit. */
export const MAX_MESSAGE = 8000;
/** From here the box shows how much room is left. */
export const LONG_MESSAGE = 7000;

export const MODES: { value: StudyMode; label: string; hint: string }[] = [
  { value: "direct", label: "مباشر", hint: "إجابة واضحة من محاضراتك" },
  { value: "socratic", label: "سقراطي", hint: "يقودك إلى الإجابة بسؤال بعد سؤال" },
  { value: "simple", label: "مبسّط", hint: "شرح بلغة سهلة وأمثلة قريبة" },
  { value: "examiner", label: "ممتحن", hint: "يسألك ويقيّم إجاباتك" },
  { value: "custom", label: "مخصّص", hint: "تختار الأسلوب والطول والمستوى" },
];

export const modeLabel = (mode: string) => MODES.find((item) => item.value === mode)?.label ?? MODES[0].label;

export const MODE_SETTINGS: { name: keyof StudyModeSettings; label: string; options: { value: string; label: string }[] }[] = [
  {
    name: "tone",
    label: "الأسلوب",
    options: [
      { value: "friendly", label: "ودّي" },
      { value: "formal", label: "رسمي" },
      { value: "encouraging", label: "مشجّع" },
    ],
  },
  {
    name: "length",
    label: "طول الإجابة",
    options: [
      { value: "short", label: "قصيرة" },
      { value: "medium", label: "متوسطة" },
      { value: "long", label: "مفصّلة" },
    ],
  },
  {
    name: "level",
    label: "المستوى",
    options: [
      { value: "beginner", label: "مبتدئ" },
      { value: "intermediate", label: "متوسط" },
      { value: "advanced", label: "متقدّم" },
    ],
  },
];

/** The count on the button that opens the sources. */
export const SOURCE_FORMS = { one: "مصدر واحد محدد", two: "مصدران محددان", few: "مصادر محددة", many: "مصدرًا محددًا" } as const;
export const COURSE_FORMS = { one: "دورة واحدة", two: "دورتان", few: "دورات", many: "دورة" } as const;
export const LESSON_FORMS = { one: "درس واحد", two: "درسان", few: "دروس", many: "درسًا" } as const;
export const QUESTION_FORMS = { one: "سؤال واحد", two: "سؤالان", few: "أسئلة", many: "سؤالًا" } as const;
export const CARD_FORMS = { one: "بطاقة واحدة", two: "بطاقتان", few: "بطاقات", many: "بطاقة" } as const;
export const NOTE_FORMS = { one: "ملاحظة واحدة", two: "ملاحظتان", few: "ملاحظات", many: "ملاحظة" } as const;
export const MINUTE_FORMS = { one: "دقيقة واحدة", two: "دقيقتان", few: "دقائق", many: "دقيقة" } as const;
export const SESSION_FORMS = { one: "جلسة واحدة", two: "جلستان", few: "جلسات", many: "جلسة" } as const;
export const MESSAGE_FORMS = { one: "رسالة واحدة", two: "رسالتان", few: "رسائل", many: "رسالة" } as const;
export const FILE_FORMS = { one: "ملف واحد", two: "ملفان", few: "ملفات", many: "ملفًا" } as const;
export const PAGE_FORMS = { one: "صفحة واحدة", two: "صفحتان", few: "صفحات", many: "صفحة" } as const;

/** A passage from the first seconds of a lesson has no minute worth showing: "0:00" only looks broken. */
const FIRST_SECONDS = 5;
export const citedAt = (start: number | null | undefined): string | null => (typeof start === "number" && start >= FIRST_SECONDS ? formatClock(start) : null);

/** Why an answer did not come, in the student's words. A failed answer is not counted; a stopped one may be. */
export function turnErrorText(code: string | null): string {
  switch (code) {
    case "stopped":
      return "أوقفت هذه الإجابة.";
    case "no_courses":
      return "لا توجد في حسابك دورة فعّالة يمكن المذاكرة منها الآن.";
    case "conversation_deleted":
      return "حُذفت هذه المحادثة.";
    case "too_large":
      return "هذا السؤال أكبر من أن يُجاب في رسالة واحدة، ولم يُخصم منك شيء. اسأل عن جزء أصغر.";
    default:
      return "تعذّر إكمال الإجابة، ولم تُحسب من رسائل اليوم.";
  }
}

export const WEEKDAYS: { value: StudyWeekday; label: string }[] = [
  { value: "sun", label: "الأحد" },
  { value: "mon", label: "الاثنين" },
  { value: "tue", label: "الثلاثاء" },
  { value: "wed", label: "الأربعاء" },
  { value: "thu", label: "الخميس" },
  { value: "fri", label: "الجمعة" },
  { value: "sat", label: "السبت" },
];

export const SESSION_LABEL: Record<StudyPlanSession["kind"], string> = {
  study: "مذاكرة",
  review: "مراجعة واختبار قصير",
  final: "مراجعة أخيرة واختبار",
};

/** Why these choices give no plan, or why it was not saved. */
export function planErrorText(code: string | null): string {
  switch (code) {
    case "course_not_found":
      return "لم تعد هذه الدورة متاحة في حسابك.";
    case "course_finished":
      return "أنهيت دروس هذه الدورة كلها. لتعيد المذاكرة، اختر الدرس الذي تبدأ منه.";
    case "nothing_left":
      return "لا توجد دروس بعد الدرس الذي اخترته. ابدأ من درس قبله.";
    case "lesson_not_found":
      return "لم يعد هذا الدرس في الدورة. اختر درسًا آخر للبداية.";
    case "ends_before_start":
      return "تاريخ الانتهاء قبل تاريخ البداية.";
    case "no_days":
      return "اختر يومًا واحدًا على الأقل.";
    case "too_long":
      return "بهذه المدة تطول الخطة أكثر من سنة. زد الأيام أو الدقائق.";
    case "plan_changed":
      return "تغيّرت الخطة منذ عرضها، وهذه هي المحدّثة. راجعها ثم احفظها.";
    case "planner_full":
      return "مخططك ممتلئ بالخطط. أرشف خطة لا تحتاجها ثم احفظ هذه.";
    default:
      return "تعذّر الوصول إلى خطتك. حاول مرة أخرى.";
  }
}

/** `counts`: how many questions or cards the student may ask for; the first is what they get without choosing. */
export const ARTIFACT_KINDS: { value: StudyArtifactKind; label: string; hint: string; counts?: readonly number[] }[] = [
  { value: "mind_map", label: "خريطة ذهنية", hint: "الأفكار وفروعها" },
  { value: "flowchart", label: "مخطط خطوات", hint: "عملية خطوة بخطوة" },
  { value: "quiz", label: "اختبار قصير", hint: "أسئلة بلا وقت محدد، تتابعها متى شئت", counts: [8, 5, 12, 15] },
  { value: "exam", label: "امتحان تجريبي", hint: "بوقت محدد ونتيجة في النهاية", counts: [20, 10, 30] },
  { value: "flashcards", label: "بطاقات مراجعة", hint: "تعود إليك في موعدها", counts: [16, 8, 30] },
  { value: "study_guide", label: "دليل دراسي", hint: "المفاهيم والمصطلحات وأسئلة للمراجعة" },
  { value: "briefing", label: "ملخص سريع", hint: "أهم ما في محاضراتك في صفحة" },
  { value: "timeline", label: "خط زمني", hint: "الأحداث بتواريخها، أو مراحل العملية بالترتيب" },
];
/** Read as text, kept in versions and downloaded as PDF. */
export const isWritten = (kind: string) => kind === "study_guide" || kind === "briefing" || kind === "timeline";
/** What the button will make, with how many. The counts on offer are never one or two. */
export function createLabel(kind: StudyArtifactKind, count?: number): string {
  switch (kind) {
    case "quiz":
      return `أنشئ اختبارًا قصيرًا من ${formatCount(count ?? 0, QUESTION_FORMS)}`;
    case "exam":
      return `أنشئ امتحانًا تجريبيًا من ${formatCount(count ?? 0, QUESTION_FORMS)}`;
    case "flashcards":
      return `أنشئ ${formatCount(count ?? 0, CARD_FORMS)} للمراجعة`;
    case "mind_map":
      return "أنشئ خريطة ذهنية";
    case "flowchart":
      return "أنشئ مخطط خطوات";
    case "study_guide":
      return "أنشئ دليلًا دراسيًا";
    case "briefing":
      return "أنشئ ملخصًا سريعًا";
    case "timeline":
      return "أنشئ خطًا زمنيًا";
  }
}
export const artifactKindLabel = (kind: string) => ARTIFACT_KINDS.find((item) => item.value === kind)?.label ?? "عنصر";

export const DIFFICULTIES: { value: StudyDifficulty; label: string }[] = [
  { value: "easy", label: "سهل" },
  { value: "medium", label: "متوسط" },
  { value: "hard", label: "صعب" },
];

export const CARD_RATINGS: { value: StudyCardRating; label: string; hint: string }[] = [
  { value: "again", label: "نسيتها", hint: "تعود الآن" },
  { value: "hard", label: "بصعوبة", hint: "تعود قريبًا" },
  { value: "good", label: "تذكّرتها", hint: "تعود لاحقًا" },
  { value: "easy", label: "سهلة", hint: "تعود بعد مدة أطول" },
];

/** What is happening to an item that is being made. */
export function artifactProgressText({ kind, status, progress }: Pick<StudyArtifact, "kind" | "status" | "progress">): string {
  if (status === "queued" || !progress) return "يبدأ الآن…";
  switch (progress.step) {
    case "read":
      return "يقرأ المحاضرات…";
    case "outline":
      return "يرتّب الأفكار الرئيسية…";
    case "branches":
      return progress.total ? `يكتب الفروع: ${progress.done ?? 0} من ${progress.total}` : "يكتب الفروع…";
    case "write": {
      const what = kind === "flashcards" ? "يكتب البطاقات" : kind === "quiz" || kind === "exam" ? "يكتب الأسئلة ويراجعها" : isWritten(kind) ? "يكتب النص ويراجعه مع المصادر" : "يكتب الرسم";
      return progress.total ? `${what}: ${progress.done ?? 0} من ${progress.total}` : `${what}…`;
    }
  }
}

/** Why an item was not made. A failed item is given back to the day's count. */
export function artifactErrorText({ status, error_code: code }: Pick<StudyArtifact, "status" | "error_code">): string {
  if (status === "cancelled") return "أوقفت تجهيزه.";
  switch (code) {
    case "not_covered":
      return "محاضراتك لا تشرح هذا الموضوع بما يكفي. جرّب موضوعًا آخر.";
    case "no_text":
      return "هذه الدروس لم تُجهّز للمذاكرة بعد. اختر دروسًا أخرى.";
    case "choose_source":
      return "اكتب موضوعًا، أو اختر دورة واحدة أو دروسًا من المصادر.";
    case "no_courses":
      return "لا توجد في حسابك دورة فعّالة يمكن المذاكرة منها الآن.";
    case "too_large":
      return "هذه المصادر أكبر من حد النقاط لعنصر واحد، ولم يُخصم منك شيء. اختر دروسًا أقل أو موضوعًا أضيق.";
    case "refused":
      return "لا أستطيع التجهيز من هذا الموضوع. اكتب موضوعًا من محاضراتك.";
    default:
      return "تعذّر التجهيز، ولم يُحسب من حد اليوم. حاول مجددًا.";
  }
}

/** Why a quiz or an exam could not be started, saved or finished. */
export function attemptErrorText(code: string | null): string {
  switch (code) {
    case "attempts_limit":
      return "بدأت محاولات كثيرة اليوم. حاول مجددًا غدًا.";
    case "access_ended":
      return "دروس هذا الاختبار لم تعد متاحة في حسابك.";
    case "artifact_not_found":
    case "attempt_not_found":
      return "تعذّر العثور على هذا الاختبار. قد يكون محذوفًا.";
    case "grading_unavailable":
      return "حُفظت إجابتك، لكن تعذّر تصحيحها الآن. حاول مجددًا بعد قليل.";
    default:
      return "تعذّر الاتصال. تحقق من الإنترنت ثم حاول مجددًا.";
  }
}

/** The longest note the API keeps. */
export const NOTE_MAX = 160;

export const NOTE_KINDS: { value: StudyNote["kind"]; label: string; title: string; example: string }[] = [
  { value: "goal", label: "هدف", title: "أهدافك", example: "أريد اجتياز اختبار الشهادة في مارس" },
  { value: "background", label: "عملك", title: "عملك ومشروعك", example: "أدير متجرًا إلكترونيًا للعطور" },
  { value: "preference", label: "تفضيل", title: "ما تفضّله في الشرح", example: "أفضّل الأمثلة العملية القصيرة" },
  { value: "difficulty", label: "صعوبة", title: "ما تجده صعبًا", example: "أجد المؤشرات المالية صعبة" },
  { value: "schedule", label: "وقتك", title: "وقتك للدراسة", example: "أدرس ساعة كل مساء" },
];
