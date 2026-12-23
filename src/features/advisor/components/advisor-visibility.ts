/** Dashboards, sign-in and checkout have their own job; the advisor stays out of their way. */
const HIDDEN_SECTIONS = ["/students", "/expert", "/marketer", "/login", "/register", "/checkout", "/preview", "/egress"];

export function isAdvisorHidden(pathname: string): boolean {
  return HIDDEN_SECTIONS.some((section) => pathname === section || pathname.startsWith(`${section}/`));
}
