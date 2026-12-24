import Image from "next/image";

import { siteConfig } from "@/config/site";

import { advisorCopy } from "../content/copy";

const STORES = [
  { name: "Google Play", href: siteConfig.apps.googlePlay, icon: "/icons/google-play-store.svg" },
  { name: "App Store", href: siteConfig.apps.appStore, icon: "/icons/apple-store.svg" },
];

/** The advisor names the stores and writes no link: an answer that names one gets the footer's own buttons. */
export const mentionsApp = (text: string) => STORES.some((store) => text.includes(store.name));

export function AdvisorAppLinks() {
  return (
    <ul aria-label={advisorCopy.appTitle} className="m-0 flex list-none flex-wrap gap-2 p-0">
      {STORES.map((store) => (
        <li key={store.name}>
          <a href={store.href} target="_blank" rel="noopener noreferrer" aria-label={advisorCopy.appLink(store.name)} className="ma-btn ma-btn--secondary ma-btn--sm min-h-11 gap-2">
            <Image src={store.icon} alt="" width={20} height={20} unoptimized className="size-5" />
            <span dir="ltr">{store.name}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}
