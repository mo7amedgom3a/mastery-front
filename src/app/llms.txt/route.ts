import { buildLlmsDocument, llmsResponse } from "@/lib/seo/llms";

// ISR: rebuilt hourly and on admin publishes (the `sitemap` tag), so prices and dates stay current.
export const revalidate = 3600;

/**
 * /llms.txt (llmstxt.org): a Markdown brief for AI assistants and answer engines: facts, offer,
 * plans, live programs, diplomas, packages, top courses, experts and FAQ, each linking its page.
 * The whole catalog is in /llms-full.txt.
 */
export async function GET() {
  return llmsResponse(await buildLlmsDocument({ full: false }));
}
