import type { TextDir } from "@/components/content/bidi";
import { ChatMarkdown } from "@/components/content/chat-markdown";

/** An advisor answer as compact markdown (see `ChatMarkdown`). */
export function AdvisorMarkdown({ source, dir }: { source: string; dir: TextDir }) {
  return <ChatMarkdown source={source} dir={dir} />;
}
