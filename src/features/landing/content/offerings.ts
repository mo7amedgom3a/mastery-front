import type { Route } from "next";

import type { BrandColor } from "@/components/ui/brand-colors";
import { PACKAGES_LISTED } from "@/config/catalog";
import { routes } from "@/config/routes";

export type OfferingId =
  | "courses"
  | "diplomas"
  | "live"
  | "labs"
  | "mastery-ai"
  | "packages"
  | "bundles"
  | "consultations"
  | "podcast"
  | "business";

export type Offering = {
  id: OfferingId;
  label: string;
  title: string;
  body: string;
  points: readonly string[];
  cta: { label: string; href: Route };
  color: BrandColor;
  // Poster field is disabled for now; kept for a possible return of the colour-block panel.
  // /** Large word set on the poster field. */
  // poster: string;
};

const allOfferings: readonly Offering[] = [
  {
    id: "courses",
    label: "الدورات",
    title: "دورات مسجّلة تتعلّمها بإيقاعك",
    body: "محتوى عملي مركّز يقدّمه خبراء ماستري، تشاهده متى شئت ومن أي جهاز، وتطبّق ما تتعلّمه في عملك فوراً.",
    points: ["وصول مرن من أي جهاز", "تمارين وتطبيقات عملية", "شهادة إتمام إلكترونية"],
    cta: { label: "تصفّح الدورات", href: routes.courses },
    color: "coral",
    // poster: "تعلّم",
  },
  {
    id: "diplomas",
    label: "الدبلومات",
    title: "دبلومات احترافية مسجّلة أو بث مباشر",
    body: "مسارات أعمق تجمع عدة وحدات تدريبية في برنامج متكامل مع خبراء ماستري وتنتهي بشهادة: شاهدها مسجّلة بإيقاعك، أو احضرها بثاً مباشراً على دفعات بمواعيد محددة.",
    points: ["برامج متكاملة متعددة الوحدات", "مسجّلة أو بث مباشر على دفعات", "تفاعل مباشر مع المدرّب وأسئلة حيّة"],
    cta: { label: "تصفّح الدبلومات", href: routes.diplomas },
    color: "yellow",
    // poster: "تخصّص",
  },
  {
    id: "live",
    label: "البث المباشر",
    title: "دورات ودبلومات بث مباشر بمواعيد محددة",
    body: "احضر مع المدرّب مباشرة على دفعات بمواعيد معلنة، واسأل وناقش وطبّق مع زملائك، ثم ارجع للتسجيل متى شئت.",
    points: ["جلسات حيّة مع المدرّب", "دفعات بمواعيد واضحة", "تسجيل الجلسات للمراجعة"],
    cta: { label: "شاهد البث القادم", href: routes.live },
    color: "pink",
  },
  {
    id: "labs",
    label: "المحاكاة",
    title: "مختبرات محاكاة تتخذ فيها القرار بنفسك",
    body: "سيناريوهات من بيئات عمل حقيقية: أرقام فعلية، وعملاء وزملاء يتفاعلون مع كل قرار تتخذه، ومراقب يقيّم أداءك فوراً. تتعلّم بالممارسة لا بالمشاهدة.",
    points: ["مواقف عمل حقيقية في مجالات متعددة", "شخصيات تتفاعل مع قراراتك", "تقييم فوري لمهاراتك"],
    cta: { label: "جرّب المختبرات", href: routes.labs },
    color: "teal",
  },
  {
    id: "mastery-ai",
    label: "ماستري الذكي",
    title: "ماستري الذكي: مساعد مذاكرة من محاضراتك",
    body: "اسأل عن أي فكرة في دوراتك، فيجيبك من محاضراتك أنت ويذكر الدرس والدقيقة، ثم يحوّل ما تتعلّمه إلى خرائط ذهنية واختبارات وبطاقات مراجعة وخطة مذاكرة.",
    points: ["إجابات من محاضراتك مع الدرس والدقيقة", "خرائط ذهنية واختبارات وبطاقات مراجعة", "خطة مذاكرة وملخّصات PDF"],
    cta: { label: "تعرّف على ماستري الذكي", href: routes.feature("mastery-ai") },
    color: "purple",
  },
  {
    id: "packages",
    label: "الباقات",
    title: "باقات تجمع عدة دورات في مسار واحد",
    body: "اختر باقة مصمّمة حول هدف مهني واضح — التسويق، المالية، المبيعات أو التميز الوظيفي — واحصل على عدد من الدورات معاً.",
    points: ["دورات مختارة حول هدف واحد", "قيمة أعلى من الشراء المنفرد", "مسار تعلّم واضح"],
    cta: { label: "تصفّح الباقات", href: routes.packages },
    color: "green",
    // poster: "باقات",
  },
  {
    id: "bundles",
    label: "الحزم",
    title: "حزم تجمع دبلوماً ودورات واستشارة",
    body: "حزم ماستري تجمع منتجات مختلفة — دبلوم ودورات واستشارة — في عرض واحد بسعر أوفر من شراء كل منها وحده.",
    points: ["منتجات مختلفة في عرض واحد", "سعر أوفر من الشراء المنفرد", "مختارة حول هدف واضح"],
    cta: { label: "تصفّح الحزم", href: routes.section("bundles") },
    color: "sky",
  },
  {
    id: "consultations",
    label: "الاستشارات",
    title: "جلسات فردية مع خبير في مجالك",
    body: "احجز استشارة واحدة أو برنامج إرشاد من عدة جلسات مع خبراء ماستري، واحصل على إجابات مخصّصة لمشروعك أو مسيرتك.",
    points: ["جلسات فردية عبر اجتماع مرئي", "مواعيد متاحة للحجز", "استشارة أو برنامج إرشاد"],
    cta: { label: "احجز استشارة", href: routes.consultations },
    color: "lilac",
    // poster: "استشر",
  },
  {
    id: "podcast",
    label: "البودكاست",
    title: "بودكاست كرسي ماستري",
    body: "حلقات مجانية يحاور فيها خبراء ماستري قادة ومتخصصين في مجالاتهم، تسمعها أو تشاهدها لتأخذ خبرة عملية مختصرة.",
    points: ["حلقات مجانية", "حوارات مع خبراء الممارسة", "خبرة مختصرة تسمعها في أي وقت"],
    cta: { label: "شاهد الحلقات", href: routes.section("expert-videos") },
    color: "purple",
  },
  {
    id: "business",
    label: "للشركات",
    title: "تدريب فرق العمل في مجالات متعددة",
    body: "برامج تدريبية للموظفين في التسويق والمبيعات والإدارة والمالية والموارد البشرية وغيرها، مع متابعة وتقارير لمدراء التدريب.",
    points: ["برامج حسب احتياج الفريق", "متابعة تقدّم الموظفين", "تقارير لمدراء التدريب"],
    cta: { label: "اطلب عرضاً لشركتك", href: routes.businessB2b },
    color: "teal",
    // poster: "فرق",
  },
];

export const offerings: readonly Offering[] = allOfferings.filter((offering) => PACKAGES_LISTED || offering.id !== "packages");
