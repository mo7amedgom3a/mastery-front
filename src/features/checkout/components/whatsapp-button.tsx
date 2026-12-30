import { WhatsappIcon } from "@/components/icons/whatsapp-icon";
import { siteConfig } from "@/config/site";

/** The green button that opens WhatsApp on the sales number, with `message` already written. */
export function WhatsappButton({ message, children = "تواصل معنا عبر واتساب" }: { message: string; children?: string }) {
  return (
    <a
      href={`https://wa.me/${siteConfig.salesWhatsapp}?text=${encodeURIComponent(message)}`}
      target="_blank"
      rel="noopener noreferrer"
      className="ma-btn ma-btn--md gap-2 bg-[#25D366] text-ink hover:bg-[#1fbd5a]"
    >
      <WhatsappIcon className="size-5 shrink-0" />
      <span>{children}</span>
    </a>
  );
}
