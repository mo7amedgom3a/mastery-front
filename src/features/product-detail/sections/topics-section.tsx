import { AppLink } from "@/components/ui/app-link";
import { searchLinkRel } from "@/features/search/model/params";

import type { ProductDetailVM } from "../model/types";

/** Field, categories, skills and tags of the programme, each linking to the search filtered by it. */
export function TopicsSection({ topics }: { topics: ProductDetailVM["topics"] }) {
  if (!topics?.length) {
    return null;
  }
  return (
    <section aria-labelledby="topics-title">
      <h2 id="topics-title" className="m-0 text-lg font-bold">
        المجالات والمهارات
      </h2>
      <ul className="ma-cluster m-0 mt-4 list-none gap-2 p-0">
        {topics.map((topic) => (
          <li key={`${topic.kind}:${topic.label}`}>
            <AppLink href={topic.href} rel={searchLinkRel(topic.href)} className="ma-tag ma-tag--soft" dir="auto" data-topic={topic.kind}>
              {topic.kind === "tag" ? `#${topic.label}` : topic.label}
            </AppLink>
          </li>
        ))}
      </ul>
    </section>
  );
}
