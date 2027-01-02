import { ChevronLeft } from "lucide-react";
import Image from "next/image";

import { AppLink } from "@/components/ui/app-link";
import { brandBg } from "@/components/ui/brand-colors";
import { routes } from "@/config/routes";
import { AskAdvisorBlock } from "@/features/advisor/components/ask-advisor-block";

import { FactTiles } from "../components/fact-tiles";
import { TrainerAvatar } from "../components/trainer-avatar";
import { kindLabel, kindListLabel, recordingCopy } from "../content/copy";
import type { ProductDetailVM } from "../model/types";

const AVATAR_SIZE = 96;

/**
 * Hero on the theme's alt surface (reads in light and dark mode): title, summary and the headline
 * facts beside the course artwork (from `lg`). The facts show here from `md`; phones get a compact row
 * under the intro video instead. The trainers' avatars straddle its bottom edge. Server-rendered; the
 * H1 is the LCP element.
 */
export function DetailHero({ product }: { product: ProductDetailVM }) {
  const listHref = product.kind === "diploma" ? routes.diplomas : routes.courses;

  return (
    <>
      <section aria-labelledby="product-title" className="bg-surface-alt text-fg">
        <div className="ma-container pt-8 pb-24 md:pt-12 md:pb-28">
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
                <AppLink href={listHref} className="text-fg-muted no-underline hover:text-fg">
                  {kindListLabel[product.kind]}
                </AppLink>
              </li>
              <li aria-hidden="true">
                <ChevronLeft className="size-4" />
              </li>
              <li aria-current="page" className="line-clamp-1 max-w-[40ch] text-fg">
                {product.title}
              </li>
            </ol>
          </nav>

          <div className="mt-8 grid items-center gap-10 md:mt-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] lg:gap-14">
            <div className="flex min-w-0 flex-col items-start">
              <div className="ma-cluster gap-2">
                <span className={product.kind === "diploma" ? "ma-tag ma-tag--yellow" : "ma-tag ma-tag--coral"}>
                  {kindLabel[product.kind]}
                </span>
                {product.recordingOf ? <span className="ma-tag ma-tag--soft">{recordingCopy.badge(product.recordingOf.cohort)}</span> : null}
                {product.category && !product.topics?.length ? (
                  <span className="ma-tag ma-tag--soft">{product.category}</span>
                ) : null}
              </div>
              <h1
                id="product-title"
                className="m-0 mt-6 text-[clamp(2rem,1.3rem+2.8vw,3.5rem)] leading-[1.35] font-bold text-balance"
              >
                {product.title}
              </h1>
              {product.summary ? (
                <p className="m-0 mt-6 max-w-[44rem] text-lg leading-8 text-fg-muted text-pretty">{product.summary}</p>
              ) : null}
              <FactTiles product={product} className="mt-10 hidden md:flex" />
              <AskAdvisorBlock type={product.kind} slug={`${product.kind}-${product.id}`} title={product.title} className="mt-8" />
            </div>
            {product.image ? (
              // The course artwork, as on its catalog card; the left column in RTL. Lazy: hidden below `lg`.
              <div
                className={`relative hidden overflow-hidden rounded-panel border border-line shadow-sm lg:block ${
                  brandBg[product.kind === "diploma" ? "yellow" : "coral"]
                }`}
              >
                <Image
                  src={product.image}
                  alt=""
                  width={832}
                  height={520}
                  sizes="26rem"
                  className="block h-auto w-full"
                />
              </div>
            ) : null}
          </div>
        </div>
      </section>

      {product.trainers.length > 0 ? (
        <div className="ma-container relative z-10">
          <ul
            aria-label={product.trainers.length > 1 ? "المدربون" : "المدرب"}
            className="m-0 flex list-none flex-wrap gap-x-8 gap-y-4 p-0"
            style={{ marginTop: -AVATAR_SIZE / 2 }}
          >
            {product.trainers.map((trainer, index) => (
              <li key={trainer.id} className="flex items-end gap-4">
                <TrainerAvatar trainer={trainer} size={AVATAR_SIZE} index={index} className="ring-4 ring-surface" />
                <span className="pb-3 font-bold">{trainer.name}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </>
  );
}
