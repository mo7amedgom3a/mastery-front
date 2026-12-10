"use client";

import { useQuery } from "@tanstack/react-query";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";

import { AppLink } from "@/components/ui/app-link";
import { Skeleton } from "@/components/ui/skeleton";
import { routes } from "@/config/routes";
import { describedBy, Field } from "@/features/auth/components/field";
import { ImagePicker } from "@/features/expert-dashboard/components/image-picker";
import { useCopilotContext } from "@/features/expert-dashboard/copilot/copilot-launcher";
import { useExpertCopilot } from "@/features/expert-dashboard/copilot/store";
import { useExpert } from "@/features/expert-dashboard/model/session";
import { expertWorkspaceQueries } from "@/lib/api/expert-workspace";

import { BlogEditor } from "./blog/blog-editor";
import { BlogEditorContext } from "./blog/blog-context";
import { documentProblem, emptyMeta, toDocument } from "./blog/document";
import type { BlogDocument, BlogDocumentMeta } from "./shared/api-types";
import { pickImage } from "./shared/pick-image";
import { previewOpenByDefault, StudioFrame } from "./shared/studio-frame";
import { StudioPreview } from "./shared/studio-preview";
import { useStudioDraft } from "./shared/use-studio-draft";
import { useStudioSource } from "./shared/use-studio-source";
import type { PreviewDevice } from "./preview/use-preview-channel";

type Json = Record<string, unknown>;

type BlogState = {
  meta: BlogDocumentMeta;
  blocks: unknown[];
  seoTitle: string;
  seoDescription: string;
  categoryIds: string[];
};

function stateOf(source: unknown): BlogState {
  const payload = (source ?? {}) as Json;
  const document = (payload.document ?? {}) as Partial<BlogDocument>;
  const meta = (document.meta ?? {}) as Partial<BlogDocumentMeta>;
  return {
    meta: {
      ...emptyMeta(),
      title: meta.title ?? "",
      summary: meta.summary ?? "",
      cover: meta.cover?.url ? { url: meta.cover.url, alt: meta.cover.alt ?? "" } : null,
      tags: Array.isArray(meta.tags) ? meta.tags : [],
    },
    blocks: Array.isArray(document.blocks) ? document.blocks : [],
    seoTitle: typeof payload.seo_title === "string" ? payload.seo_title : "",
    seoDescription: typeof payload.seo_description === "string" ? payload.seo_description : "",
    categoryIds: Array.isArray(payload.category_ids) ? (payload.category_ids as string[]).map((id) => id.toLowerCase()) : [],
  };
}

function payloadOf(state: BlogState): Json {
  return {
    document: toDocument(state.meta, state.blocks),
    seo_title: state.seoTitle.trim() || null,
    seo_description: state.seoDescription.trim() || null,
    category_ids: state.categoryIds,
  };
}

function problemOf(state: BlogState): string | null {
  if (!state.meta.title.trim()) return "أضف عنوانًا للمقال في تبويب «التفاصيل».";
  return documentProblem(toDocument(state.meta, state.blocks));
}

const TABS = [
  { id: "editor", label: "المحرر" },
  { id: "details", label: "التفاصيل" },
];

/** The blog studio: a new post (no ids), a new post's draft (`draftId`) or a change to one of the expert's posts. */
export function BlogStudio({ postId, draftId }: { postId?: string; draftId?: string }) {
  const router = useRouter();
  const expert = useExpert();
  const isNew = !postId;
  const draft = useStudioDraft(
    { targetType: "blog_post", targetId: postId, changeId: draftId },
    { valid: (payload) => Boolean(((payload.document as Json)?.meta as Json)?.title) },
  );
  const categories = useQuery(expertWorkspaceQueries.categories());
  const posts = useQuery({ ...expertWorkspaceQueries.posts(), enabled: Boolean(postId) });
  const post = posts.data?.find((item) => item.post_id.toLowerCase() === postId?.toLowerCase());
  const ready = isNew && !draftId ? true : !draft.loading;
  const source = draft.active?.payload ?? draft.closed?.payload ?? draft.live;

  const [tab, setTab] = useState("editor");
  const [showPreview, setShowPreview] = useState(previewOpenByDefault);
  const [device, setDevice] = useState<PreviewDevice>("desktop");
  const studio = useStudioSource<BlogState>({
    ready,
    source,
    toState: stateOf,
    incoming: draft.incoming,
    unsaved: draft.state !== "saved",
    acceptIncoming: draft.acceptIncoming,
  });
  const state = studio.value;

  const requestId = draft.requestId;
  const copilot = useMemo(
    () => ({ page: "blog" as const, post_id: postId ?? null, draft_id: draftId ?? requestId ?? null }),
    [postId, draftId, requestId],
  );
  useCopilotContext(copilot);

  // A brand-new post gets its own address once its first draft exists (saved here or by the assistant).
  const [openedAt] = useState(() => Date.now());
  const aiNewDraft = useExpertCopilot((s) =>
    s.changedAt > openedAt ? s.lastChanged.find((item) => item.target_type === "blog_post" && !item.target_id) : undefined,
  );
  useEffect(() => {
    if (!isNew || draftId) return;
    const created = requestId ?? aiNewDraft?.change_request_id;
    if (created) router.replace(`${routes.expertStudioBlogNew}?draft=${created}` as Route, { scroll: false });
  }, [isNew, draftId, requestId, aiNewDraft, router]);

  const { change } = draft;
  const update = useCallback(
    (next: Partial<BlogState>) => {
      studio.setValue((current) => {
        if (!current) return current;
        const merged = { ...current, ...next };
        change(payloadOf(merged));
        return merged;
      });
    },
    [studio, change],
  );
  const setMeta = (next: Partial<BlogDocumentMeta>) => state && update({ meta: { ...state.meta, ...next } });
  const onBlocks = useCallback((blocks: unknown[]) => update({ blocks }), [update]);

  const document = useMemo(() => (state ? toDocument(state.meta, state.blocks) : null), [state]);
  const base = useMemo(() => {
    const chosen = (categories.data ?? []).filter((c) => state?.categoryIds.includes(c.category_id.toLowerCase()));
    return {
      post_id: postId ?? "preview",
      slug: post?.slug ?? "preview",
      published_at: post?.published_at ?? null,
      views_count: post?.views_count ?? 0,
      author: expert ? { key: expert.expert_key, name: expert.display_name, avatar_url: expert.avatar_url, bio: expert.headline } : null,
      categories: chosen.map((c) => ({ slug: c.slug, name: c.name })),
      tags: state?.meta.tags ?? [],
    };
  }, [categories.data, state, postId, post, expert]);
  const message = useMemo(() => (document ? { type: "render", kind: "blog-post", base, document } : null), [document, base]);
  const editorContext = useMemo(() => ({ postId: postId ?? "new", pickAsset: () => pickImage() }), [postId]);

  if (!ready || !state) {
    return <div className="flex flex-col gap-4 p-6"><Skeleton className="h-14" /><Skeleton className="h-[70dvh]" /></div>;
  }
  if (draft.error) {
    return <div className="ma-alert ma-alert--warning m-6" role="alert"><p className="ma-alert__text">تعذّر فتح المقال. حدّث الصفحة.</p></div>;
  }

  const problem = problemOf(state);
  const tagsText = state.meta.tags.join("، ");

  return (
    <BlogEditorContext.Provider value={editorContext}>
      <StudioFrame
        backHref={routes.expertBlog}
        backLabel="المدونة"
        title={state.meta.title}
        kind={isNew ? "مقال جديد" : "تعديل مقال"}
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
        onWithdraw={() => void draft.withdraw().then(() => isNew && router.push(routes.expertBlog))}
        withdrawing={draft.withdrawing}
        copilot={copilot}
        copilotSeed={isNew && !requestId ? "اكتب مسودة مقال عن: " : "حسّن هذا المقال: "}
        tabs={TABS}
        tab={tab}
        onTab={setTab}
        showPreview={showPreview}
        onTogglePreview={() => setShowPreview((value) => !value)}
        device={device}
        onDevice={setDevice}
        notices={post?.status === "published" ? (
          <p className="m-0 text-sm text-fg-muted">
            هذا المقال منشور. تعديلاتك مسودة لا تظهر للقراء حتى يعتمدها فريق ماستري.{" "}
            <AppLink href={routes.blogPost(post.slug)} target="_blank" rel="noopener" className="ma-link">عرض المنشور</AppLink>
          </p>
        ) : null}
        preview={<StudioPreview path="/preview/blog" message={message} device={device} title="معاينة المقال" />}
      >
        <div hidden={tab !== "editor"}>
          <div className="flex flex-col gap-2 px-4 pb-3">
            <input
              aria-label="عنوان المقال"
              className="w-full border-0 bg-transparent text-2xl font-bold outline-none placeholder:text-fg-muted"
              placeholder="عنوان المقال"
              maxLength={500}
              value={state.meta.title}
              onChange={(event) => setMeta({ title: event.target.value })}
            />
            <p className="ma-studio__hint" style={{ margin: 0 }}>
              اكتب / لإضافة عنوان أو قائمة أو صورة أو أحد بلوكات المدونة (بانر، أسئلة شائعة، أرقام، خلاصات…)، واسحب المقبض لإعادة الترتيب.
            </p>
          </div>
          <BlogEditor
            postId={postId ?? "new"}
            editorKey={studio.editorKey}
            initialBlocks={state.blocks}
            dir="rtl"
            onChange={onBlocks}
          />
        </div>
        <div hidden={tab !== "details"} className="grid gap-5 px-5">
          <Field id="blog-title" label="العنوان" required error={state.meta.title.trim() ? undefined : "العنوان مطلوب"}>
            <input id="blog-title" className="ma-input" maxLength={500} value={state.meta.title} onChange={(event) => setMeta({ title: event.target.value })} {...describedBy("blog-title")} />
          </Field>
          <Field id="blog-summary" label="الملخص" hint="فقرة قصيرة تظهر في بطاقة المقال وأعلاه.">
            <textarea id="blog-summary" className="ma-input" rows={3} maxLength={2000} value={state.meta.summary} onChange={(event) => setMeta({ summary: event.target.value })} {...describedBy("blog-summary", undefined, "hint")} />
          </Field>
          <ImagePicker
            label="صورة الغلاف"
            shape="cover"
            value={state.meta.cover?.url ?? null}
            onChange={(url) => setMeta({ cover: url ? { url, alt: state.meta.cover?.alt ?? "" } : null })}
          />
          {state.meta.cover ? (
            <Field id="blog-cover-alt" label="وصف الصورة" hint="لقارئات الشاشة ومحركات البحث.">
              <input id="blog-cover-alt" className="ma-input" maxLength={300} value={state.meta.cover.alt} onChange={(event) => setMeta({ cover: { url: state.meta.cover!.url, alt: event.target.value } })} />
            </Field>
          ) : null}
          <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
            <legend className="mb-1 text-sm font-semibold">التصنيفات</legend>
            <div className="flex flex-wrap gap-2">
              {(categories.data ?? []).map((category) => {
                const id = category.category_id.toLowerCase();
                const checked = state.categoryIds.includes(id);
                return (
                  <label key={id} className="flex items-center gap-2 rounded-full border border-line px-3 py-1 text-sm">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => update({ categoryIds: checked ? state.categoryIds.filter((item) => item !== id) : [...state.categoryIds, id].slice(0, 10) })}
                    />
                    {category.name}
                  </label>
                );
              })}
            </div>
          </fieldset>
          <Field id="blog-tags" label="الوسوم" hint="افصل بينها بفاصلة.">
            <input
              id="blog-tags"
              className="ma-input"
              defaultValue={tagsText}
              key={studio.editorKey}
              onChange={(event) => setMeta({ tags: event.target.value.split(/[،,]/).map((tag) => tag.trim()).filter(Boolean).slice(0, 12) })}
            />
          </Field>
          <Field id="blog-seo-title" label="عنوان البحث (SEO)" hint={`${state.seoTitle.length}/60 مقترح`}>
            <input id="blog-seo-title" className="ma-input" maxLength={300} value={state.seoTitle} onChange={(event) => update({ seoTitle: event.target.value })} />
          </Field>
          <Field id="blog-seo-desc" label="وصف البحث (SEO)" hint={`${state.seoDescription.length}/155 مقترح`}>
            <textarea id="blog-seo-desc" className="ma-input" rows={3} maxLength={500} value={state.seoDescription} onChange={(event) => update({ seoDescription: event.target.value })} />
          </Field>
        </div>
      </StudioFrame>
    </BlogEditorContext.Provider>
  );
}
