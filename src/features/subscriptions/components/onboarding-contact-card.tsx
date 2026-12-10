"use client";

import { useQuery } from "@tanstack/react-query";
import { Handshake, Mail, MessageCircle, Phone } from "lucide-react";

import { buttonClass } from "@/components/ui/button";
import { UserAvatar } from "@/components/layout/user-avatar";
import { DEFAULT_ONBOARDING_CONTACT, onboardingCopy } from "@/features/subscriptions/content/onboarding-copy";
import { cn } from "@/lib/cn";
import { subscriptionQueries, type OnboardingContact } from "@/lib/api/subscriptions";

function digits(value: string): string {
  return value.replace(/[^\d]/g, "");
}

/**
 * "The Mastery B2B team will contact you": shown to company subscribers after they pay. Uses the contact
 * that came with the subscription when given, otherwise reads it (falling back to the default contact).
 */
export function OnboardingContactCard({
  contact: given,
  className,
}: {
  contact?: OnboardingContact | null;
  className?: string;
}) {
  const fetched = useQuery({ ...subscriptionQueries.onboardingContact(), enabled: !given });
  const contact = given ?? fetched.data ?? DEFAULT_ONBOARDING_CONTACT;
  const name = contact.full_name || `${contact.first_name} ${contact.last_name}`.trim();

  return (
    <section
      aria-labelledby="onboarding-contact-title"
      className={cn("flex flex-col gap-5 rounded-panel border border-line-strong bg-surface p-6", className)}
    >
      <div className="flex items-start gap-3">
        <Handshake aria-hidden="true" className="mt-1 size-6 shrink-0 fill-none text-accent" />
        <div className="flex flex-col gap-1">
          <h2 id="onboarding-contact-title" className="m-0 text-xl font-bold">
            {onboardingCopy.title}
          </h2>
          <p className="m-0 max-w-[62ch] leading-7 text-fg-muted">{contact.message_ar || onboardingCopy.message}</p>
        </div>
      </div>

      <div className="flex flex-col gap-4 rounded-panel border border-line p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <UserAvatar name={name} size={48} />
          <div className="flex flex-col">
            <span className="text-sm text-fg-muted">{onboardingCopy.contactHeading}</span>
            <span className="text-lg font-bold">{name}</span>
            {contact.position ? <span className="text-sm text-fg-muted">{contact.position}</span> : null}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={`mailto:${contact.email}`} className={buttonClass({ variant: "soft", size: "sm" })}>
            <Mail aria-hidden="true" className="size-4 fill-none" />
            <bdi dir="ltr">{contact.email}</bdi>
          </a>
          {contact.whatsapp ? (
            <a
              href={`https://wa.me/${digits(contact.whatsapp)}`}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonClass({ variant: "ghost", size: "sm" })}
            >
              <MessageCircle aria-hidden="true" className="size-4 fill-none" />
              {onboardingCopy.whatsapp}
            </a>
          ) : null}
          {contact.phone ? (
            <a href={`tel:${contact.phone.replace(/[^\d+]/g, "")}`} className={buttonClass({ variant: "ghost", size: "sm" })}>
              <Phone aria-hidden="true" className="size-4 fill-none" />
              <bdi dir="ltr">{contact.phone}</bdi>
            </a>
          ) : null}
        </div>
      </div>
    </section>
  );
}
