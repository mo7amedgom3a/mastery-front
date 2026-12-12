"use client";

import type { Route } from "next";
import { useRef } from "react";

import { ArrowLeftIcon, type AnimatedIconHandle } from "@/components/icons/animated";
import { buttonClass, type ButtonVariant } from "@/components/ui/button";

import { AppLink } from "./app-link";

/** "View all" link (ghost by default) whose arrow nudges forward on hover/focus (left = forward in RTL). */
export function ViewAllLink({ href, label, variant = "ghost" }: { href: Route; label: string; variant?: ButtonVariant }) {
  const icon = useRef<AnimatedIconHandle>(null);
  const play = () => icon.current?.startAnimation();
  const stop = () => icon.current?.stopAnimation();
  return (
    <AppLink href={href} onMouseEnter={play} onMouseLeave={stop} onFocus={play} onBlur={stop} className={buttonClass({ variant })}>
      {label}
      <ArrowLeftIcon ref={icon} size={20} />
    </AppLink>
  );
}
