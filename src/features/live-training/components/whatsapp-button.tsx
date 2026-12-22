import { MessageCircle } from "lucide-react";

import { cn } from "@/lib/cn";

type WhatsAppButtonProps = {
  href: string;
  label: string;
  /** The number as people read it, shown left-to-right under the label. */
  number: string | null;
  size?: "sm" | "lg";
  block?: boolean;
  className?: string;
};

/**
 * WhatsApp contact on the live pages: a solid WhatsApp-green button with dark text (contrast ≈ 10:1),
 * so it reads on the dark booking card and on any band colour alike.
 */
export function WhatsAppButton({ href, label, number, size = "sm", block, className }: WhatsAppButtonProps) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        "ma-btn border-transparent bg-[#25D366] font-bold text-[#0b1f14] hover:border-transparent hover:bg-[#1ebe5b] hover:text-[#0b1f14] focus-visible:outline-[#0b1f14]",
        size === "lg" ? "ma-btn--lg" : "ma-btn--sm",
        block && "ma-btn--block",
        className,
      )}
    >
      <MessageCircle aria-hidden="true" className={size === "lg" ? "size-5" : "size-4"} />
      <span>{label}</span>
      {number ? (
        <span dir="ltr" className="tabular-nums">
          {number}
        </span>
      ) : null}
    </a>
  );
}
