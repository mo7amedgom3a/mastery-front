"use client";

import { useQuery } from "@tanstack/react-query";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { routes } from "@/config/routes";
import { useCopilotContext } from "@/features/expert-dashboard/copilot/copilot-launcher";
import { useExpert } from "@/features/expert-dashboard/model/session";
import {
  normalizeProfile,
  ProfileCard,
  profileErrors,
  ProfileFields,
  type ProfileDraft,
} from "@/features/expert-dashboard/profile/profile-fields";
import { expertWorkspaceQueries } from "@/lib/api/expert-workspace";

import { previewOpenByDefault, StudioFrame } from "./shared/studio-frame";
import { StudioPreview } from "./shared/studio-preview";
import { pickImage } from "./shared/pick-image";
import { useStudioDraft } from "./shared/use-studio-draft";
import { useStudioSource } from "./shared/use-studio-source";
import { pageSeed } from "./studio/page-seed";
import { StudioContext, type StudioEditorContext } from "./studio/studio-context";
import { StudioEditor } from "./studio/studio-editor";
import type { PreviewDevice } from "./preview/use-preview-channel";

export type ProfileMode = "profile" | "page";

const TABS = [
  { id: "profile", label: "الملف الشخصي" },
  { id: "page", label: "صفحتي" },
];

/**
 * The profile studio: the profile fields (`profile` draft) and the long page under them (`page_document` draft,
 * built with the admin's page blocks), beside the expert's real page. Each part is its own draft and review.
 */
export function ProfileStudio({ mode }: { mode: ProfileMode }) {
  const router = useRouter();
  const switchTo = (next: string) =>
    router.replace((next === "page" ? routes.expertStudioPage : routes.expertStudioProfile) as Route, { scroll: false });
  return mode === "page" ? <PageMode onTab={switchTo} /> : <ProfileMode onTab={switchTo} />;
}

function usePreviewToggles() {
  const [showPreview, setShowPreview] = useState(previewOpenByDefault);
  const [device, setDevice] = useState<PreviewDevice>("desktop");
  return { showPreview, togglePreview: () => setShowPreview((value) => !value), device, setDevice };
}

function Loading() {
  return <div className="flex flex-col gap-4 p-6"><Skeleton className="h-14" /><Skeleton className="h-[70dvh]" /></div>;
}

function ProfileMode({ onTab }: { onTab: (id: string) => void }) {
  const expert = useExpert();
  const draft = useStudioDraft(
    { targetType: "profile" },
    { valid: (payload) => !Object.values(profileErrors(payload as unknown as ProfileDraft)).some(Boolean) },
  );
  const toggles = usePreviewToggles();
  const studio = useStudioSource<ProfileDraft>({
    ready: !draft.loading,
    source: draft.active?.payload ?? draft.live,
    toState: (value) => normalizeProfile(value as Record<string, unknown> | null),
    incoming: draft.incoming,
    unsaved: draft.state !== "saved",
    acceptIncoming: draft.acceptIncoming,
  });
  const copilot = useMemo(() => ({ page: "profile" as const }), []);
  useCopilotContext(copilot);

  const { change } = draft;
  const set = useCallback(
    (key: keyof ProfileDraft, value: string | null) =>
      studio.setValue((current) => {
        if (!current) return current;
        const next = { ...current, [key]: value };
        change(next as unknown as Record<string, unknown>);
        return next;
      }),
    [studio, change],
  );
  // The expert page renders the live header; after each saved draft it is reloaded to show the page around it.
  const message = useMemo(() => ({ type: "render" }), []);

  if (draft.loading || !studio.value) return <Loading />;
  const form = studio.value;
  const errors = profileErrors(form);
  const problem = Object.values(errors).find(Boolean) ?? null;

  return (
    <StudioFrame
      backHref={routes.expertDashboard}
      backLabel="لوحة الخبير"
      title={form.display_name ?? "ملفي الشخصي"}
      kind="الملف الشخصي"
      active={draft.active}
      lastDecision={draft.lastDecision}
      saveState={draft.state}
      saveError={draft.saveError}
      problem={problem}
      incoming={draft.incoming && draft.state !== "saved"}
      onLoadIncoming={studio.reload}
      onKeepMine={draft.keepMine}
      onSubmit={() => void draft.submit()}
      submitting={draft.submitting}
      onWithdraw={() => void draft.withdraw()}
      withdrawing={draft.withdrawing}
      copilot={copilot}
      copilotSeed="حسّن ملفي الشخصي: "
      tabs={TABS}
      tab="profile"
      onTab={onTab}
      showPreview={toggles.showPreview}
      onTogglePreview={toggles.togglePreview}
      device={toggles.device}
      onDevice={toggles.setDevice}
      preview={
        <div className="flex flex-col gap-3">
          <ProfileCard form={form} />
          <p className="m-0 text-xs text-fg-muted">بطاقتك كما ستظهر بعد الاعتماد. صفحتك الكاملة حاليًا:</p>
          {expert ? (
            <StudioPreview path={`/preview/expert/${encodeURIComponent(expert.expert_key)}`} message={message} device={toggles.device} title="صفحتك الحالية" />
          ) : null}
        </div>
      }
    >
      <div className="px-5">
        <ProfileFields form={form} set={set} errors={errors} />
      </div>
    </StudioFrame>
  );
}

function blocksOf(value: unknown): unknown[] {
  const blocks = (value as { blocks?: unknown } | null)?.blocks;
  return Array.isArray(blocks) ? blocks : [];
}

function PageMode({ onTab }: { onTab: (id: string) => void }) {
  const expert = useExpert();
  const draft = useStudioDraft({ targetType: "page_document" });
  const products = useQuery(expertWorkspaceQueries.products());
  const toggles = usePreviewToggles();
  // A page never built starts from what the public page shows today (README as «نبذة», fields and skills, how
  // they help, their programs), as the admin expert Studio does. Opening it writes nothing: the first edit, or
  // «إرسال للمراجعة», saves it as a draft.
  const current = useQuery(expertWorkspaceQueries.currentPage());
  const source = draft.active?.payload ?? draft.live;
  const seed = useMemo(() => {
    if (blocksOf(source).length > 0 || !current.data) return [];
    try {
      return pageSeed(current.data) as unknown[];
    } catch {
      return [];
    }
  }, [source, current.data]);
  const toState = useCallback(
    (value: unknown) => {
      const blocks = blocksOf(value);
      return blocks.length === 0 && seed.length > 0 ? seed : blocks;
    },
    [seed],
  );
  const studio = useStudioSource<unknown[]>({
    ready: !draft.loading && !current.isPending,
    source,
    toState,
    incoming: draft.incoming,
    unsaved: draft.state !== "saved",
    acceptIncoming: draft.acceptIncoming,
  });
  const copilot = useMemo(() => ({ page: "page" as const }), []);
  useCopilotContext(copilot);

  const { change } = draft;
  const onBlocks = useCallback(
    (blocks: unknown[]) => {
      studio.setValue(blocks);
      change({ blocks });
    },
    [studio, change],
  );
  const context: StudioEditorContext = useMemo(
    () => ({
      productRef: "expert",
      pickAsset: () => pickImage(),
      instructors: [],
      programs: (products.data ?? [])
        .filter((product) => product.status === "published")
        .map((product) => ({ slug: product.slug, title: product.title ?? product.slug, product_type: product.product_type, image: product.image })),
    }),
    [products.data],
  );
  const blocks = studio.value;
  const message = useMemo(() => (blocks ? { type: "render", blocks } : null), [blocks]);

  if (draft.loading || !blocks) return <Loading />;
  const seeded = !draft.active && draft.state === "saved" && seed.length > 0;

  return (
    <StudioContext.Provider value={context}>
      <StudioFrame
        backHref={routes.expertDashboard}
        backLabel="لوحة الخبير"
        title={expert?.display_name ?? "صفحتي"}
        kind="صفحتي التعريفية"
        active={draft.active}
        lastDecision={draft.lastDecision}
        saveState={draft.state}
        saveError={draft.saveError}
        incoming={draft.incoming && draft.state !== "saved"}
        onLoadIncoming={studio.reload}
        onKeepMine={draft.keepMine}
        unsent={seeded}
        onSubmit={() => {
          // Submitting the pre-filled page as is: save it as the draft first.
          if (seeded) change({ blocks });
          void draft.submit();
        }}
        submitting={draft.submitting}
        onWithdraw={() => void draft.withdraw()}
        withdrawing={draft.withdrawing}
        copilot={copilot}
        copilotSeed="حسّن صفحتي: "
        tabs={TABS}
        tab="page"
        onTab={onTab}
        showPreview={toggles.showPreview}
        onTogglePreview={toggles.togglePreview}
        device={toggles.device}
        onDevice={toggles.setDevice}
        notices={
          seeded ? (
            <p className="m-0 text-sm text-fg-muted">
              بنينا هذه الصفحة مما تعرضه صفحتك الآن (النبذة، المجالات والمهارات، برامجك) لتعدّل عليه وتعيد ترتيبه. بعد الاعتماد تصبح هذه الصفحة محتوى صفحتك كله.
            </p>
          ) : blocks.length === 0 ? (
            <p className="m-0 text-sm text-fg-muted">صفحتك تعرض الأقسام الافتراضية الآن. اكتب عن خبرتك وطريقة عملك، وأضف بطاقات برامجك من القائمة «/».</p>
          ) : null
        }
        preview={
          expert ? (
            <StudioPreview path={`/preview/expert/${encodeURIComponent(expert.expert_key)}`} message={message} device={toggles.device} title="معاينة صفحتك" />
          ) : null
        }
      >
        <p className="ma-studio__hint">اكتب / لإضافة عنوان أو قائمة أو صورة أو بانر أو أسئلة شائعة أو بطاقات برامجك، واسحب المقبض لإعادة الترتيب.</p>
        <StudioEditor
          productRef="expert"
          editorKey={studio.editorKey}
          initialBlocks={blocks}
          dir="rtl"
          onChange={onBlocks}
          page="expert"
        />
      </StudioFrame>
    </StudioContext.Provider>
  );
}
