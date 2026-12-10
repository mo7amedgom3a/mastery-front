"use client";

import { useQuery } from "@tanstack/react-query";
import { BarChart3, ExternalLink, Star, Users, ShoppingBag } from "lucide-react";
import { useMemo, useState } from "react";

import { AppLink } from "@/components/ui/app-link";
import { Skeleton } from "@/components/ui/skeleton";
import { routes } from "@/config/routes";
import { StatGrid } from "@/features/student-dashboard/components/stat-grid";
import { TypeFilter } from "@/features/student-dashboard/components/type-filter";
import { countByType, productTypeLabel, safeImage } from "@/features/student-dashboard/model/products";
import { productHref } from "@/lib/catalog/product-href";
import { expertWorkspaceQueries, type ExpertProduct } from "@/lib/api/expert-workspace";
import { cn } from "@/lib/cn";
import { formatNumber } from "@/lib/format";

const STATUS_LABEL: Record<string, string> = { published: "منشور", draft: "غير منشور", archived: "مؤرشف" };

function ProductCard({ product }: { product: ExpertProduct }) {
  const href = product.status === "published" ? productHref(product, product.title) : null;
  const image = safeImage(product.image);
  const title = product.title ?? productTypeLabel(product.product_type);
  return (
    <li className="flex min-w-0 flex-col overflow-hidden rounded-panel border border-line bg-surface">
      <div className="relative aspect-[16/9] bg-surface-alt">
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element -- catalog images come from several CDNs
          <img src={image} alt="" loading="lazy" className="h-full w-full object-cover" />
        ) : null}
        <span className="absolute start-3 top-3 rounded-full bg-surface/90 px-2.5 py-0.5 text-xs font-semibold">
          {productTypeLabel(product.product_type)}
        </span>
      </div>
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex flex-col gap-1">
          <h3 className="m-0 text-base leading-7 font-bold">
            <bdi>{title}</bdi>
          </h3>
          <p className="m-0 flex flex-wrap gap-x-2 text-xs text-fg-muted">
            <span className={cn(product.status !== "published" && "text-pink")}>{STATUS_LABEL[product.status] ?? product.status}</span>
            {product.is_primary ? <span>· المدرب الرئيسي</span> : null}
            {product.via_consultant ? <span>· استشارة تقدّمها</span> : null}
          </p>
        </div>
        <dl className="m-0 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-ctl bg-surface-alt p-2">
            <dt className="flex items-center justify-center gap-1 text-xs text-fg-muted"><Users aria-hidden size={14} />متعلمون</dt>
            <dd className="m-0 font-bold tabular-nums">{formatNumber(product.learners)}</dd>
          </div>
          <div className="rounded-ctl bg-surface-alt p-2">
            <dt className="flex items-center justify-center gap-1 text-xs text-fg-muted"><ShoppingBag aria-hidden size={14} />طلبات</dt>
            <dd className="m-0 font-bold tabular-nums">{formatNumber(product.orders)}</dd>
          </div>
          <div className="rounded-ctl bg-surface-alt p-2">
            <dt className="flex items-center justify-center gap-1 text-xs text-fg-muted"><Star aria-hidden size={14} />التقييم</dt>
            <dd className="m-0 font-bold tabular-nums">
              {product.rating != null ? `${product.rating.toFixed(1)}` : "—"}
              {product.reviews ? <span className="ms-1 text-xs font-normal text-fg-muted">({formatNumber(product.reviews)})</span> : null}
            </dd>
          </div>
        </dl>
        <div className="mt-auto flex flex-wrap gap-2">
          <AppLink href={routes.expertProductStats(product.product_id)} className="ma-btn ma-btn--primary ma-btn--sm gap-1.5 no-underline">
            <BarChart3 aria-hidden size={14} />
            الإحصاءات
          </AppLink>
          {href ? (
            <AppLink href={href} target="_blank" rel="noopener" className="ma-btn ma-btn--soft ma-btn--sm gap-1.5">
              <ExternalLink aria-hidden size={14} />
              صفحته على الموقع
            </AppLink>
          ) : null}
          {product.product_type === "consultation" ? (
            <>
              {product.via_consultant ? (
                <AppLink href={routes.expertStudioConsultation(product.product_id)} className="ma-btn ma-btn--soft ma-btn--sm">تصميم الصفحة</AppLink>
              ) : null}
              <AppLink href={routes.expertServices} className="ma-btn ma-btn--soft ma-btn--sm">إدارة الاستشارة</AppLink>
            </>
          ) : null}
        </div>
      </div>
    </li>
  );
}

/** The expert's courses, diplomas, packages, live trainings and consultations, with simple totals. */
export function ExpertProductsPage() {
  const products = useQuery(expertWorkspaceQueries.products());
  const [type, setType] = useState<string | null>(null);
  const items = useMemo(() => products.data ?? [], [products.data]);
  const counts = useMemo(() => countByType(items, (item) => item.product_type), [items]);
  const shown = type ? items.filter((item) => item.product_type === type) : items;
  const totals = useMemo(() => {
    const rated = items.filter((item) => item.rating != null && item.reviews > 0);
    const reviews = rated.reduce((sum, item) => sum + item.reviews, 0);
    const average = reviews ? rated.reduce((sum, item) => sum + (item.rating ?? 0) * item.reviews, 0) / reviews : null;
    return {
      learners: items.reduce((sum, item) => sum + item.learners, 0),
      orders: items.reduce((sum, item) => sum + item.orders, 0),
      published: items.filter((item) => item.status === "published").length,
      average,
    };
  }, [items]);

  if (products.isPending) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-24" />
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3"><Skeleton className="h-72" /><Skeleton className="h-72" /><Skeleton className="h-72" /></div>
      </div>
    );
  }
  if (products.isError) {
    return <div className="ma-alert ma-alert--warning" role="alert"><p className="ma-alert__text">تعذّر تحميل منتجاتك. حدّث الصفحة.</p></div>;
  }
  if (!items.length) {
    return (
      <div className="ma-alert ma-alert--info" role="note">
        <p className="ma-alert__text">لا توجد منتجات مرتبطة بك بعد. يربط فريق ماستري الدورات والدبلومات بالمدربين؛ تواصل معنا إن كان هناك منتج ينقص.</p>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-6">
      <StatGrid
        columns={4}
        stats={[
          { label: "منتجات منشورة", value: formatNumber(totals.published), hint: `من ${formatNumber(items.length)}` },
          { label: "متعلمون لهم وصول", value: formatNumber(totals.learners) },
          { label: "طلبات مدفوعة", value: formatNumber(totals.orders) },
          { label: "متوسط التقييم", value: totals.average != null ? totals.average.toFixed(1) : "—" },
        ]}
      />
      <TypeFilter counts={counts} total={items.length} value={type} onChange={setType} />
      <ul className="m-0 grid list-none gap-4 p-0 md:grid-cols-2 lg:grid-cols-3">
        {shown.map((product) => <ProductCard key={product.product_id} product={product} />)}
      </ul>
      <p className="m-0 text-xs text-fg-muted">الأرقام إجمالية منذ الإطلاق، ولا تتضمن بيانات المتعلمين الشخصية.</p>
    </div>
  );
}
