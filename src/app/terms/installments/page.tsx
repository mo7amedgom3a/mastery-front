import type { Metadata } from "next";

import { routes } from "@/config/routes";
import { baseOpenGraph } from "@/config/site";
import { installmentTerms } from "@/features/legal/content/installments";
import { LegalPage } from "@/features/legal/legal-page";
import { LegalJsonLd } from "@/features/legal/seo/json-ld";
import { loadInstallmentPolicy } from "@/lib/api/installments-policy";

// Incremental static regeneration: the minimum price and retry days follow the admin's settings.
export const revalidate = 300;

const { title, description } = installmentTerms(null);

export const metadata: Metadata = {
  title,
  description,
  alternates: {
    canonical: routes.installmentTerms,
    languages: { ar: routes.installmentTerms, "x-default": routes.installmentTerms },
  },
  openGraph: { ...baseOpenGraph, url: routes.installmentTerms, title, description },
};

export default async function InstallmentTermsRoute() {
  const document = installmentTerms(await loadInstallmentPolicy());
  return (
    <>
      <LegalPage
        document={document}
        related={[
          { label: "الشروط والأحكام", href: routes.terms },
          { label: "سياسة الخصوصية", href: routes.privacy },
        ]}
      />
      <LegalJsonLd path={routes.installmentTerms} title={title} description={description} updated={document.updated} />
    </>
  );
}
