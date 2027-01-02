import { BookOpen, ChevronLeft, GraduationCap, Layers, MessagesSquare, Package, Radio, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { AppLink } from "@/components/ui/app-link";
import { routes } from "@/config/routes";
import { TrainerAvatar } from "@/features/product-detail/components/trainer-avatar";

import { SocialLinks } from "../components/social-links";
import { expertFacts, type ExpertFactKey } from "../model/facts";
import type { ExpertVM } from "../model/types";

// Large and beside the name from tablets up; 160px on phones (BUG-028).
const AVATAR_SIZE = 240;
const factIcon: Record<ExpertFactKey, LucideIcon> = {
  courses: BookOpen,
  diplomas: GraduationCap,
  consultations: MessagesSquare,
  packages: Layers,
  bundles: Package,
  live: Radio,
};

/**
 * Profile hero: the avatar, then name, role and specialty, what they offer as tiles, social links
 * and share. No cover for now: the catalog has no cover images yet. Server-rendered; the H1 is the
 * LCP element.
 */
export function ExpertHero({ expert, share }: { expert: ExpertVM; share?: ReactNode }) {
  // A page built in the expert Studio has its own sections: the tiles then don't jump anywhere.
  const linkFacts = expert.page.length === 0;
  const facts = expertFacts(expert.counts);
  const { roles } = expert;

  return (
    <section aria-labelledby="expert-name" className="bg-surface-alt text-fg">
      <div className="ma-container pt-8 pb-12 md:pt-12 md:pb-16">
        <nav aria-label="مسار التصفح">
          <ol className="m-0 flex list-none flex-wrap items-center gap-1 p-0 text-sm text-fg-muted">
            <li>
              <AppLink href={routes.home} className="text-fg-muted no-underline hover:text-fg">
                الرئيسية
              </AppLink>
            </li>
            <li aria-hidden="true">
              <ChevronLeft className="size-4" />
            </li>
            <li>
              <AppLink href={routes.experts} className="text-fg-muted no-underline hover:text-fg">
                المدربون والخبراء
              </AppLink>
            </li>
            <li aria-hidden="true">
              <ChevronLeft className="size-4" />
            </li>
            <li aria-current="page" className="line-clamp-1 max-w-[40ch] text-fg">
              {expert.name}
            </li>
          </ol>
        </nav>

        <div className="mt-8 grid items-center gap-6 md:mt-12 md:grid-cols-[auto_minmax(0,1fr)] md:gap-12">
        <div>
          <TrainerAvatar trainer={expert} size={AVATAR_SIZE} index={expert.colorIndex} className="max-md:!size-40 ring-4 ring-surface" />
        </div>

        <div className="flex min-w-0 flex-col items-start">
          {roles.length > 0 || expert.specialties.length > 0 ? (
            <ul aria-label="الصفة ومجالات الخبرة" className="ma-cluster m-0 list-none gap-2 p-0">
              {roles.map((role) => (
                <li key={role} className={role === "مدرّب" ? "ma-tag ma-tag--coral" : "ma-tag ma-tag--lilac"}>
                  {role}
                </li>
              ))}
              {expert.specialties.map((specialty) => (
                <li key={specialty} className="ma-tag ma-tag--soft">
                  {specialty}
                </li>
              ))}
            </ul>
          ) : null}

          {/* Share and social links sit beside the name (below it on phones). */}
          <div className="mt-5 flex w-full flex-col items-start gap-4 sm:flex-row sm:justify-between sm:gap-8">
            <h1
              id="expert-name"
              className="m-0 text-[clamp(2rem,1.3rem+2.8vw,3.5rem)] leading-[1.35] font-bold text-balance"
            >
              {/* The space keeps name and title apart in the heading's text (search engines, screen readers). */}
              {expert.name}{" "}
              {expert.title ? (
                <span className="mt-2 block text-[clamp(1.125rem,1rem+0.6vw,1.5rem)] leading-normal font-medium text-fg-muted">
                  {expert.title}
                </span>
              ) : null}
            </h1>
            <div className="flex flex-wrap items-center gap-2 sm:mt-3">
              <SocialLinks links={expert.socials} name={expert.name} />
              {share}
            </div>
          </div>

          {expert.shortBio ? (
            <p className="m-0 mt-5 max-w-[48rem] text-lg leading-8 text-fg-muted text-pretty">{expert.shortBio}</p>
          ) : null}

          {facts.length > 0 ? (
            <ul aria-label="ما يقدّمه الخبير" className="m-0 mt-8 flex list-none flex-wrap gap-3 p-0">
              {facts.map(({ key, label }) => {
                const Icon = factIcon[key];
                return (
                  <li key={key}>
                    {/* Each tile jumps to that kind's section further down the page. */}
                    {linkFacts ? (
                      <a
                        href={`#${key}`}
                        className="flex items-center gap-3 rounded-panel border border-line bg-surface px-4 py-3 text-fg no-underline transition-colors hover:border-line-strong"
                      >
                        <Icon aria-hidden="true" className="size-6 shrink-0 text-accent" />
                        <span className="text-lg font-bold md:text-xl">{label}</span>
                      </a>
                    ) : (
                      <span className="flex items-center gap-3 rounded-panel border border-line bg-surface px-4 py-3 text-fg">
                        <Icon aria-hidden="true" className="size-6 shrink-0 text-accent" />
                        <span className="text-lg font-bold md:text-xl">{label}</span>
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : null}
        </div>
        </div>
      </div>
    </section>
  );
}
