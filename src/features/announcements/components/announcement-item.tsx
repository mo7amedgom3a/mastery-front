"use client";

import {
  Bell,
  BookOpen,
  Calendar,
  Check,
  Clock,
  Copy,
  Crown,
  Flame,
  Gift,
  GraduationCap,
  Infinity as InfinityIcon,
  Megaphone,
  Percent,
  Rocket,
  Sparkles,
  Star,
  Tag,
  Ticket,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { AppLink } from "@/components/ui/app-link";
import { useCheckoutIncentives } from "@/features/checkout/model/incentives-store";
import type { AnnouncementItem } from "@/lib/api/announcements";
import { cn } from "@/lib/cn";
import { celebrate } from "@/lib/celebrate";
import { captureEvent } from "@/lib/observability/posthog";

import { celebratesOnOpen, couponHighlight, itemHref, markCelebration, takeCelebration } from "../model/bar";
import { Countdown } from "./countdown";

const ICONS: Record<string, LucideIcon> = {
  sparkles: Sparkles,
  percent: Percent,
  tag: Tag,
  ticket: Ticket,
  gift: Gift,
  infinity: InfinityIcon,
  crown: Crown,
  rocket: Rocket,
  flame: Flame,
  zap: Zap,
  calendar: Calendar,
  clock: Clock,
  "graduation-cap": GraduationCap,
  "book-open": BookOpen,
  megaphone: Megaphone,
  star: Star,
  bell: Bell,
};

const KIND_ICON: Record<AnnouncementItem["kind"], LucideIcon> = {
  discount: Percent,
  unlimited_access: InfinityIcon,
  free_course: Gift,
  new_course: Sparkles,
  event: Calendar,
  info: Megaphone,
};

function track(item: AnnouncementItem, barId: string, action: string) {
  captureEvent("announcement_clicked", {
    bar_id: barId,
    item_id: item.id,
    kind: item.kind,
    action,
    coupon: item.coupon?.code,
  });
}

const TOAST_MS = 4500;

/**
 * The coupon code as a chip: a click copies it, keeps it for checkout, celebrates (the order-success
 * confetti) and shows a toast saying where it applies. Coupons never cover live courses.
 */
function CouponChip({ item, barId }: { item: AnnouncementItem; barId: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const code = item.coupon?.code ?? "";

  const copy = async () => {
    useCheckoutIncentives.getState().setCoupon(code);
    track(item, barId, "copy_coupon");
    void celebrate();
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), TOAST_MS);
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      // Clipboard blocked (insecure context, permissions): the code is visible and already applied to checkout.
    }
  };

  return (
    <>
      <button type="button" onClick={copy} className="ma-announce__coupon" aria-label={`انسخ الكود ${code}`}>
        <span className="ma-announce__code" dir="ltr">
          {code}
        </span>
        {copied ? <Check aria-hidden="true" className="size-3.5" /> : <Copy aria-hidden="true" className="size-3.5" />}
      </button>
      {/* Portalled (the rotating slide is transformed, which would trap a fixed toast), and only after a click so nothing differs from the server HTML while hydrating. */}
      {copied
        ? createPortal(
            <div className="ma-announce-toast" role="status" aria-live="polite">
              <Check aria-hidden="true" className="size-5 shrink-0" />
              <span>
                <strong>
                  تم نسخ الكود <span dir="ltr">{code}</span> 🎉
                </strong>
                <br />
                استخدمه عند الدفع على أي دورة أو دبلوم، عدا دورات البث المباشر.
              </span>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

type AnnouncementItemViewProps = {
  item: AnnouncementItem;
  barId: string;
  /** Called when the item's countdown ends, so the bar can drop it. */
  onExpire?: (id: string) => void;
  className?: string;
};

export function AnnouncementItemView({ item, barId, onExpire, className }: AnnouncementItemViewProps) {
  const Icon = (item.icon && ICONS[item.icon]) || KIND_ICON[item.kind];
  const highlight = item.highlight ?? (item.kind === "discount" ? couponHighlight(item.coupon) : null);
  const href = itemHref(item);

  const open = () => {
    track(item, barId, item.action);
    if (!href || !celebratesOnOpen(item)) return;
    // The confetti plays on the page being opened (see `AnnouncementBar`); at once when this is that page.
    markCelebration(href);
    if (takeCelebration(window.location.pathname)) void celebrate();
  };

  return (
    <div className={cn("ma-announce__item", className)}>
      <span className="ma-announce__icon" aria-hidden="true">
        <Icon className="size-4" />
      </span>
      {item.badge ? <span className="ma-announce__badge">{item.badge}</span> : null}
      <p className="ma-announce__text">
        {highlight ? <strong className="ma-announce__highlight">{highlight}</strong> : null}
        {highlight ? " " : null}
        {/* No action buttons: a coupon is copied from its chip; a plain link item makes its text the link,
            and the link covers the whole bar (announcement.css), so a click anywhere on it opens the page. */}
        {!item.coupon && href && item.action !== "none" ? (
          <AppLink href={href} className="ma-announce__link" onClick={open}>
            {item.text}
          </AppLink>
        ) : (
          item.text
        )}
      </p>
      {item.countdown_to ? (
        <Countdown to={item.countdown_to} onEnd={onExpire ? () => onExpire(item.id) : undefined} />
      ) : null}
      {item.coupon ? <CouponChip item={item} barId={barId} /> : null}
    </div>
  );
}
