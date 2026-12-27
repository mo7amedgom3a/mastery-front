"use client";

import { useQuery } from "@tanstack/react-query";
import { Award, BadgeCheck, ChevronLeft, Clock3, Download, ExternalLink, FileText, History } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import { AppLink } from "@/components/ui/app-link";
import { ButtonLink, buttonClass } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { routes } from "@/config/routes";
import { certificateQueries, lmsCertificatePdfUrl, type LmsCertificate, type MyCertificate } from "@/lib/api/certificates";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/format";

import { CertificateNameForm } from "./components/certificate-name-form";
import { ReadyCertificateCard } from "./components/ready-certificate-card";

const KIND_LABELS: Record<string, string> = {
  course: "دورة",
  diploma: "دبلوم",
  live_diploma: "دبلوم مباشر",
  package: "باقة",
  scorm: "برنامج تدريبي",
};

/**
 * Every certificate the student earned, newest first, plus the English name they're printed with. Certificates
 * the LMS issued before (or outside) this dashboard follow, verifiable by their LMS code; their PDF is printed with
 * the same English name, so without one the name form leads the page (`?needs_name=1` comes from the PDF route).
 */
const noSubscription = () => () => {};
const nameRequestedInUrl = () => new URLSearchParams(window.location.search).get("needs_name") === "1";
/** `?claim=<product id>` from the "certificate ready" email: that card is focused. */
const claimInUrl = () => new URLSearchParams(window.location.search).get("claim") ?? "";
/** `?issued=<code>` after a claim: the certificate the LMS just issued is highlighted. */
const issuedInUrl = () => new URLSearchParams(window.location.search).get("issued") ?? "";

export function CertificatesPage() {
  const query = useQuery(certificateQueries.mine());
  // Read from the URL on the client: useSearchParams would need a Suspense boundary around the whole page.
  const askedForName = useSyncExternalStore(noSubscription, nameRequestedInUrl, () => false);
  const claimFor = useSyncExternalStore(noSubscription, claimInUrl, () => "");
  const issuedInLink = useSyncExternalStore(noSubscription, issuedInUrl, () => "");
  // Set by a ready card the moment the LMS returns the code (the URL catches up after the list re-renders).
  const [issuedNow, setIssuedNow] = useState("");
  const issuedCode = issuedNow || issuedInLink;

  if (query.isPending) {
    return (
      <div role="status" className="grid gap-4 sm:grid-cols-2">
        <span className="sr-only">جارٍ تحميل الشهادات…</span>
        <Skeleton className="h-40" />
        <Skeleton className="h-40" />
      </div>
    );
  }
  if (query.isError) {
    return (
      <div className="ma-alert ma-alert--warning" role="alert">
        <div>
          <p className="ma-alert__title">تعذّر تحميل الشهادات</p>
          <p className="ma-alert__text">تحقّق من اتصالك ثم حدّث الصفحة.</p>
        </div>
      </div>
    );
  }

  const { items, certificate_name: name, needs_name: needsName } = query.data;
  const lmsItems = query.data.lms_items ?? [];
  const readyItems = query.data.ready_items ?? [];
  // What the certificates print: the confirmed certificate name, else an English full name. Old (LMS) certificates
  // download as soon as either exists; only learners with neither are asked for the name first.
  const printableName = query.data.printable_name?.trim() || name?.trim() || null;
  const canPrint = Boolean(printableName);
  // A ready card asks for the name itself (and saves it), so the separate name form waits until it is gone.
  const lmsNeedsName = readyItems.length === 0 && lmsItems.length > 0 && (!canPrint || askedForName);

  return (
    <div className="flex flex-col gap-8">
      {readyItems.length > 0 ? (
        <section aria-label="شهادات جاهزة للإصدار" className="flex flex-col gap-4">
          {readyItems.map((item) => (
            <ReadyCertificateCard
              key={item.product_id}
              item={item}
              printableName={printableName}
              focused={claimFor.toLowerCase() === item.product_id.toLowerCase()}
              onIssued={setIssuedNow}
            />
          ))}
        </section>
      ) : null}

      {needsName || lmsNeedsName ? <CertificateNameForm current={name ?? printableName} pending /> : null}

      {items.length === 0 && lmsItems.length === 0 && readyItems.length === 0 ? (
        <div className="flex flex-col items-start gap-4 rounded-panel border border-line p-6 md:p-10">
          <Award aria-hidden="true" className="size-8 text-accent" />
          <h2 className="m-0 text-2xl leading-10 font-bold">لا توجد شهادات بعد</h2>
          <p className="m-0 max-w-[52ch] text-fg-muted">
            أكمل أي دورة أو دبلوم لتحصل على شهادة إتمام رقمية يمكنك تحميلها ومشاركتها على LinkedIn، ويستطيع أي شخص
            التحقق من صحتها.
          </p>
          <ButtonLink href={routes.studentAccess} variant="primary">
            تابع تعلّمك
          </ButtonLink>
        </div>
      ) : (
        <ul aria-label="شهاداتي" className="m-0 grid list-none gap-4 p-0 sm:grid-cols-2">
          {items.map((cert) => (
            <li key={cert.certificate_id}>
              <CertificateCard cert={cert} />
            </li>
          ))}
          {lmsItems.map((cert) => (
            <li key={`lms-${cert.public_code}`}>
              <LmsCertificateCard cert={cert} canPrint={canPrint} justIssued={cert.public_code === issuedCode} />
            </li>
          ))}
        </ul>
      )}

      {!needsName && !lmsNeedsName && items.length + lmsItems.length > 0 ? (
        <details className="rounded-panel border border-line p-5">
          <summary className="cursor-pointer font-bold">الاسم المطبوع على شهاداتك</summary>
          <div className="mt-4">
            <p className="m-0 mb-4 text-sm text-fg-muted">
              {name
                ? "تغيير الاسم هنا يُطبّق على الشهادات القادمة. لتصحيح اسم على شهادة صادرة تواصل مع الدعم الفني."
                : "أول اسم تحفظه يُطبّق على كل شهاداتك، الصادرة منها والقادمة. بعدها يُطبّق أي تغيير على الشهادات القادمة فقط، فتأكد منه جيداً."}
            </p>
            <CertificateNameForm current={name ?? printableName} pending={false} />
          </div>
        </details>
      ) : null}
    </div>
  );
}

function CertificateCard({ cert }: { cert: MyCertificate }) {
  const issued = cert.status === "issued";
  return (
    <AppLink
      href={routes.studentCertificate(cert.certificate_id)}
      className="group flex h-full flex-col gap-4 rounded-panel border border-line-strong bg-surface p-5 no-underline transition-colors hover:border-accent"
    >
      <div className="flex items-start justify-between gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-accent/10 text-accent">
          <Award aria-hidden="true" className="size-6" />
        </span>
        <span className="flex flex-wrap justify-end gap-2">
          {cert.cpd ? <span className="ma-tag ma-tag--sky">CPD</span> : null}
          {issued ? (
            <span className="ma-tag ma-tag--green">
              <BadgeCheck aria-hidden="true" className="size-3.5" /> صادرة
            </span>
          ) : (
            <span className="ma-tag ma-tag--yellow">
              <Clock3 aria-hidden="true" className="size-3.5" /> بانتظار الاسم
            </span>
          )}
        </span>
      </div>
      <div className="flex flex-col gap-1">
        <span className="text-sm text-fg-muted">{KIND_LABELS[cert.product_type ?? ""] ?? "برنامج"}</span>
        <h2 className="m-0 text-lg leading-8 font-bold" dir="ltr" style={{ textAlign: "start" }}>
          {cert.title}
        </h2>
      </div>
      <dl className="m-0 mt-auto grid grid-cols-2 gap-2 text-sm">
        <div>
          <dt className="text-fg-muted">تاريخ الإصدار</dt>
          <dd className="m-0">{cert.issued_at ? formatDate(cert.issued_at) : "—"}</dd>
        </div>
        <div>
          <dt className="text-fg-muted">رقم الشهادة</dt>
          <dd className="m-0 font-mono" dir="ltr">
            {cert.public_code}
          </dd>
        </div>
      </dl>
      <span className="inline-flex items-center gap-1 text-sm font-bold text-accent">
        عرض الشهادة ومشاركتها <ChevronLeft aria-hidden="true" className="size-4" />
      </span>
    </AppLink>
  );
}

/** A certificate the LMS issued: its PDF (printed with the English name) to view or download, and its public check. */
function LmsCertificateCard({
  cert,
  canPrint,
  justIssued = false,
}: {
  cert: LmsCertificate;
  canPrint: boolean;
  /** Issued by the LMS a moment ago from a ready card: highlighted and scrolled into view. */
  justIssued?: boolean;
}) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (justIssued) ref.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [justIssued]);
  return (
    <article
      ref={ref}
      className={cn(
        "flex h-full flex-col gap-4 rounded-panel border bg-surface p-5",
        justIssued ? "border-2 border-accent" : "border-line-strong",
      )}
    >
      {justIssued ? (
        <p role="status" className="m-0 rounded-control bg-surface-alt px-3 py-2 text-sm font-bold">
          تمت إضافة شهادتك. يمكنك عرضها وتحميلها ومشاركتها الآن.
        </p>
      ) : null}
      <div className="flex items-start justify-between gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-accent/10 text-accent">
          <Award aria-hidden="true" className="size-6" />
        </span>
        <span className="flex flex-wrap justify-end gap-2">
          <span className="ma-tag ma-tag--green">
            <BadgeCheck aria-hidden="true" className="size-3.5" /> صادرة
          </span>
          <span className="ma-tag">
            <History aria-hidden="true" className="size-3.5" /> من منصة التعلّم
          </span>
        </span>
      </div>
      <div className="flex flex-col gap-1">
        <span className="text-sm text-fg-muted">{KIND_LABELS[cert.product_type] ?? "برنامج"}</span>
        <h2 className="m-0 text-lg leading-8 font-bold" dir="auto" style={{ textAlign: "start" }}>
          {cert.title ?? "شهادة إتمام برنامج تدريبي"}
        </h2>
      </div>
      <dl className="m-0 mt-auto grid grid-cols-2 gap-2 text-sm">
        <div>
          <dt className="text-fg-muted">تاريخ الإصدار</dt>
          <dd className="m-0">{cert.issued_at ? formatDate(cert.issued_at) : "—"}</dd>
        </div>
        <div>
          <dt className="text-fg-muted">رقم الشهادة</dt>
          <dd className="m-0 font-mono" dir="ltr">
            {cert.public_code}
          </dd>
        </div>
      </dl>
      {canPrint ? (
        <div className="flex flex-wrap gap-2">
          <a
            href={lmsCertificatePdfUrl(cert.public_code)}
            target="_blank"
            rel="noopener"
            className={buttonClass({ variant: "soft", size: "sm" })}
          >
            <FileText aria-hidden="true" className="size-4" /> عرض
          </a>
          <a href={lmsCertificatePdfUrl(cert.public_code, true)} className={buttonClass({ variant: "primary", size: "sm" })}>
            <Download aria-hidden="true" className="size-4" /> تحميل
          </a>
        </div>
      ) : (
        <p className="m-0 text-sm text-fg-muted">أضف اسمك بالإنجليزية في الأعلى لعرض الشهادة وتحميلها.</p>
      )}
      <AppLink
        href={routes.verifyCertificate(cert.public_code)}
        className="inline-flex items-center gap-1 text-sm font-bold text-accent no-underline"
      >
        التحقق من الشهادة <ExternalLink aria-hidden="true" className="size-4" />
      </AppLink>
    </article>
  );
}
