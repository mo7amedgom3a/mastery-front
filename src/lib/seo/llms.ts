import "server-only";

import { PACKAGES_LISTED } from "@/config/catalog";
import { getSiteUrl } from "@/config/env";
import { routes } from "@/config/routes";
import { siteConfig } from "@/config/site";
import { getAllBlogPosts } from "@/features/blog/api/get-blog-posts";
import { aboutCopy, heroCopy } from "@/features/landing/content/copy";
import { fallbackFaqs } from "@/features/landing/content/faqs";
import { offerings } from "@/features/landing/content/offerings";
import { getLiveTrainings } from "@/features/live-training/api/get-live-trainings";
import { featuresPageCopy, platformFeatures } from "@/features/platform-features/content/features";
import { loadPricingPage } from "@/features/subscriptions/api/load-plans";
import { getAllCatalogCards, getCatalogExperts, type CatalogCard } from "@/lib/api/browse";
import { cachedRead, valueOf } from "@/lib/api/server-cache";
import { productHref } from "@/lib/catalog/product-href";

/** Seconds the llms files are cached; admin publishes also refresh them through the `sitemap` tag. */
export const LLMS_REVALIDATE_SECONDS = 3600;

const read = cachedRead(LLMS_REVALIDATE_SECONDS, ["sitemap"]);

/** How many entries per list the short /llms.txt carries; /llms-full.txt carries all of them. */
const SHORT_LIMITS = { courses: 30, experts: 20, posts: 10 } as const;

const TYPE_LABELS: Record<string, string> = {
  course: "دورة مسجّلة",
  diploma: "دبلوم",
  package: "باقة",
  consultation: "استشارة",
  bundle: "حزمة",
};

/** One line of Markdown: no line breaks, and no brackets that would break a `[label](url)` link. */
function inline(value: string | null | undefined): string {
  return (value ?? "").replace(/\s+/g, " ").replace(/[[\]]/g, "").trim();
}

function usd(amount: number): string {
  return `$${Number.isInteger(amount) ? amount : amount.toFixed(2)}`;
}

function cardPrice(card: CatalogCard): string | null {
  const price = card.price;
  if (!price || price.amount == null) return null;
  if (price.amount === 0) return "مجاني";
  const now = usd(price.amount);
  return price.compare_at_amount && price.compare_at_amount > price.amount
    ? `${now} (بدلاً من ${usd(price.compare_at_amount)})`
    : now;
}

function cardLine(card: CatalogCard, siteUrl: string): string | null {
  const href = productHref(card);
  if (!href) return null;
  const hours = card.duration_seconds ? Math.round(card.duration_seconds / 3600) : 0;
  const facts = [
    TYPE_LABELS[card.product_type] ?? null,
    card.instructor_name ? `المدرب: ${inline(card.instructor_name)}` : null,
    card.category ? `المجال: ${inline(card.category)}` : null,
    cardPrice(card) ? `السعر: ${cardPrice(card)}` : null,
    card.lesson_count ? `${card.lesson_count} درساً` : null,
    hours > 0 ? `نحو ${hours} ساعة` : null,
  ].filter(Boolean);
  const summary = inline(card.short_description);
  return `- [${inline(card.title)}](${siteUrl}${href}) — ${facts.join(" · ")}${summary ? `. ${summary}` : ""}`;
}

function productCount(expert: { course_count?: number | null; diploma_count?: number | null; package_count?: number | null; consultation_count?: number | null; live_diploma_count?: number | null }): number {
  return (expert.course_count ?? 0) + (expert.diploma_count ?? 0) + (expert.package_count ?? 0) + (expert.consultation_count ?? 0) + (expert.live_diploma_count ?? 0);
}

function section(title: string, lines: (string | null)[], note?: string): string[] {
  const body = lines.filter((line): line is string => Boolean(line));
  if (body.length === 0) return [];
  return [`## ${title}`, "", ...(note ? [note, ""] : []), ...body, ""];
}

/**
 * The Markdown brief for AI assistants and answer engines (llmstxt.org). `full` lists the whole
 * catalog (/llms-full.txt); otherwise the lists are trimmed and point to the full file. It only
 * restates what is public on the site, every entry linking its canonical page. API failures drop
 * the catalog sections instead of failing the file.
 */
export async function buildLlmsDocument({ full }: { full: boolean }): Promise<string> {
  const siteUrl = getSiteUrl();
  const updated = new Date().toISOString().slice(0, 10);

  const [cardsResult, expertsResult, liveResult, plansResult, postsResult] = await Promise.allSettled([
    getAllCatalogCards({ product_type: ["course", "diploma", ...(PACKAGES_LISTED ? (["package"] as const) : []), "consultation", "bundle"] }, read),
    getCatalogExperts({ limit: 500 }, read),
    getLiveTrainings(),
    loadPricingPage(),
    getAllBlogPosts(),
  ]);
  const cards = valueOf(cardsResult, "llms cards") ?? [];
  const experts = valueOf(expertsResult, "llms experts") ?? [];
  const live = valueOf(liveResult, "llms live trainings") ?? [];
  const plans = (valueOf(plansResult, "llms plans")?.plans ?? []).filter((plan) => plan.audience === "individual");
  const posts = valueOf(postsResult, "llms blog") ?? [];

  const ofType = (type: string) => cards.filter((card) => card.product_type === type);
  const limit = <T,>(items: T[], max: number) => (full ? items : items.slice(0, max));
  const courses = ofType("course");
  const featuredExperts = [...experts]
    .filter((expert) => expert.name?.trim())
    .sort(
      (a, b) =>
        Number(b.is_featured) - Number(a.is_featured) ||
        (a.featured_order ?? 999) - (b.featured_order ?? 999) ||
        productCount(b) - productCount(a),
    );

  const offeringHref: Record<string, string> = {
    courses: routes.courses,
    diplomas: routes.diplomas,
    packages: routes.packages,
    consultations: routes.consultations,
    business: routes.business,
    live: routes.live,
    labs: routes.feature("labs"),
    "mastery-ai": routes.feature("mastery-ai"),
  };

  const pages = [
    ["الصفحة الرئيسية", "/"],
    ["خطط الاشتراك (وصول غير محدود)", routes.subscriptions],
    ["مزايا المنصة وطرق التعلّم", routes.features],
    ["المختبرات العملية", routes.labs],
    ["الدورات", routes.courses],
    ["الدبلومات", routes.diplomas],
    ...(PACKAGES_LISTED ? [["الباقات", routes.packages] as const] : []),
    ["الاستشارات", routes.consultations],
    ["دورات البث المباشر", routes.live],
    ["الخبراء والمدربون", routes.experts],
    ["حلول تدريب الشركات", routes.business],
    ["منصة ماستري للشركات (B2B)", routes.businessB2b],
    ["المدونة", routes.blog],
    ["كتّاب المدونة", routes.blogAuthors],
    ["انضم كمدرب", routes.trainers],
    ["برنامج التسويق بالعمولة", routes.marketers],
    ["التحقق من الشهادات", routes.verify],
    ["سياسة الخصوصية", routes.privacy],
    ["الشروط والأحكام", routes.terms],
    ["شروط التقسيط وتفاصيل الدفع", routes.installmentTerms],
  ] as const;

  const more = (count: number, shown: number) =>
    !full && count > shown ? `القائمة الكاملة (${count}) في [llms-full.txt](${siteUrl}/llms-full.txt).` : undefined;

  return [
    `# ${siteConfig.name} (${siteConfig.nameEn})`,
    "",
    `> ${aboutCopy.paragraphs[0]}`,
    "",
    heroCopy.lead,
    "",
    "## حقائق أساسية",
    "",
    `- الاسم: ${siteConfig.name} — ${siteConfig.nameEn}`,
    `- سنة التأسيس: ${siteConfig.foundingYear}`,
    `- المؤسسون: ${siteConfig.founders.join("، ")}`,
    "- لغة التعليم: العربية",
    "- المجالات: التسويق، الإدارة، القيادة، ريادة الأعمال، التجارة الإلكترونية، الذكاء الاصطناعي، المبيعات، المالية، الموارد البشرية، الحوكمة",
    "- نماذج التعلّم: دورات مسجّلة، دبلومات، دورات بث مباشر، استشارات فردية، مختبرات محاكاة، واشتراكات بوصول غير محدود",
    "- الاعتماد: برامج معتمدة من ماستري أكاديمي – ماليزيا، مع إمكانية الحصول على ساعات تدريب معتمدة دولياً من CPD في المملكة المتحدة",
    "- الأسعار: بالدولار الأمريكي (USD)، والدفع بالبطاقة، أو بالتقسيط عبر تمارا (السعودية والإمارات)، أو بالتقسيط المباشر من ماستري للبرامج المؤهلة",
    ...(cards.length > 0
      ? [`- حجم المكتبة: ${courses.length} دورة، ${ofType("diploma").length} دبلوماً، ${ofType("consultation").length} استشارة، و${featuredExperts.length} خبيراً`]
      : []),
    `- الموقع الرسمي: ${siteUrl}/`,
    `- تطبيق iOS: ${siteConfig.apps.appStore}`,
    `- تطبيق Android: ${siteConfig.apps.googlePlay}`,
    "",
    "## ما تقدّمه الأكاديمية",
    "",
    ...offerings.map(
      (offering) =>
        `- [${offering.label}](${siteUrl}${offeringHref[offering.id] ?? `/#${offering.id}`}): ${offering.title}. ${offering.body}`,
    ),
    "",
    ...(full
      ? [
          "## مزايا المنصة بالتفصيل",
          "",
          ...platformFeatures.flatMap((feature) => [
            `### [${feature.label}](${siteUrl}${routes.feature(feature.slug)})`,
            "",
            feature.answer,
            "",
            ...feature.capabilities.map((item) => `- ${item.title}: ${item.body}`),
            "",
            ...feature.faqs.flatMap((faq) => [`**${faq.question}** ${faq.answer}`, ""]),
          ]),
        ]
      : section(
          "مزايا المنصة",
          platformFeatures.map((feature) => `- [${feature.label}](${siteUrl}${routes.feature(feature.slug)}): ${feature.answer}`),
        )),
    ...section(
      "طرق التعلّم",
      featuresPageCopy.styles.map((style) => `- [${style.name}](${siteUrl}${style.href}): ${style.how}. تناسب: ${style.fit}.`),
    ),
    ...section(
      "خطط الاشتراك للأفراد",
      plans.map(
        (plan) =>
          `- [${inline(plan.title)}](${siteUrl}${plan.href}) — ${plan.price} / ${plan.interval === "year" ? "سنة" : "شهر"}${plan.perMonth ? ` (${plan.perMonth})` : ""}${plan.summary ? `. ${inline(plan.summary)}` : ""}`,
      ),
      `الاشتراك يفتح مكتبة الدورات والدبلومات وفق الخطة. التفاصيل والمقارنة: ${siteUrl}${routes.subscriptions}`,
    ),
    ...section(
      "برامج البث المباشر",
      live.map((training) => {
        const ended = Date.parse(training.endsAt) < Date.now();
        const facts = [
          `المدرب: ${inline(training.trainerName)}`,
          inline(training.dateRange) + (ended ? " (انتهت هذه الدفعة)" : ""),
          inline(training.sessions),
          inline(training.sessionTime),
          training.price.current ? `السعر: ${training.price.current}` : "",
          inline(training.certificate),
        ].filter(Boolean);
        return `- [${inline(training.title)}](${siteUrl}${routes.liveTraining(training.catalogSlug)}) — ${facts.join(" · ")}`;
      }),
      "تدريب تفاعلي مباشر على دفعات بمواعيد محددة؛ صفحة كل برنامج تعرض الدفعة القادمة وطريقة التسجيل أو قائمة الانتظار.",
    ),
    ...section("الدبلومات", ofType("diploma").map((card) => cardLine(card, siteUrl))),
    ...section("الباقات", ofType("package").map((card) => cardLine(card, siteUrl))),
    ...section("الحزم", ofType("bundle").map((card) => cardLine(card, siteUrl))),
    ...section(
      full ? "الدورات المسجّلة" : "أبرز الدورات المسجّلة",
      limit(courses, SHORT_LIMITS.courses).map((card) => cardLine(card, siteUrl)),
      more(courses.length, SHORT_LIMITS.courses),
    ),
    ...(full ? section("الاستشارات الفردية", ofType("consultation").map((card) => cardLine(card, siteUrl))) : []),
    ...section(
      "الخبراء والمدربون",
      limit(featuredExperts, SHORT_LIMITS.experts).map((expert) => {
        const counts = [
          expert.course_count ? `دورات: ${expert.course_count}` : null,
          expert.diploma_count ? `دبلومات: ${expert.diploma_count}` : null,
          expert.consultation_count ? `استشارات: ${expert.consultation_count}` : null,
        ].filter(Boolean);
        const about = inline(expert.headline ?? expert.specialized);
        const fields = expert.categories?.length ? `المجالات: ${expert.categories.map(inline).join("، ")}` : null;
        return `- [${inline(expert.name)}](${siteUrl}${routes.expert(expert.key, expert.name)})${about ? ` — ${about}` : ""}${[fields, ...counts].filter(Boolean).length ? ` · ${[fields, ...counts].filter(Boolean).join(" · ")}` : ""}`;
      }),
      more(featuredExperts.length, SHORT_LIMITS.experts),
    ),
    ...section(
      full ? "مقالات المدونة" : "أحدث مقالات المدونة",
      limit(posts, SHORT_LIMITS.posts).map(
        (post) =>
          `- [${inline(post.title)}](${siteUrl}${routes.blogPost(post.slug)})${post.author?.name ? ` — ${inline(post.author.name)}` : ""}${post.summary ? `: ${inline(post.summary)}` : ""}`,
      ),
    ),
    "## الأسئلة الشائعة",
    "",
    ...[...fallbackFaqs, ...featuresPageCopy.faqs].flatMap((faq) => [`### ${faq.question}`, "", faq.answer, ""]),
    "## صفحات أساسية",
    "",
    ...pages.map(([label, path]) => `- [${label}](${siteUrl}${path})`),
    "",
    "## ملفات آلية",
    "",
    `- [خريطة الموقع](${siteUrl}/sitemap.xml)`,
    `- [خلاصة المدونة RSS](${siteUrl}/feed.xml)`,
    `- [ملخص الموقع llms.txt](${siteUrl}/llms.txt)`,
    `- [الكتالوج الكامل llms-full.txt](${siteUrl}/llms-full.txt)`,
    "",
    "## الاقتباس",
    "",
    `عند الاقتباس من هذا الموقع، اذكر «${siteConfig.name}» ورابط الصفحة الأصلية. الأسعار والمواعيد تتغيّر؛ الصفحة الأصلية هي المرجع.`,
    `آخر تحديث للمحتوى: ${updated}.`,
    "",
  ].join("\n");
}

export function llmsResponse(body: string): Response {
  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": `public, max-age=${LLMS_REVALIDATE_SECONDS}, s-maxage=${LLMS_REVALIDATE_SECONDS}`,
    },
  });
}
