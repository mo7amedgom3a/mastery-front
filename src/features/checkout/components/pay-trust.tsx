import { RotateCcw, ShieldCheck } from "lucide-react";

import { WhatsappIcon } from "@/components/icons/whatsapp-icon";
import { AppLink } from "@/components/ui/app-link";
import { routes } from "@/config/routes";
import { siteConfig } from "@/config/site";

import type { PayWay } from "./pay-ways";

const CARD_NOTE: Record<PayWay, string> = {
  card: "دفع آمن، ولا نحفظ بطاقتك",
  installments: "بطاقتك محفوظة لدى Stripe للأقساط",
  tamara: "تُكمل الدفع في صفحة تمارا",
};

/**
 * What a buyer wants to know before paying, in one quiet line under the pay button: the refund policy
 * (`/terms#refund`), who holds the card, and a person to ask.
 */
export function PayTrust({ way, subject }: { way: PayWay; /** What is being bought, for the WhatsApp message. */ subject?: string }) {
  const text = subject ? `مرحبًا، لديّ سؤال قبل إتمام شراء «${subject}».` : "مرحبًا، لديّ سؤال قبل إتمام الشراء.";
  return (
    <ul className="m-0 flex list-none flex-wrap items-center justify-center gap-x-4 gap-y-0.5 p-0 text-xs leading-5 text-fg-muted">
      <li>
        <AppLink href={routes.refundTerms} target="_blank" className="inline-flex min-h-7 items-center gap-1.5 text-fg-muted hover:text-fg hover:underline">
          <RotateCcw aria-hidden="true" className="size-3.5 shrink-0 fill-none" />
          استرداد خلال 30 يومًا ما لم يبدأ التعلم
        </AppLink>
      </li>
      <li className="inline-flex min-h-7 items-center gap-1.5">
        <ShieldCheck aria-hidden="true" className="size-3.5 shrink-0 fill-none" />
        {CARD_NOTE[way]}
      </li>
      <li>
        <a
          href={`https://wa.me/${siteConfig.salesWhatsapp}?text=${encodeURIComponent(text)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-7 items-center gap-1.5 font-bold text-fg hover:underline"
        >
          <WhatsappIcon className="size-4 shrink-0 text-[#25D366]" />
          اسألنا على واتساب
        </a>
      </li>
    </ul>
  );
}
