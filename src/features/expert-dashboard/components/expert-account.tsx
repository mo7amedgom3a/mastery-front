"use client";

import { useQueryClient } from "@tanstack/react-query";
import { ExternalLink, LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { AppLink } from "@/components/ui/app-link";
import { routes } from "@/config/routes";
import { expertSignOut } from "@/lib/auth/expert-client";
import { cn } from "@/lib/cn";

import { useExpert } from "../model/session";

function Avatar({ name, src, size = 36 }: { name: string; src: string | null | undefined; size?: number }) {
  const initial = name.trim().replace(/^(د\.|أ\.|م\.)\s*/, "").charAt(0) || "خ";
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element -- expert avatars live on several hosts
    <img src={src} alt="" width={size} height={size} className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} />
  ) : (
    <span
      aria-hidden="true"
      className="grid shrink-0 place-items-center rounded-full bg-accent font-bold text-on-accent"
      style={{ width: size, height: size }}
    >
      {initial}
    </span>
  );
}

/** Signs the expert out of the expert session and back to the expert sign-in page. */
export function useExpertSignOut() {
  const router = useRouter();
  const queryClient = useQueryClient();
  return async () => {
    try {
      await expertSignOut();
    } finally {
      queryClient.clear();
      router.replace(routes.expertLogin);
    }
  };
}

/** The topbar's account control: the expert's name and avatar, their public page, sign out. */
export function ExpertAccountMenu() {
  const expert = useExpert();
  const signOut = useExpertSignOut();
  const [open, setOpen] = useState(false);
  if (!expert) return null;
  return (
    <div className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((value) => !value)}
        className="ma-btn ma-btn--bare flex min-h-11 items-center gap-2 px-2"
      >
        <Avatar name={expert.display_name} src={expert.avatar_url} size={32} />
        <span className="max-w-[10rem] truncate text-sm font-semibold max-sm:hidden">{expert.display_name}</span>
      </button>
      {open ? (
        <div
          role="menu"
          className="absolute end-0 top-full z-50 mt-2 flex w-64 flex-col gap-1 rounded-panel border border-line-strong bg-surface p-2 shadow-lg"
          onClick={() => setOpen(false)}
        >
          <div className="px-3 py-2">
            <p className="m-0 truncate font-semibold">{expert.display_name}</p>
            {expert.email ? <p dir="ltr" className="m-0 truncate text-end text-xs text-fg-muted">{expert.email}</p> : null}
          </div>
          <AppLink role="menuitem" href={routes.expert(expert.expert_key, expert.display_name)} className="flex min-h-10 items-center gap-2 rounded-ctl px-3 text-sm text-fg no-underline hover:bg-surface-alt">
            <ExternalLink aria-hidden="true" className="size-4 fill-none" /> صفحتي العامة
          </AppLink>
          <button role="menuitem" type="button" onClick={() => void signOut()} className="flex min-h-10 items-center gap-2 rounded-ctl border-0 bg-transparent px-3 text-start text-sm text-fg hover:bg-surface-alt">
            <LogOut aria-hidden="true" className="size-4 fill-none" /> تسجيل الخروج
          </button>
        </div>
      ) : null}
    </div>
  );
}

/** The sidebar footer: who is signed in and a link to their public page. */
export function ExpertSidebarCard() {
  const expert = useExpert();
  if (!expert) return null;
  return (
    <div className="flex items-center gap-3 rounded-ctl border border-line bg-surface p-3">
      <Avatar name={expert.display_name} src={expert.avatar_url} />
      <div className="min-w-0 flex-1">
        <p className="m-0 truncate text-sm font-semibold">{expert.display_name}</p>
        <AppLink href={routes.expert(expert.expert_key, expert.display_name)} className={cn("text-xs text-fg-muted no-underline hover:text-fg")}>
          عرض صفحتي العامة
        </AppLink>
      </div>
    </div>
  );
}
