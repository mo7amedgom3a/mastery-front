import { Download, MessageCircle, Play } from "lucide-react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

import { cn } from "@/lib/cn";
import { youtubeEmbedUrl, youtubeId, youtubePoster } from "@/lib/youtube";

import { ClickToPlayVideo } from "./click-to-play-video";

/** Only https and site-relative URLs are rendered; anything else is dropped. */
export function safeHref(url: string | undefined): string {
  const value = (url ?? "").trim();
  return value.startsWith("https://") || (value.startsWith("/") && !value.startsWith("//")) ? value : "";
}

type HastNode = { type: string; tagName?: string; value?: string; properties?: Record<string, unknown>; children?: HastNode[] };

const isBlank = (node: HastNode) => node.type === "text" && !node.value?.trim();

/** The link a paragraph consists of, when it holds nothing else. */
function soleLink(paragraph: HastNode | undefined): HastNode | null {
  const content = (paragraph?.children ?? []).filter((child) => !isBlank(child));
  return content.length === 1 && content[0].tagName === "a" ? content[0] : null;
}

const hasImage = (link: HastNode | undefined) => (link?.children ?? []).some((child) => child.tagName === "img");
const hasText = (link: HastNode | undefined) => (link?.children ?? []).some((child) => !isBlank(child));

/** Names a link that has no text, by its target; null for one that is only an editor leftover. */
function linkAction(href: string) {
  const url = new URL(href, "https://www.emasteryacademy.com");
  const host = url.hostname.replace(/^www\./, "");
  if (host === "drive.google.com" || host === "docs.google.com" || url.pathname.toLowerCase().endsWith(".pdf")) {
    return { label: "تحميل البروشور", icon: Download };
  }
  if (host === "wa.me" || host === "api.whatsapp.com") return { label: "تواصل معنا عبر واتساب", icon: MessageCircle };
  return youtubeId(href) ? { label: "شاهد الفيديو", icon: Play } : null;
}

const components: Components = {
  h1: ({ children }) => <h2 className="m-0 mt-10 text-3xl font-bold first:mt-0">{children}</h2>,
  h2: ({ children }) => <h3 className="m-0 mt-10 text-2xl font-bold first:mt-0">{children}</h3>,
  h3: ({ children }) => <h4 className="m-0 mt-6 text-xl font-bold">{children}</h4>,
  h4: ({ children }) => <h5 className="m-0 mt-4 text-lg font-bold">{children}</h5>,
  p: ({ children, node }) => {
    const link = soleLink(node as HastNode | undefined);
    const video = youtubeId(link?.properties?.href as string | undefined);
    if (video) {
      return (
        <ClickToPlayVideo
          embedUrl={youtubeEmbedUrl(video)}
          title="فيديو"
          label="شاهد الفيديو"
          duration={null}
          // eslint-disable-next-line @next/next/no-img-element
          poster={<img src={youtubePoster(video)} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />}
        />
      );
    }
    return <p className="m-0 text-pretty">{children}</p>;
  },
  ul: ({ children }) => <ul className="m-0 grid list-disc gap-2 ps-6 marker:text-accent">{children}</ul>,
  ol: ({ children }) => <ol className="m-0 grid list-decimal gap-2 ps-6 marker:text-accent">{children}</ol>,
  li: ({ children }) => <li className="ps-1 text-pretty">{children}</li>,
  a: ({ href, children, node }) => {
    const safe = safeHref(href);
    const link = node as HastNode | undefined;
    if (safe && hasImage(link)) {
      return (
        <a href={safe} target="_blank" rel="noopener noreferrer" className="block w-fit max-w-full">
          {children}
        </a>
      );
    }
    if (safe && !hasText(link)) {
      const action = linkAction(safe);
      if (!action) return null;
      const { label, icon: Icon } = action;
      return (
        <a href={safe} target="_blank" rel="noopener noreferrer" className="ma-btn ma-btn--soft">
          <Icon aria-hidden="true" className="size-4" />
          {label}
        </a>
      );
    }
    return safe ? (
      <a href={safe} className="text-accent underline underline-offset-4" rel="noopener noreferrer">
        {children}
      </a>
    ) : (
      <span>{children}</span>
    );
  },
  img: ({ src, alt }) => {
    const safe = safeHref(typeof src === "string" ? src : undefined);
    // eslint-disable-next-line @next/next/no-img-element
    return safe ? <img src={safe} alt={alt ?? ""} loading="lazy" className="h-auto max-w-full rounded-panel" /> : null;
  },
  blockquote: ({ children }) => <blockquote className="m-0 border-s-4 border-accent ps-4 text-muted">{children}</blockquote>,
  hr: () => <hr className="border-line" />,
  table: ({ children }) => (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-start">{children}</table>
    </div>
  ),
  th: ({ children }) => <th className="border border-line p-2 text-start font-bold">{children}</th>,
  td: ({ children }) => <td className="border border-line p-2">{children}</td>,
  code: ({ children }) => <code className="rounded bg-surface-2 px-1">{children}</code>,
};

/**
 * Renders a product README (markdown). Raw HTML in the source is not interpreted
 * (react-markdown escapes it), and links/images are restricted to https or site paths.
 */
export function Markdown({ source, className }: { source: string; className?: string }) {
  return (
    <div className={cn("flex max-w-[68ch] flex-col gap-4 text-base leading-8 text-fg", className)}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components} skipHtml>
        {source}
      </ReactMarkdown>
    </div>
  );
}
