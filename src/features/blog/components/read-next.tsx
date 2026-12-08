import { ArrowLeft } from "lucide-react";
import Link from "next/link";

import { formatArabicNumber } from "../model/mappers";
import type { BlogCardVM } from "../model/types";
import { BlogCover } from "./blog-cover";

/** «اقرأ التالي»: related posts as the demo's index rows. */
export function ReadNext({ posts }: { posts: BlogCardVM[] }) {
  if (posts.length === 0) return null;
  return (
    <section aria-label="مقالات أخرى">
      <p className="eyebrow">اقرأ التالي</p>
      <div className="mt-4">
        {posts.map((post, index) => (
          <Link
            key={post.slug}
            href={post.href}
            className="index-row"
            data-reveal
            style={{ ["--d" as string]: `${index * 0.08}s` }}
          >
            <BlogCover src={post.cover} alt="" variant="thumb" />
            <span className="min-w-0 flex-1">
              <span className="t block">{post.title}</span>
              <span className="m block">
                {[post.date, `${formatArabicNumber(post.readingMinutes)} دقائق`].filter(Boolean).join(" · ")}
              </span>
            </span>
            <span className="index-arrow" aria-hidden="true">
              <ArrowLeft className="h-4 w-4" />
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
