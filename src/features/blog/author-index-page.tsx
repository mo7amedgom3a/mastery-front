import { ArrowLeft } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

import { routes } from "@/config/routes";

import type { AuthorProfile } from "./data/author-profiles";
import { RevealObserver } from "./components/reveal";
import { AuthorIndexJsonLd } from "./seo/list-json-ld";

/** «الخبراء»: the blog's curated authors, each opening their cinematic profile. */
export function AuthorIndexPage({ profiles }: { profiles: AuthorProfile[] }) {
  return (
    <>
      <RevealObserver />
      <main id="main" className="blog-main">
        <section className="wrap author-index-head">
          <p className="eyebrow" data-reveal>
            الخبراء
          </p>
          <h1 className="type-h1 mt-3" data-reveal style={{ ["--d" as string]: "0.05s" }}>
            من يكتب في مدونة ماستري؟
          </h1>
          <p className="type-subheading mt-4" data-reveal style={{ ["--d" as string]: "0.1s" }}>
            خبراء يمارسون ما يكتبون عنه: يبنون الشركات، ويقودون الفرق، ويدرّبون آلاف المتعلمين في العالم العربي.
          </p>
        </section>

        <section className="author-stack" aria-label="قائمة الخبراء">
          <ol className="author-stack-list">
            {profiles.map((profile, index) => (
              <li key={profile.slug} className="author-stack-item" data-reveal style={{ ["--d" as string]: `${index * 0.08}s` }}>
                <article
                  className="spot author-slate"
                  data-field={profile.portrait.field}
                  aria-labelledby={`author-${profile.slug}`}
                >
                  <div className="author-slate-dots" aria-hidden="true" />
                  <span className="author-slate-count" dir="ltr" aria-hidden="true">
                    {String(index + 1).padStart(2, "0")} / {String(profiles.length).padStart(2, "0")}
                  </span>

                  <div className="author-slate-grid">
                    <div className="spot-copy author-slate-copy">
                      <h2 id={`author-${profile.slug}`} className="spot-name">
                        <Link href={routes.blogAuthor(profile.slug)} className="author-slate-link">
                          {profile.name}
                        </Link>
                      </h2>
                      <p className="spot-name-en" dir="ltr" lang="en">
                        {profile.englishName}
                      </p>
                      <p className="spot-title">{profile.title}</p>
                      <p className="spot-lead">{profile.tagline}</p>

                      <dl className="author-slate-stats">
                        {profile.stats.slice(0, 3).map((stat) => (
                          <div key={stat.label}>
                            <dt>{stat.label}</dt>
                            <dd dir="ltr">{stat.value}</dd>
                          </div>
                        ))}
                      </dl>

                      <span className="author-slate-cta" aria-hidden="true">
                        الملف الكامل
                        <ArrowLeft className="size-4" />
                      </span>
                    </div>

                    <div className="spot-stage author-slate-stage" aria-hidden="true">
                      <span className="spot-watermark" dir="ltr" lang="en">
                        {profile.englishName}
                      </span>
                      <div className="spot-frame" />
                      <div className="spot-field" />
                      <Image
                        src={profile.portrait.src}
                        alt=""
                        fill
                        priority={index === 0}
                        sizes="(min-width: 900px) 360px, 70vw"
                        className="spot-portrait"
                      />
                    </div>
                  </div>
                </article>
              </li>
            ))}
          </ol>
        </section>

        <section className="wrap author-index-foot" data-reveal>
          <div className="cta-box">
            <p className="eyebrow">المدونة</p>
            <h2 className="type-h2 mt-2">اقرأ أحدث ما كتبه خبراؤنا</h2>
            <p className="type-body mt-3">مقالات عملية في التسويق والقيادة وريادة الأعمال، بلا ضجيج وبعمق يناسب وقتك.</p>
            <Link href={routes.blog} className="btn btn-ink mt-5">
              تصفّح المقالات
              <ArrowLeft aria-hidden="true" className="size-4" />
            </Link>
          </div>
        </section>
      </main>
      <AuthorIndexJsonLd profiles={profiles} />
    </>
  );
}
