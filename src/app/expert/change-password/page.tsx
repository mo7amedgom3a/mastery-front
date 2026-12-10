import type { Metadata } from "next";

import { ChangePasswordView } from "@/features/expert-dashboard/auth/change-password-view";

export const metadata: Metadata = { title: "كلمة المرور" };

export default function Page() {
  return <ChangePasswordView />;
}
