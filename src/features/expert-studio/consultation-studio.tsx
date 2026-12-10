"use client";

import { useQuery } from "@tanstack/react-query";
import { useCallback, useMemo, useState } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { routes } from "@/config/routes";
import { describedBy, Field } from "@/features/auth/components/field";
import { ImagePicker } from "@/features/expert-dashboard/components/image-picker";
import { useCopilotContext } from "@/features/expert-dashboard/copilot/copilot-launcher";
import { expertWorkspaceQueries } from "@/lib/api/expert-workspace";

import type { StudioDocument, StudioMeta } from "./shared/api-types";
import { pickImage } from "./shared/pick-image";
import { previewOpenByDefault, StudioFrame } from "./shared/studio-frame";
import { StudioPreview } from "./shared/studio-preview";
import { useStudioDraft } from "./shared/use-studio-draft";
import { useStudioSource } from "./shared/use-studio-source";
import { documentProblem, emptyMeta, toDocument } from "./studio/document";
import { markdownToStudioBlocks } from "./studio/readme-parser";
import { StudioContext, type StudioEditorContext } from "./studio/studio-context";
import { StudioEditor } from "./studio/studio-editor";
import type { PreviewDevice } from "./preview/use-preview-channel";

type PageState = { meta: StudioMeta; blocks: unknown[] };

function stateOf(source: unknown): PageState {
  const document = ((source as { document?: unknown } | null)?.document ?? {}) as StudioDocument;
  return {
    meta: { ...emptyMeta(), ...(document.meta ?? {}) },
    blocks: Array.isArray(document.blocks) ? document.blocks : [],
  };
}

const TABS = [
  { id: "editor", label: "المحرر" },
  { id: "details", label: "التفاصيل" },
];

/**
 * The detail page of one of the expert's consultations: the same page document the admin Course Studio edits
 * (meta + page blocks), saved as a `product_page` draft that a Mastery admin approves and publishes.
 */
export function ConsultationStudio({ productId }: { productId: string }) {
  const pages = useQuery(expertWorkspaceQueries.consultationPages());
  const consultation = pages.data?.find((item) => item.product_id.toLowerCase() === productId.toLowerCase());
  const draft = useStudioDraft(
    { targetType: "product_page", targetId: productId },
    { valid: (payload) => Boolean(((payload.document as StudioDocument | undefined)?.meta?.title ?? "").trim()) },
  );
  const [tab, setTab] = useState("editor");
  const [showPreview, setShowPreview] = useState(previewOpenByDefault);
  const [device, setDevice] = useState<PreviewDevice>("desktop");
  // A page with no blocks yet starts from the consultation's README (what its page shows today), as the admin
  // Course Studio does. Opening it writes nothing: the first edit, or «إرسال للمراجعة», saves it as a draft.
  const readme = useQuery(expertWorkspaceQueries.consultationReadme(productId));
  const source = draft.active?.payload ?? draft.live;
  const importedBlocks = useMemo(() => {
    if (stateOf(source).blocks.length > 0 || !readme.data?.markdown.trim()) return [];
    try {
      return markdownToStudioBlocks(readme.data.markdown) as unknown[];
    } catch {
      return [];
    }
  }, [source, readme.data]);
  const toState = useCallback(
    (value: unknown) => {
      const base = stateOf(value);
      return base.blocks.length === 0 && importedBlocks.length > 0 ? { ...base, blocks: importedBlocks } : base;
    },
    [importedBlocks],
  );
  const studio = useStudioSource<PageState>({
    ready: !draft.loading && !readme.isPending,
    source,
    toState,
    incoming: draft.incoming,
    unsaved: draft.state !== "saved",
    acceptIncoming: draft.acceptIncoming,
  });
  const copilot = useMemo(() => ({ page: "consultation_page" as const, product_id: productId }), [productId]);
  useCopilotContext(copilot);

  const { change } = draft;
  const update = useCallback(
    (next: Partial<PageState>) =>
      studio.setValue((current) => {
        if (!current) return current;
        const merged = { ...current, ...next };
        change({ document: toDocument(merged.meta, merged.blocks) });
        return merged;
      }),
    [studio, change],
  );
  const onBlocks = useCallback((blocks: unknown[]) => update({ blocks }), [update]);
  const state = studio.value;
  const setMeta = (next: Partial<StudioMeta>) => state && update({ meta: { ...state.meta, ...next } });

  const context: StudioEditorContext = useMemo(
    () => ({ productRef: `b2c:${productId}`, pickAsset: () => pickImage(), instructors: state?.meta.instructors ?? [] }),
    [productId, state?.meta.instructors],
  );
  const document = useMemo(() => (state ? toDocument(state.meta, state.blocks) : null), [state]);
  const message = useMemo(
    () => (document ? { type: "render", kind: "consultation", base: consultation ? { slug: consultation.slug, title: consultation.title } : null, document } : null),
    [document, consultation],
  );

  if (draft.loading || !state) {
    return <div className="flex flex-col gap-4 p-6"><Skeleton className="h-14" /><Skeleton className="h-[70dvh]" /></div>;
  }
  if (draft.error) {
    return (
      <div className="ma-alert ma-alert--warning m-6" role="alert">
        <p className="ma-alert__text">تعذّر فتح صفحة الاستشارة. تأكد أنها من استشاراتك ثم حدّث الصفحة.</p>
      </div>
    );
  }

  const imported = !draft.active && draft.state === "saved" && importedBlocks.length > 0;
  const problem = !state.meta.title.trim() ? "أضف عنوانًا للصفحة في تبويب «التفاصيل»." : document ? documentProblem(document) : null;
  const banner = state.meta.banner ?? null;

  return (
    <StudioContext.Provider value={context}>
      <StudioFrame
        backHref={routes.expertConsultationPages}
        backLabel="صفحات الاستشارات"
        title={state.meta.title || consultation?.title || "صفحة الاستشارة"}
        kind="صفحة استشارة"
        active={draft.active}
        lastDecision={draft.lastDecision}
        saveState={draft.state}
        saveError={draft.saveError}
        problem={problem}
        incoming={draft.incoming && draft.state !== "saved"}
        onLoadIncoming={studio.reload}
        onKeepMine={draft.keepMine}
        unsent={imported}
        onSubmit={() => {
          // Submitting the imported page as is: save it as the draft first.
          if (imported && document) draft.change({ document });
          void draft.submit();
        }}
        submitting={draft.submitting}
        onWithdraw={() => void draft.withdraw()}
        withdrawing={draft.withdrawing}
        copilot={copilot}
        copilotSeed="اكتب صفحة هذه الاستشارة: "
        tabs={TABS}
        tab={tab}
        onTab={setTab}
        showPreview={showPreview}
        onTogglePreview={() => setShowPreview((value) => !value)}
        device={device}
        onDevice={setDevice}
        notices={
          <>
            {imported ? (
              <p className="m-0 text-sm text-fg-muted">
                بنينا هذه الصفحة من النص المعروض حاليًا على صفحة الاستشارة لتعدّل عليه. لا يتغير شيء على الموقع قبل اعتماد فريق ماستري.
              </p>
            ) : null}
            {consultation && consultation.status !== "published" ? (
              <p className="m-0 text-sm text-fg-muted">هذه الاستشارة غير منشورة حاليًا، فلن تظهر صفحتها للزوار حتى تُنشر.</p>
            ) : null}
          </>
        }
        preview={<StudioPreview path="/preview/product" message={message} device={device} title="معاينة صفحة الاستشارة" />}
      >
        <div hidden={tab !== "editor"}>
          <p className="ma-studio__hint">
            اكتب / لإضافة عنوان أو قائمة أو صورة أو بانر أو تنبيه أو أسئلة شائعة، واسحب المقبض لإعادة الترتيب. اشرح لمن تناسب الاستشارة، وماذا
            يحصل عليه العميل، وكيف تسير الجلسة.
          </p>
          <StudioEditor
            productRef={`b2c:${productId}`}
            editorKey={studio.editorKey}
            initialBlocks={state.blocks}
            dir="rtl"
            onChange={onBlocks}
          />
        </div>
        <div hidden={tab !== "details"} className="grid gap-5 px-5">
          <Field id="page-title" label="العنوان" required error={state.meta.title.trim() ? undefined : "العنوان مطلوب"}>
            <input id="page-title" className="ma-input" maxLength={500} value={state.meta.title} onChange={(event) => setMeta({ title: event.target.value })} {...describedBy("page-title")} />
          </Field>
          <Field id="page-summary" label="الوصف المختصر" hint="فقرة تظهر أعلى الصفحة وفي نتائج البحث.">
            <textarea id="page-summary" className="ma-input" rows={4} maxLength={5000} value={state.meta.summary} onChange={(event) => setMeta({ summary: event.target.value })} {...describedBy("page-summary", undefined, "hint")} />
          </Field>
          <ImagePicker
            label="صورة الغلاف"
            shape="cover"
            value={state.meta.cover?.url ?? null}
            onChange={(url) => setMeta({ cover: url ? { url, alt: state.meta.cover?.alt ?? "" } : null })}
          />
          <ImagePicker
            label="صورة البانر"
            shape="cover"
            hint="صورة عريضة أعلى الصفحة مع عنوان قصير (اختياري)."
            value={banner?.url ?? null}
            onChange={(url) => setMeta({ banner: url ? { url, alt: banner?.alt ?? "", headline: banner?.headline ?? "" } : null })}
          />
          {banner ? (
            <Field id="page-banner-headline" label="عنوان البانر">
              <input
                id="page-banner-headline"
                className="ma-input"
                maxLength={200}
                value={banner.headline}
                onChange={(event) => setMeta({ banner: { ...banner, headline: event.target.value } })}
              />
            </Field>
          ) : null}
          <Field id="page-video" label="فيديو تعريفي (Bunny)" hint="معرّف الفيديو إن رفعه لك فريق ماستري.">
            <input
              id="page-video"
              className="ma-input"
              dir="ltr"
              maxLength={100}
              value={state.meta.intro_video_id ?? ""}
              onChange={(event) => setMeta({ intro_video_id: event.target.value.trim() || null })}
            />
          </Field>
        </div>
      </StudioFrame>
    </StudioContext.Provider>
  );
}
