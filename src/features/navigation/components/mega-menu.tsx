"use client";

import { DirectionProvider } from "@base-ui/react/direction-provider";
import { NavigationMenu } from "@base-ui/react/navigation-menu";
import { ArrowLeft, ChevronDown } from "lucide-react";
import { usePathname } from "next/navigation";
import { useRef } from "react";

import {
  isNavEntryActive,
  navEntries,
  type NavColumn,
  type NavEntry,
  type NavFeaturePanel,
  type NavLink,
} from "@/components/layout/nav-items";
import { AppLink } from "@/components/ui/app-link";
import { routes } from "@/config/routes";

import { mapExploreColumns } from "../model/mappers";
import type { ExploreColumnVM } from "../model/types";
import { useExploreMenu } from "./menu-context";

const triggerClass =
  "inline-flex cursor-pointer items-center gap-1 border-x-0 border-t-0 border-b-[3px] border-transparent bg-transparent px-0 pt-2 pb-3 font-[inherit] text-[17px] leading-7 font-medium whitespace-nowrap text-fg-muted select-none hover:border-accent hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus data-[active]:border-accent data-[active]:text-fg data-[popup-open]:border-accent data-[popup-open]:text-fg data-[popup-open]:[&>svg]:rotate-180";

const panelLinkClass =
  "rounded-lg text-fg no-underline outline-none hover:bg-surface-alt focus-visible:bg-surface-alt focus-visible:outline-2 focus-visible:outline-focus";


function CardLink({ link }: { link: NavLink }) {
  const Icon = link.icon;
  return (
    <NavigationMenu.Link
      render={<AppLink href={link.href} />}
      closeOnClick
      className={`${panelLinkClass} flex items-start gap-3 p-3`}
    >
      {Icon ? (
        <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-lg bg-surface-alt text-accent">
          <Icon className="size-5" />
        </span>
      ) : null}
      <span className="min-w-0">
        <span className="block font-semibold">{link.label}</span>
        {link.description ? <span className="mt-0.5 block text-sm text-fg-muted">{link.description}</span> : null}
      </span>
    </NavigationMenu.Link>
  );
}

function ListLink({ link }: { link: NavLink }) {
  const Icon = link.icon;
  return (
    <NavigationMenu.Link
      render={<AppLink href={link.href} />}
      closeOnClick
      className={`${panelLinkClass} flex items-start gap-3 rounded-none border-b border-line px-3 py-3 last:border-b-0`}
    >
      {Icon ? (
        <span
          aria-hidden="true"
          className="grid size-9 shrink-0 place-items-center rounded-full border border-line bg-surface-alt text-accent"
        >
          <Icon className="size-4" />
        </span>
      ) : null}
      <span className="min-w-0">
        <span className="block text-sm leading-6 font-semibold">{link.label}</span>
        {link.description ? (
          <span className="mt-0.5 block text-xs leading-5 text-fg-muted">{link.description}</span>
        ) : null}
      </span>
    </NavigationMenu.Link>
  );
}

function ExploreGroup({ column }: { column: ExploreColumnVM }) {
  return (
    <section aria-labelledby={`explore-${column.id}`} className="min-w-0">
      <p id={`explore-${column.id}`} className="m-0 mb-2 flex items-center gap-2">
        <NavigationMenu.Link
          render={<AppLink href={column.href} />}
          closeOnClick
          className="text-base font-bold text-fg no-underline hover:text-accent focus-visible:outline-2 focus-visible:outline-focus"
        >
          {column.title}
        </NavigationMenu.Link>
        {column.badge ? <span className="ma-tag ma-tag--coral">{column.badge}</span> : null}
      </p>
      <ul className="m-0 flex list-none flex-col p-0">
        {column.links.map((link) => (
          <li key={`${link.href}-${link.label}`}>
            <NavigationMenu.Link
              render={<AppLink href={link.href} />}
              closeOnClick
              className="flex min-h-9 items-center text-sm text-fg-muted no-underline hover:text-fg hover:underline focus-visible:outline-2 focus-visible:outline-focus"
            >
              <span className="truncate">{link.label}</span>
            </NavigationMenu.Link>
          </li>
        ))}
      </ul>
      <NavigationMenu.Link
        render={<AppLink href={column.href} />}
        closeOnClick
        className="mt-2 inline-flex min-h-9 items-center text-sm font-semibold text-fg underline underline-offset-4 hover:text-accent focus-visible:outline-2 focus-visible:outline-focus"
      >
        عرض الكل
      </NavigationMenu.Link>
    </section>
  );
}

/** Coursera-style explore panel: courses, then diplomas + live, then consultations + labs, then blog + experts. */
function ExplorePanel() {
  const columns = mapExploreColumns(useExploreMenu());
  const byId = (...ids: ExploreColumnVM["id"][]) => columns.filter((column) => ids.includes(column.id));
  const stacks = [byId("courses"), byId("diplomas", "live"), byId("consultations", "labs"), byId("blog", "experts")].filter(
    (stack) => stack.length > 0,
  );

  return (
    <div className="flex flex-col gap-6 px-4">
      <div className="grid grid-cols-4 gap-8">
        {stacks.map((stack) => (
          <div key={stack[0].id} className="flex min-w-0 flex-col gap-8">
            {stack.map((column) => (
              <ExploreGroup key={column.id} column={column} />
            ))}
          </div>
        ))}
      </div>
      <p className="m-0 flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-line pt-5 text-sm text-fg-muted">
        لا تعرف من أين تبدأ؟
        <NavigationMenu.Link render={<AppLink href={routes.search} />} closeOnClick className="font-semibold text-fg underline underline-offset-4 hover:text-accent">
          تصفّح كل البرامج
        </NavigationMenu.Link>
        أو
        <NavigationMenu.Link render={<AppLink href={routes.subscriptions} />} closeOnClick className="font-semibold text-fg underline underline-offset-4 hover:text-accent">
          تعرّف على اشتراكات ماستري
        </NavigationMenu.Link>
      </p>
    </div>
  );
}

function FeaturePanel({ feature }: { feature: NavFeaturePanel }) {
  const PrimaryIcon = feature.primary?.icon;
  return (
    <aside aria-label={feature.title} className="flex min-w-0 flex-col gap-5 border-s border-line ps-6">
      <div className="rounded-panel border border-white/15 bg-ink p-5 text-white">
        <p className="m-0 text-base leading-6 font-bold">{feature.title}</p>
        {feature.body ? <p className="m-0 mt-1.5 text-xs leading-6 text-white/70">{feature.body}</p> : null}
        {feature.stats?.length ? (
          <dl className="m-0 mt-4 grid grid-cols-3 gap-2 border-t border-white/15 pt-3">
            {feature.stats.map((stat) => (
              <div key={stat.label} className="min-w-0">
                <dt className="text-[10px] leading-4 text-white/60">{stat.label}</dt>
                <dd className="m-0 text-lg leading-6 font-bold tabular-nums">{stat.value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
        {feature.primary ? (
          <NavigationMenu.Link
            render={<AppLink href={feature.primary.href} />}
            closeOnClick
            className="mt-4 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-[10px] bg-coral px-3 text-sm font-bold text-ink no-underline transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            {PrimaryIcon ? <PrimaryIcon aria-hidden="true" className="size-4" /> : null}
            {feature.primary.label}
          </NavigationMenu.Link>
        ) : null}
      </div>
      {feature.groups.map((group) => (
        <div key={group.title} className="min-w-0">
          <p className="m-0 mb-1 px-1 text-[11px] font-bold text-fg-muted">{group.title}</p>
          {group.links.map((link) => (
            <NavigationMenu.Link
              key={`${link.href}-${link.label}`}
              render={<AppLink href={link.href} />}
              closeOnClick
              className={`${panelLinkClass} flex min-h-9 items-center justify-between gap-2 rounded-none px-1 text-sm`}
            >
              <span>{link.label}</span>
              <ArrowLeft aria-hidden="true" className="size-3.5 text-fg-muted" />
            </NavigationMenu.Link>
          ))}
        </div>
      ))}
    </aside>
  );
}

function ColumnsPanel({ columns, feature }: { columns: readonly NavColumn[]; feature?: NavFeaturePanel }) {
  const grid = feature
    ? "grid-cols-[minmax(0,1fr)_minmax(0,1fr)_15.5rem]"
    : columns.length === 1
      ? "grid-cols-1"
      : "grid-cols-2";
  return (
    <div className={`grid gap-6 ${grid}`}>
      {columns.map((column) => (
        <section key={column.title} aria-label={column.title} className="min-w-0">
          <div className="mb-2 px-3">
            <p aria-hidden="true" className="m-0 text-sm font-bold text-fg">
              {column.title}
            </p>
            {column.subtitle ? <p className="m-0 mt-0.5 text-xs text-fg-muted">{column.subtitle}</p> : null}
          </div>
          {column.variant === "list" ? (
            <div className="flex flex-col">
              {column.links.map((link) => (
                <ListLink key={`${link.href}-${link.label}`} link={link} />
              ))}
            </div>
          ) : (
            <div className={`grid gap-1 ${columns.length === 1 && !feature ? "grid-cols-3" : "grid-cols-2"}`}>
              {column.links.map((link) => (
                <CardLink key={link.href} link={link} />
              ))}
            </div>
          )}
        </section>
      ))}
      {feature ? <FeaturePanel feature={feature} /> : null}
    </div>
  );
}

function PanelItem({ entry, active }: { entry: Exclude<NavEntry, { kind: "link" }>; active: boolean }) {
  return (
    <NavigationMenu.Item value={entry.id}>
      <NavigationMenu.Trigger className={triggerClass} data-active={active ? "" : undefined}>
        {entry.label}
        <ChevronDown aria-hidden="true" className="size-4 transition-transform motion-reduce:transition-none" />
      </NavigationMenu.Trigger>
      <NavigationMenu.Content className="w-[var(--anchor-width)] p-6 transition-opacity duration-150 ease-out data-[ending-style]:opacity-0 data-[starting-style]:opacity-0 motion-reduce:transition-none">
        {entry.kind === "catalog" ? (
          <ExplorePanel />
        ) : (
          <ColumnsPanel columns={entry.columns} feature={entry.feature} />
        )}
      </NavigationMenu.Content>
    </NavigationMenu.Item>
  );
}

/** The desktop bar: panels span the header's container, whichever trigger opened them. */
export function MegaMenu() {
  const pathname = usePathname();
  const rootRef = useRef<HTMLElement>(null);

  return (
    <DirectionProvider direction="rtl">
      <NavigationMenu.Root ref={rootRef} aria-label="القائمة الرئيسية" delay={80} closeDelay={120} className="max-lg:hidden">
        <NavigationMenu.List className="ma-nav__links">
          {navEntries.map((entry) => {
            const active = isNavEntryActive(entry, pathname);
            return entry.kind === "link" ? (
              <NavigationMenu.Item key={entry.href}>
                <NavigationMenu.Link render={<AppLink href={entry.href} />} active={active} className="whitespace-nowrap">
                  {entry.label}
                </NavigationMenu.Link>
              </NavigationMenu.Item>
            ) : (
              <PanelItem key={entry.id} entry={entry} active={active} />
            );
          })}
        </NavigationMenu.List>
        <NavigationMenu.Portal>
          <NavigationMenu.Positioner
            anchor={() => rootRef.current?.closest(".ma-nav__inner") ?? null}
            side="bottom"
            align="center"
            // The anchor is the sticky header: a fixed popup stays glued to it while the page scrolls.
            // With the default `absolute`, the popup scrolled away with the page every frame and was
            // pulled back by the next position update, so it shook under the header.
            positionMethod="fixed"
            collisionAvoidance={{ side: "none" }}
            className="z-[60] outline-none"
          >
            <NavigationMenu.Popup className="flex h-[var(--popup-height)] max-h-[calc(var(--available-height)-1rem)] w-[var(--anchor-width)] flex-col overflow-hidden rounded-b-panel border border-t-0 border-line-strong bg-surface shadow-lg transition-[height,opacity] duration-150 ease-out outline-none data-[ending-style]:opacity-0 data-[starting-style]:opacity-0 motion-reduce:transition-none">
              {/* Shorter screens: the panel scrolls inside itself instead of running off the bottom. */}
              <NavigationMenu.Viewport className="relative min-h-0 w-full flex-auto overflow-y-auto overscroll-contain" />
            </NavigationMenu.Popup>
          </NavigationMenu.Positioner>
        </NavigationMenu.Portal>
      </NavigationMenu.Root>
    </DirectionProvider>
  );
}
