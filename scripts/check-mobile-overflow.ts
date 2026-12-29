/**
 * Checks that no page scrolls sideways on phones and tablets, and that nothing sticks out of the screen.
 * Runs against the dev server that is already up (`npm run dev`, :3000). Run with `npm run check:mobile-overflow`.
 *
 *   E2E_FRONT_URL=http://localhost:3000 npm run check:mobile-overflow -- /live /cart
 *
 * A route fails when the document is wider than the screen, when the open pay window is wider than its box, when a
 * visible element reaches past the screen edge without a parent that clips or scrolls it, or when a section clips
 * a line of text at the screen edge (strips that scroll, lines ending in "…" and moving belts are meant to).
 */
import { chromium, type Page } from "@playwright/test";

const BASE = process.env.E2E_FRONT_URL ?? "http://localhost:3000";
const WIDTHS = [320, 360, 390, 768];
const PLAN = "/subscriptions/mastery-plus-full-library-annual";

type Target = { name: string; open: (page: Page) => Promise<boolean> };

const plain = (path: string): Target => ({ name: path, open: async (page) => Boolean(await page.goto(BASE + path, { waitUntil: "load" })) });

/** The first page a listing links to: the catalogue differs between databases, so no slug is written here. */
const firstFrom = (name: string, listing: string, selector: string): Target => ({
  name,
  open: async (page) => {
    await page.goto(BASE + listing, { waitUntil: "load" });
    const href = await page.locator(selector).first().getAttribute("href", { timeout: 20_000 }).catch(() => null);
    if (!href) return false;
    await page.goto(new URL(href, BASE).href, { waitUntil: "load" });
    return true;
  },
});

const payWindow: Target = {
  name: `${PLAN} (pay window)`,
  open: async (page) => {
    await page.goto(BASE + PLAN, { waitUntil: "load" });
    const pay = page.locator("main").getByRole("button", { name: /اشترك الآن/ }).first();
    // A press before hydration is lost: wait until React owns the button.
    await pay.waitFor({ timeout: 20_000 });
    await page.waitForFunction((node) => Object.keys(node!).some((key) => key.startsWith("__reactProps")), await pay.elementHandle(), { timeout: 20_000 });
    await pay.click();
    await page.locator("dialog[open]").waitFor({ timeout: 20_000 });
    return true;
  },
};

const TARGETS: Target[] = [
  plain("/"),
  plain("/search?type=course"),
  firstFrom("a course page", "/search?type=course", 'main a[href*="/courses/"]'),
  plain("/live"),
  firstFrom("a live page", "/live", 'main a[href^="/live/"]'),
  plain("/labs"),
  plain("/subscriptions"),
  plain(PLAN),
  payWindow,
  plain("/cart"),
  plain("/business"),
  plain("/trainers"),
  plain("/experts"),
  plain("/features"),
  plain("/blog"),
];

type Finding = { wide: number; dialog: number; offenders: string[] };

/** Scrolls the whole page once, so lazy sections are laid out, then measures. */
async function measure(page: Page): Promise<Finding> {
  await page.evaluate(async () => {
    const step = window.innerHeight;
    for (let y = 0; y < document.documentElement.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await new Promise((done) => setTimeout(done, 60));
    }
    window.scrollTo(0, 0);
    await new Promise((done) => setTimeout(done, 200));
  });
  return page.evaluate(() => {
    const root = document.documentElement;
    const screen = root.clientWidth;
    const clips = (node: Element) => {
      const style = getComputedStyle(node);
      return style.overflowX !== "visible" || style.contain.includes("paint") || style.clipPath !== "none";
    };
    const offenders: string[] = [];
    const note = (kind: string, node: Element, box: DOMRect) => {
      // The outermost offender tells the story: its children repeat it.
      if (offenders.length >= 6 || (node.parentElement && offenders.some((seen) => seen.includes(describe(node.parentElement!))))) return;
      offenders.push(`${kind}: ${describe(node)} [${Math.round(box.left)}…${Math.round(box.right)} of ${screen}]`);
    };
    for (const node of document.querySelectorAll<HTMLElement>("body *")) {
      const box = node.getBoundingClientRect();
      if (box.width <= 1 || box.height <= 1) continue;
      const over = Math.max(box.right - screen, -box.left);
      if (over <= 1) continue;
      const style = getComputedStyle(node);
      if (style.visibility === "hidden" || style.display === "none" || Number(style.opacity) === 0) continue;
      let clipped = false;
      // Meant to run past the edge: a strip that scrolls, a line that ends in "…", a belt that never stops, decoration.
      let meant = node.closest("[aria-hidden=true]") !== null;
      let skip = style.position === "fixed";
      for (let parent = node.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
        const parentStyle = getComputedStyle(parent);
        // Fixed layers (drawers waiting off screen) never widen the page.
        if (parentStyle.position === "fixed" || parentStyle.visibility === "hidden" || Number(parentStyle.opacity) === 0) skip = true;
        if (clips(parent)) clipped = true;
        if (["auto", "scroll"].includes(parentStyle.overflowX) || parentStyle.textOverflow === "ellipsis" || parentStyle.animationIterationCount.includes("infinite")) meant = true;
      }
      if (skip) continue;
      if (!clipped) {
        note("sticks out", node, box);
        continue;
      }
      // Clipped by a section: the page doesn't scroll sideways, but the customer reads half a line.
      const ownText = [...node.childNodes].some((child) => child.nodeType === Node.TEXT_NODE && child.textContent?.trim());
      const partlyShown = box.left < screen && box.right > 0;
      if (ownText && partlyShown && over > 4 && !meant) note("cut off", node, box);
    }
    const dialog = document.querySelector<HTMLElement>("dialog[open]");
    let dialogWide = 0;
    if (dialog) for (const node of [dialog, ...dialog.querySelectorAll<HTMLElement>("*")]) if (getComputedStyle(node).overflowY !== "visible") dialogWide = Math.max(dialogWide, node.scrollWidth - node.clientWidth);
    return { wide: root.scrollWidth - screen, dialog: dialogWide, offenders };

    function describe(node: Element) {
      const classes = typeof node.className === "string" ? node.className.trim().split(/\s+/).slice(0, 4).join(".") : "";
      const text = (node.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 40);
      return `<${node.tagName.toLowerCase()}${classes ? `.${classes}` : ""}> «${text}»`;
    }
  });
}

async function main() {
  const only = process.argv.slice(2);
  const targets = only.length ? TARGETS.filter((target) => only.some((name) => target.name === name || target.name.startsWith(`${name} `))) : TARGETS;
  const browser = await chromium.launch();
  let failures = 0;
  try {
    for (const width of WIDTHS) {
      const context = await browser.newContext({ viewport: { width, height: 800 }, deviceScaleFactor: 2, isMobile: width < 768, hasTouch: true, locale: "ar" });
      // tsx names the functions it compiles with a helper that does not exist inside the page.
      await context.addInitScript("globalThis.__name = (fn) => fn");
      const page = await context.newPage();
      page.setDefaultNavigationTimeout(120_000);
      for (const target of targets) {
        let line: string;
        try {
          if (!(await target.open(page))) {
            console.log(`  skip  ${width}px  ${target.name}  (nothing to open)`);
            continue;
          }
          const found = await measure(page);
          const bad = found.wide > 1 || found.dialog > 1 || found.offenders.length > 0;
          if (bad) failures += 1;
          line = `  ${bad ? "FAIL" : "ok  "}  ${width}px  ${target.name}`;
          if (found.wide > 1) line += `\n          the page is ${found.wide}px wider than the screen`;
          if (found.dialog > 1) line += `\n          the pay window scrolls sideways by ${found.dialog}px`;
          for (const offender of found.offenders) line += `\n          ${offender}`;
        } catch (error) {
          failures += 1;
          line = `  FAIL  ${width}px  ${target.name}\n          ${(error as Error).message.split("\n")[0]}`;
        }
        console.log(line);
      }
      await context.close();
    }
  } finally {
    await browser.close();
  }
  if (failures) {
    console.error(`\n${failures} check(s) failed.`);
    process.exit(1);
  }
  console.log("\nNo sideways overflow.");
}

void main();
