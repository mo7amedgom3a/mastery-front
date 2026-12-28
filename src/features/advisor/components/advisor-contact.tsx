import { Headset } from "lucide-react";
import { usePathname } from "next/navigation";

import { routes } from "@/config/routes";
import { siteConfig } from "@/config/site";
import { WhatsAppButton } from "@/features/live-training/components/whatsapp-button";
import { trackAdvisor } from "@/lib/observability/behavior";

import { advisorCopy } from "../content/copy";
import type { AdvisorProductFocus } from "../model/product-focus";
import { useAdvisorStore } from "../model/store";
import type { AdvisorContact as Contact } from "../model/types";

/** Under an answer the advisor did not have: open a ticket with the question filled in, or send it to the sales team. */
export function AdvisorContact({ contact, question, product }: { contact: Contact; question: string; product?: AdvisorProductFocus }) {
  const openTicket = useAdvisorStore((state) => state.openTicket);
  // The business pages talk to companies: their questions go to the B2B team, not to the diplomas' sales number.
  const pathname = usePathname();
  const onBusiness = pathname === routes.business || pathname.startsWith(`${routes.business}/`);
  const digits = (onBusiness ? siteConfig.businessPhone : contact.whatsapp)?.replace(/\D/g, "");
  const track = (channel: "ticket" | "whatsapp") => trackAdvisor("advisor_contact_clicked", { channel, product_type: product?.type, product_slug: product?.slug });

  return (
    <div role="group" aria-label={advisorCopy.contactTitle} className="flex flex-col gap-2 rounded-panel border border-line bg-surface p-3">
      <p className="m-0 text-sm leading-6 font-medium">{advisorCopy.contactTitle}</p>
      <button
        type="button"
        onClick={() => {
          track("ticket");
          openTicket({ subject: product ? advisorCopy.ticketSubject(product.title) : "", description: question });
        }}
        className="ma-btn ma-btn--secondary ma-btn--sm ma-btn--block min-h-11 gap-2"
      >
        <Headset aria-hidden="true" className="size-4 fill-none" />
        {advisorCopy.contactTicket}
      </button>
      {digits ? (
        // The click is counted on its way up: the link itself is the live pages' own button.
        <div onClickCapture={() => track("whatsapp")}>
          <WhatsAppButton
            href={`https://wa.me/${digits}?text=${encodeURIComponent(advisorCopy.whatsappText(question, product?.title))}`}
            label={advisorCopy.contactWhatsapp}
            number={`+${digits}`}
            block
            className="min-h-11"
          />
        </div>
      ) : null}
    </div>
  );
}
