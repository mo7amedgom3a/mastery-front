import { buildLlmsDocument, llmsResponse } from "@/lib/seo/llms";

// ISR: rebuilt hourly and on admin publishes (the `sitemap` tag).
export const revalidate = 3600;

/** /llms-full.txt: the /llms.txt brief with every course, consultation, expert and article listed. */
export async function GET() {
  return llmsResponse(await buildLlmsDocument({ full: true }));
}
