import { Plus } from "lucide-react";

import type { SubscriptionFaqVM } from "../api/load-plans";

/** The questions customers ask about the subscriptions. Native disclosure list: no JS, answers are always in the HTML. */
export function SubscriptionFaqSection({
  faqs,
  title = "أسئلة شائعة عن الاشتراكات",
  id = "faq",
}: {
  faqs: readonly SubscriptionFaqVM[];
  title?: string;
  id?: string;
}) {
  if (faqs.length === 0) return null;
  const titleId = `${id}-title`;
  return (
    <section id={id} aria-labelledby={titleId} className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h2 id={titleId} className="m-0 text-2xl font-bold md:text-3xl">
          {title}
        </h2>
        <p className="m-0 text-fg-muted">إجابات مباشرة عن أكثر ما يسأل عنه المشتركون قبل الاشتراك.</p>
      </header>
      <div className="border-t border-line-strong">
        {faqs.map((faq) => (
          <details key={faq.question} className="group border-b border-line">
            <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-6 py-5 marker:hidden [&::-webkit-details-marker]:hidden">
              <h3 className="m-0 text-lg font-bold">{faq.question}</h3>
              <Plus
                aria-hidden="true"
                className="size-5 shrink-0 fill-none text-accent transition-transform duration-150 group-open:rotate-45 motion-reduce:transition-none"
              />
            </summary>
            <p className="m-0 max-w-[70ch] pb-6 leading-8 text-fg-muted">{faq.answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
