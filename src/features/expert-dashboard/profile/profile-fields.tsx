"use client";

import { describedBy, Field } from "@/features/auth/components/field";

import { ImagePicker } from "../components/image-picker";

export type ProfileDraft = {
  display_name: string | null;
  headline: string | null;
  avatar_url: string | null;
  cover_url: string | null;
  specialized: string | null;
  scoped_experience: string | null;
  languages: string | null;
  city: string | null;
  educational_level: string | null;
  years_of_experience: string | null;
  facebook_url: string | null;
  instagram_url: string | null;
  youtube_url: string | null;
};

export const EMPTY_PROFILE: ProfileDraft = {
  display_name: null, headline: null, avatar_url: null, cover_url: null, specialized: null, scoped_experience: null,
  languages: null, city: null, educational_level: null, years_of_experience: null, facebook_url: null,
  instagram_url: null, youtube_url: null,
};

type TextField = { key: keyof ProfileDraft; label: string; hint?: string; multiline?: boolean; max: number; ltr?: boolean };

const ABOUT: TextField[] = [
  { key: "display_name", label: "الاسم المعروض", max: 300 },
  { key: "headline", label: "النبذة المختصرة", hint: "سطر يظهر تحت اسمك في البطاقات وصفحتك.", max: 300 },
  { key: "specialized", label: "التخصص", max: 500 },
  { key: "scoped_experience", label: "مجالات الخبرة", hint: "مثل: المبيعات الاستشارية، التفاوض، إدارة فرق المبيعات.", multiline: true, max: 500 },
  { key: "years_of_experience", label: "سنوات الخبرة", max: 100 },
  { key: "educational_level", label: "المؤهل العلمي", max: 300 },
  { key: "languages", label: "اللغات", hint: "مثل: العربية، الإنجليزية", max: 300 },
  { key: "city", label: "المدينة", max: 200 },
];

const SOCIAL: TextField[] = [
  { key: "facebook_url", label: "فيسبوك", max: 1000, ltr: true },
  { key: "instagram_url", label: "إنستغرام", max: 1000, ltr: true },
  { key: "youtube_url", label: "يوتيوب", max: 1000, ltr: true },
];

export function normalizeProfile(value: Record<string, unknown> | null | undefined): ProfileDraft {
  const out = { ...EMPTY_PROFILE };
  for (const key of Object.keys(EMPTY_PROFILE) as (keyof ProfileDraft)[]) {
    const raw = value?.[key];
    out[key] = typeof raw === "string" && raw.trim() ? raw : raw == null ? null : String(raw);
  }
  return out;
}

function urlError(value: string | null): string | undefined {
  if (!value) return undefined;
  return /^https:\/\/\S+$/.test(value) ? undefined : "اكتب رابطًا يبدأ بـ https://";
}

export type ProfileErrors = Partial<Record<keyof ProfileDraft, string>>;

/** What blocks saving the profile: no name, or a social link that is not https. */
export function profileErrors(form: ProfileDraft): ProfileErrors {
  return {
    display_name: form.display_name?.trim() ? undefined : "الاسم مطلوب",
    facebook_url: urlError(form.facebook_url),
    instagram_url: urlError(form.instagram_url),
    youtube_url: urlError(form.youtube_url),
  };
}

/** The profile's fields: photos, about and social links. */
export function ProfileFields({
  form,
  set,
  errors,
}: {
  form: ProfileDraft;
  set: (key: keyof ProfileDraft, value: string | null) => void;
  errors: ProfileErrors;
}) {
  const control = (field: TextField) => {
    const id = `profile-${field.key}`;
    const value = form[field.key] ?? "";
    const props = {
      id,
      value,
      maxLength: field.max,
      dir: field.ltr ? ("ltr" as const) : undefined,
      className: "ma-input",
      onChange: (event: { target: { value: string } }) => set(field.key, event.target.value || null),
      ...describedBy(id, errors[field.key], field.hint),
    };
    return (
      <Field key={field.key} id={id} label={field.label} hint={field.hint} error={errors[field.key]} required={field.key === "display_name"}>
        {field.multiline ? <textarea rows={3} {...props} /> : <input type={field.ltr ? "url" : "text"} {...props} />}
      </Field>
    );
  };

  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="profile-images" className="flex flex-col gap-4 rounded-panel border border-line bg-surface p-5">
        <h2 id="profile-images" className="m-0 text-lg font-bold">الصور</h2>
        <ImagePicker label="الصورة الشخصية" shape="avatar" value={form.avatar_url} onChange={(url) => set("avatar_url", url)} hint="صورة مربعة واضحة للوجه، 400×400 على الأقل." />
        <ImagePicker label="صورة الغلاف" shape="cover" value={form.cover_url} onChange={(url) => set("cover_url", url)} hint="تظهر أعلى صفحتك؛ يُفضّل 1500×500." />
      </section>
      <section aria-labelledby="profile-about" className="flex flex-col gap-4 rounded-panel border border-line bg-surface p-5">
        <h2 id="profile-about" className="m-0 text-lg font-bold">عنك</h2>
        {ABOUT.map(control)}
      </section>
      <section aria-labelledby="profile-social" className="flex flex-col gap-4 rounded-panel border border-line bg-surface p-5">
        <h2 id="profile-social" className="m-0 text-lg font-bold">روابط التواصل</h2>
        {SOCIAL.map(control)}
      </section>
    </div>
  );
}

/** The card visitors see (cover, photo, name, headline), from the draft. */
export function ProfileCard({ form }: { form: ProfileDraft }) {
  return (
    <div className="overflow-hidden rounded-panel border border-line bg-surface">
      <div className="aspect-[3/1] bg-surface-alt">
        {form.cover_url ? (
          // eslint-disable-next-line @next/next/no-img-element -- draft preview
          <img src={form.cover_url} alt="" className="h-full w-full object-cover" />
        ) : null}
      </div>
      <div className="-mt-10 flex flex-col items-center gap-2 p-4 text-center">
        <div className="size-20 overflow-hidden rounded-full border-4 border-surface bg-surface-alt">
          {form.avatar_url ? (
            // eslint-disable-next-line @next/next/no-img-element -- draft preview
            <img src={form.avatar_url} alt="" className="h-full w-full object-cover" />
          ) : null}
        </div>
        <p className="m-0 text-lg font-bold"><bdi>{form.display_name || "اسمك"}</bdi></p>
        {form.headline ? <p className="m-0 text-sm text-fg-muted"><bdi>{form.headline}</bdi></p> : null}
        {form.specialized ? <p className="m-0 text-xs text-fg-muted"><bdi>{form.specialized}</bdi></p> : null}
      </div>
    </div>
  );
}
