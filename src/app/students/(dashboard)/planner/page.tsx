import { redirect } from "next/navigation";

import { routes } from "@/config/routes";

/** The planner moved under «مسار التعلّم» (2026-12-22); old e-mails and bell links still land here. */
export default async function Page({ searchParams }: PageProps<"/students/planner">) {
  const { date } = await searchParams;
  redirect(routes.studentPlanner(typeof date === "string" ? date : undefined));
}
