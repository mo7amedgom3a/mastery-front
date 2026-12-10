import type { Metadata } from "next";

import { ProfileStudio } from "@/features/expert-studio/loaders";

export const metadata: Metadata = { title: "استوديو الملف الشخصي" };

export default async function Page({ searchParams }: PageProps<"/expert/studio/profile">) {
  const { mode } = await searchParams;
  return <ProfileStudio mode={mode === "page" ? "page" : "profile"} />;
}
