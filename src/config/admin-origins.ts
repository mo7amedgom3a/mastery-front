/**
 * The admin dashboards that may frame `/preview/*` pages and post to them. The built-in hosts, plus
 * NEXT_PUBLIC_ADMIN_ORIGIN (inlined at build time), plus the local admin dev server outside production.
 * Used by the `/preview/*` frame-ancestors (next.config.ts) and by the preview message listeners.
 */
export function adminOrigins(): string[] {
  const configured = process.env.NEXT_PUBLIC_ADMIN_ORIGIN?.trim();
  return [
    "https://admin.emasteryacademy.com",
    "https://mastery-admin.pages.dev",
    ...(configured ? [configured.replace(/\/$/, "")] : []),
    // The local admin dev server may frame previews only outside production (SEC-57).
    ...(process.env.NEXT_PUBLIC_ENV === "production" ? [] : ["http://localhost:5173", "http://127.0.0.1:5173"]),
  ];
}

export function isAdminOrigin(origin: string): boolean {
  return adminOrigins().includes(origin);
}
