import { BadgeCheck } from "lucide-react";
import Image from "next/image";

import { Section } from "@/components/ui/section";
import { SectionHeader } from "@/components/ui/section-header";

import { certificateCopy } from "../content/copy";

/** Certification shared by every course and diploma: the accreditations beside the certificate itself. */
export function CertificateSection() {
  return (
    <Section id="certificate" aria-labelledby="certificate-title" tone="alt" deferRender>
      <div className="grid items-center gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] lg:gap-16">
        <div>
          <SectionHeader
            id="certificate-title"
            label="الشهادات"
            title={certificateCopy.title}
            lead={certificateCopy.lead}
          />
          <ol className="m-0 mt-10 grid list-none gap-5 p-0">
            {certificateCopy.points.map((point) => (
              <li key={point} className="flex items-start gap-3 text-lg leading-8">
                <BadgeCheck aria-hidden="true" className="mt-1.5 size-6 shrink-0 text-accent" />
                {point}
              </li>
            ))}
          </ol>
        </div>
        <Image
          src="/landing/certificate-folder.webp"
          alt="شهادة إتمام ماستري أكاديمي داخل ملف الشهادة"
          width={592}
          height={739}
          sizes="(min-width: 1024px) 26rem, 80vw"
          className="mx-auto block h-auto w-full max-w-[22rem] lg:max-w-none"
        />
      </div>
    </Section>
  );
}
