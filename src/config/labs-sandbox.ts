/**
 * The host that runs author- and agent-written lab UI (workers/labs-sandbox): a host of its own, so
 * that code can never reach this site's session. NEXT_PUBLIC_LABS_SANDBOX_ORIGIN overrides it
 * (inlined at build time); a development server uses the local Worker, which `npm run dev` starts (`npm run labs:sandbox` alone).
 */
const PRODUCTION_ORIGIN = "https://labs-sandbox.emasteryacademy.com";
const DEVELOPMENT_ORIGIN = "http://localhost:8799";

export function labsSandboxOrigin(): string {
  const configured = process.env.NEXT_PUBLIC_LABS_SANDBOX_ORIGIN?.trim().replace(/\/$/, "");
  if (configured) return configured;
  return process.env.NODE_ENV === "development" ? DEVELOPMENT_ORIGIN : PRODUCTION_ORIGIN;
}
