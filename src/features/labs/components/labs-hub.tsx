"use client";

import { FlaskConical, RotateCcw } from "lucide-react";

import { AppLink } from "@/components/ui/app-link";
import { brandBg, fieldColor, solidBg } from "@/components/ui/brand-colors";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Button, ButtonLink } from "@/components/ui/button";
import { routes } from "@/config/routes";
import { useLabPicks } from "@/features/subscriptions/model/use-lab-picks";
import { cn } from "@/lib/cn";

import { useResetLabs } from "../api";
import { useLiveCatalog, useLiveLabAccess } from "../engines/use-live-catalog";
import { apiLabSlug, FREE_LAB_SLUG } from "../model/access";
import { comingSoonLabs, labs } from "../model/catalog";
import type { LabDefinition } from "../model/types";
import { LabPanel, Pill } from "./bits";
import { FreeLabBanner } from "./free-lab-banner";
import { BadgeGrid, LabCard, LabStatTiles, SkillRadar, useLabsSnapshot } from "./labs-progress";
import { JourneyStrip } from "./workspace/journey-strip";

/** Live labs grouped by catalog category, in catalog order. */
function groupByCategory(list: readonly LabDefinition[]): { name: string; labs: LabDefinition[] }[] {
  return list.reduce<{ name: string; labs: LabDefinition[] }[]>((acc, lab) => {
    const group = acc.find((g) => g.name === lab.categoryName);
    if (group) group.labs.push(lab);
    else acc.push({ name: lab.categoryName, labs: [lab] });
    return acc;
  }, []);
}

const bundledGroups = groupByCategory(labs);

/** The labs hub: live labs by catalog category, coming-soon categories, XP, badges and skill profile. */
export function LabsHub() {
  const snapshot = useLabsSnapshot();
  const reset = useResetLabs();
  const liveCatalog = useLiveCatalog();
  const accessFor = useLiveLabAccess();
  const picks = useLabPicks();
  const catalog = liveCatalog ?? labs;
  // The free lab leads the page as a banner (live: the API's free labs; bundled: the showcase slug).
  const isFree = (lab: LabDefinition) => (liveCatalog ? Boolean(accessFor(lab.slug)?.isFree) : (lab.slug as string) === FREE_LAB_SLUG);
  const freeLab = catalog.find(isFree) ?? null;
  const groups = freeLab ? groupByCategory(catalog.filter((lab) => lab.slug !== freeLab.slug)) : liveCatalog ? groupByCategory(liveCatalog) : bundledGroups;

  return (
    <div className="ma-container flex flex-col gap-8 py-8 md:py-12">
      <header className="flex flex-col gap-4">
        <Breadcrumbs items={[{ name: "الرئيسية", href: routes.home }, { name: "المختبرات العملية", href: routes.labs }]} className="mb-2" />
        <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-coral px-3 py-1 text-[13px] font-bold text-ink">
          <FlaskConical className="size-4" aria-hidden /> تجريبي · تعلّم بالممارسة
        </span>
        <h1 className="m-0 max-w-[24ch] text-3xl leading-[1.35] font-bold md:text-5xl">المختبرات العملية</h1>
        <p className="m-0 max-w-[62ch] text-lg leading-8 text-fg-muted">
          لا فيديوهات هنا. ادخل بيئة عمل محاكاة، حقق أهدافًا حقيقية بالأرقام، وتعامل مع عملاء وزملاء يتفاعلون مع قراراتك. في النهاية يقيّم المراقب أداءك على كل مهارة.{" "}
          <AppLink href={routes.feature("labs")} className="ma-link">
            كيف تعمل المختبرات؟
          </AppLink>
        </p>
      </header>

      {freeLab ? <FreeLabBanner lab={freeLab} attempts={snapshot.attempts} /> : null}

      <LabStatTiles snapshot={snapshot} />

      <JourneyStrip attempts={snapshot.attempts} />

      <section aria-labelledby="labs-live" className="flex flex-col gap-6">
        <h2 id="labs-live" className="m-0 text-xl font-bold">
          مختبرات متاحة الآن
        </h2>
        {picks.remaining > 0 ? (
          <div className="ma-alert ma-alert--info" role="status">
            <FlaskConical aria-hidden="true" className="fill-none" />
            <div>
              <p className="ma-alert__title">اشتراكك يفتح لك مختبرات</p>
              <p className="ma-alert__text tabular-nums">
                متبقٍ لك {picks.remaining} من {picks.allowance} اختيارات. اختر مختبراتك من صفحة اشتراكك لتبدأ التدرّب عليها.
              </p>
              <ButtonLink href={routes.studentSubscription} variant="on-color" size="sm" className="mt-3">
                اختر مختبراتك
              </ButtonLink>
            </div>
          </div>
        ) : null}
        {groups.map((group) => (
          <div key={group.name} className="flex flex-col gap-3">
            <h3 className="m-0 flex items-center gap-2 text-base font-bold text-fg-muted">
              <span aria-hidden="true" className={cn("size-3 rounded-full", brandBg[fieldColor(group.name)])} />
              {group.name}
              <span className="rounded-chip bg-surface-alt px-2 py-0.5 text-[12px] tabular-nums">{group.labs.length}</span>
            </h3>
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {group.labs.map((lab) => (
                <LabCard key={lab.slug} lab={lab} attempts={snapshot.attempts} headingLevel="h4" access={accessFor(lab.slug)} pickable={picks.pickable.has(apiLabSlug(lab.slug))} />
              ))}
            </div>
          </div>
        ))}
      </section>

      <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
        <LabPanel title="ملفك المهاري" subtitle="أفضل أداء لك في كل مختبر، موزعًا على المهارات">
          <SkillRadar attempts={snapshot.attempts} />
        </LabPanel>
        <LabPanel
          title="الشارات"
          action={
            snapshot.attempts.length ? (
              <Button variant="ghost" size="sm" onClick={() => reset.mutate()}>
                <RotateCcw className="size-4" aria-hidden /> إعادة الضبط
              </Button>
            ) : null
          }
        >
          <BadgeGrid badges={snapshot.badges} />
        </LabPanel>
      </div>

      <section aria-labelledby="labs-soon" className="flex flex-col gap-4">
        <h2 id="labs-soon" className="m-0 text-xl font-bold">
          قريبًا في أقسام أخرى
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {comingSoonLabs.map((lab) => (
            <article key={lab.categoryLegacyId} className="flex flex-col gap-2 rounded-panel border border-dashed border-line bg-surface p-5">
              <span className="flex items-center justify-between gap-2">
                <span className={cn("rounded-full px-2 py-0.5 text-[12px] font-bold text-ink", solidBg(lab.color))}>{lab.categoryName}</span>
                <Pill>قريبًا</Pill>
              </span>
              <h3 className="m-0 text-base font-bold">{lab.title}</h3>
              <p className="m-0 text-[13px] leading-6 text-fg-muted">{lab.tagline}</p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
