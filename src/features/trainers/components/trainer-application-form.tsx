"use client";

// clsx, not cn(): no class conflicts to merge here, and it keeps tailwind-merge out of the client bundle.
import { clsx as cn } from "clsx";
import { useActionState, useEffect, useId, useRef, useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { PhoneInputField } from "@/components/ui/phone-input-field";
import { QueryProvider } from "@/components/providers/query-provider";
import { describedBy, Field, FormError } from "@/features/auth/components/field";
import type { CatalogCategoriesResponse, OnboardingSkill } from "@/lib/api/catalog";

import {
  submitTrainerApplication,
  type TrainerApplicationState,
  type TrainerCheckField,
  type TrainerTextField,
} from "../actions/submit-trainer-application";
import { trainerFormCopy as copy, trainerFormOptions as options } from "../content/copy";
import { uploadTrainerAttachment } from "../api/upload-attachment";
import { TrainerCountryCityFields } from "./trainer-country-city-fields";

const initialState: TrainerApplicationState = { status: "idle" };

/** Required fields per step, checked before «التالي» so nobody reaches the end with an empty first step. */
const STEP_REQUIRED: Record<number, readonly (readonly [string, string])[]> = {
  0: [["title", "اختر اللقب"], ["name", "اكتب اسمك الكامل"], ["email", "اكتب بريداً إلكترونياً صحيحاً"], ["mobile", "اكتب رقم الجوال"],
    ["nationality", "اكتب الجنسية"], ["birthdate", "اختر تاريخ الميلاد"], ["country", "اختر دولة الإقامة"], ["city", "اكتب المدينة"]],
  1: [["educationalLevel", "اختر المؤهل العلمي"], ["major", "اكتب التخصص الأكاديمي"], ["totalYearsOfExperience", "اختر سنوات الخبرة"],
    ["scopedExperience", "اختر قطاع الخبرة"], ["languages", "اختر لغة تدريب واحدة على الأقل"]],
  2: [["specialized", "اختر مجال التخصص"], ["programs", "اكتب عنوان البرنامج المقترح"], ["personalProgram", "صف برنامجك في 20 حرفاً على الأقل"]],
};

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="m-0 flex flex-col gap-5 border-0 border-t border-line p-0 pt-6">
      <legend className="float-start mb-5 w-full p-0 text-lg font-bold">{title}</legend>
      {children}
    </fieldset>
  );
}

/** Works without JS (native form post to the Server Action); enhances to inline errors with JS. */
export function TrainerApplicationForm({ specialities, categories, skills }: { specialities: readonly string[]; categories: CatalogCategoriesResponse; skills: OnboardingSkill[] }) {
  const [state, formAction, pending] = useActionState(submitTrainerApplication, initialState);
  const baseId = useId();
  const [cvId, setCvId] = useState("");
  const [portfolioIds, setPortfolioIds] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [step, setStep] = useState(0);
  const [stepErrors, setStepErrors] = useState<Record<string, string>>({});
  const formRef = useRef<HTMLFormElement>(null);
  const [trainerCountry, setTrainerCountry] = useState(state.status !== "success" && state.status !== "exists" ? state.values?.text["country"] ?? "" : "");
  const stepNames = [copy.sections.personal, copy.sections.experience, copy.sections.program, copy.sections.presence, copy.sections.options];
  useEffect(() => {
    if (state.status !== "invalid") return;
    const names = Object.keys(state.fieldErrors);
    const personal = ["title", "name", "email", "mobile", "nationality", "birthdate", "country", "city"];
    const experience = ["educationalLevel", "major", "totalYearsOfExperience", "scopedExperience", "languages"];
    const program = ["specialized", "programs", "personalProgram", "additionalServices", "categoryIds", "skillIds"];
    const presence = ["youtubechannel", "instagramprofile", "facebookpage"];
    setStep(names.some((name) => personal.includes(name)) ? 0 : names.some((name) => experience.includes(name)) ? 1 :
      names.some((name) => program.includes(name)) ? 2 : names.some((name) => presence.includes(name)) ? 3 : 4);
  }, [state]);

  if (state.status === "exists") {
    // BUG-004: one application per email until it is declined.
    const approved = state.application === "approved";
    return (
      <div className={approved ? "ma-alert ma-alert--success" : "ma-alert ma-alert--info"} role="status">
        <div>
          <p className="ma-alert__title">{approved ? "طلبك مقبول بالفعل" : "طلبك قيد المراجعة"}</p>
          <p className="ma-alert__text">
            {approved
              ? "سبق قبول طلب انضمامك كمدرب بهذا البريد، ولا حاجة لتقديم طلب جديد. سيتواصل معك فريقنا لاستكمال ملفك."
              : "لديك طلب انضمام سابق بهذا البريد ما زال قيد المراجعة، وسنتواصل معك فور البتّ فيه."}
          </p>
        </div>
      </div>
    );
  }

  if (state.status === "success") {
    return (
      <div className="ma-alert ma-alert--success" role="status">
        <p className="ma-alert__text">
          <strong>{copy.success.title}.</strong> {copy.success.body}
        </p>
      </div>
    );
  }

  const values = state.values;
  const errors: Record<string, string | undefined> = { ...(state.status === "invalid" ? state.fieldErrors : {}), ...stepErrors };
  const idOf = (name: string) => `${baseId}-${name}`;
  const goNext = () => {
    const form = formRef.current;
    if (!form) return;
    const data = new FormData(form);
    const found: Record<string, string> = {};
    for (const [name, message] of STEP_REQUIRED[step] ?? []) {
      const value = data.getAll(name).map(String).join("").trim();
      const invalid = !value || (name === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) || (name === "personalProgram" && value.length < 20);
      if (invalid) found[name] = message;
    }
    setStepErrors(found);
    const first = Object.keys(found)[0];
    if (first) {
      document.getElementById(idOf(first))?.focus();
      return;
    }
    setStep(step + 1);
  };
  /** Shared control attributes; values are echoed back so a failed submit keeps what was typed. */
  const control = (name: TrainerTextField, required = true) => ({
    id: idOf(name),
    name,
    ...describedBy(idOf(name), errors[name]),
    defaultValue: values?.text[name] ?? "",
    required,
  });
  const select = (name: TrainerTextField, items: readonly string[]) => (
    // Re-keyed on the echoed value so the uncontrolled select picks up its new default.
    <select key={values?.text[name] ?? ""} {...control(name)} className="ma-select">
      <option value="" disabled>
        اختر
      </option>
      {items.map((item) => (
        <option key={item} value={item}>
          {item}
        </option>
      ))}
    </select>
  );
  const check = (name: TrainerCheckField, label: ReactNode) => (
    <label className="ma-check">
      <input type="checkbox" name={name} defaultChecked={values?.checks[name] ?? false} />
      <span>{label}</span>
    </label>
  );
  const specialityOptions = [...new Set([...specialities, options.otherSpeciality])];

  return (
    <QueryProvider>
      <form ref={formRef} action={formAction} className="flex flex-col gap-8" noValidate>
      <nav aria-label="خطوات طلب المدرب" className="flex flex-wrap gap-2 border-b border-line pb-4">
        {stepNames.map((name, index) => <button key={name} type="button" onClick={() => setStep(index)}
          aria-current={step === index ? "step" : undefined}
          className={cn("ma-btn ma-btn--sm", step === index ? "ma-btn--soft" : "ma-btn--ghost")}>{index + 1}. {name}</button>)}
      </nav>
      <p className="ma-help m-0">الخطوة {step + 1} من {stepNames.length} · {stepNames[step]}</p>
      <div hidden={step !== 0}>
      <Group title={copy.sections.personal}>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field id={idOf("title")} label="اللقب" required error={errors.title}>
            {select("title", options.titles)}
          </Field>
          <Field id={idOf("name")} label="الاسم الكامل" required error={errors.name}>
            <input {...control("name")} className="ma-input" autoComplete="name" />
          </Field>
          <Field id={idOf("email")} label="البريد الإلكتروني" required error={errors.email}>
            <input {...control("email")} type="email" dir="ltr" className="ma-input" autoComplete="email" />
          </Field>
          <PhoneInputField
            id={idOf("mobile")}
            name="mobile"
            label="رقم الجوال"
            countryCode={trainerCountry}
            defaultValue={values?.text["mobile"] ?? ""}
            error={errors.mobile}
            required
          />
          <Field id={idOf("nationality")} label="الجنسية" required error={errors.nationality}>
            <input {...control("nationality")} className="ma-input" />
          </Field>
          <Field id={idOf("birthdate")} label="تاريخ الميلاد" required error={errors.birthdate}>
            <input {...control("birthdate")} type="date" dir="ltr" className="ma-input text-end" autoComplete="bday" />
          </Field>
          <TrainerCountryCityFields
            baseId={baseId}
            defaultCountry={values?.text["country"] ?? ""}
            defaultCity={values?.text["city"] ?? ""}
            countryError={errors.country}
            cityError={errors.city}
            onCountryChange={(name, code) => setTrainerCountry(code || name)}
          />
        </div>
      </Group>
      </div>

      <div hidden={step !== 1}>
      <Group title={copy.sections.experience}>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field id={idOf("educationalLevel")} label="المؤهل العلمي" required error={errors.educationalLevel}>
            {select("educationalLevel", options.educationalLevels)}
          </Field>
          <Field id={idOf("major")} label="التخصص الأكاديمي" required error={errors.major}>
            <input {...control("major")} className="ma-input" />
          </Field>
          <Field id={idOf("totalYearsOfExperience")} label="سنوات الخبرة" required error={errors.totalYearsOfExperience}>
            {select("totalYearsOfExperience", options.experienceYears)}
          </Field>
          <Field id={idOf("scopedExperience")} label="قطاع الخبرة" required error={errors.scopedExperience}>
            {select("scopedExperience", options.sectors)}
          </Field>
        </div>
        <div className={cn("ma-field", errors.languages && "is-error")} role="group" aria-labelledby={idOf("languages")}>
          <span id={idOf("languages")} className="ma-label">
            لغات التدريب <span className="ms-1 text-pink" aria-label="مطلوب">*</span>
          </span>
          <div className="flex flex-wrap gap-x-6 gap-y-3">
            {options.languages.map((language) => (
              <label key={language} className="ma-check">
                <input
                  type="checkbox"
                  name="languages"
                  value={language}
                  defaultChecked={values ? values.languages.includes(language) : language === options.languages[0]}
                />
                <span>{language}</span>
              </label>
            ))}
          </div>
          {errors.languages ? <p className="ma-help m-0">{errors.languages}</p> : null}
        </div>
      </Group>
      </div>

      <div hidden={step !== 2}>
      <Group title={copy.sections.program}>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field id={idOf("specialized")} label="مجال التخصص" required error={errors.specialized}>
            {select("specialized", specialityOptions)}
          </Field>
          <Field id={idOf("programs")} label="عنوان البرنامج المقترح" required error={errors.programs}>
            <input {...control("programs")} className="ma-input" />
          </Field>
        </div>
        <div className="grid gap-5">
          <fieldset className="m-0 border-0 p-0">
            <legend className="mb-3 font-bold">مجالات التدريب</legend>
            <div className="flex flex-wrap gap-3">{categories.map((category) => (
              <label key={category.category_id} className="ma-check"><input type="checkbox" name="categoryIds" value={category.category_id}
                defaultChecked={values?.categoryIds.includes(category.category_id)} />{category.name ?? category.slug}</label>
            ))}</div>
            {errors.categoryIds ? <p className="ma-help">{errors.categoryIds}</p> : null}
          </fieldset>
          <fieldset className="m-0 border-0 p-0">
            <legend className="mb-3 font-bold">المهارات التي يمكنك تعليمها</legend>
            <div className="flex flex-wrap gap-3">{skills.map((skill) => (
              <label key={skill.skill_id} className="ma-check"><input type="checkbox" name="skillIds" value={skill.skill_id}
                defaultChecked={values?.skillIds.includes(skill.skill_id)} />{skill.name}</label>
            ))}</div>
            {errors.skillIds ? <p className="ma-help">{errors.skillIds}</p> : null}
          </fieldset>
        </div>
        <Field
          id={idOf("personalProgram")}
          label="نبذة عن البرنامج"
          required error={errors.personalProgram}
          hint="الفئة المستهدفة، المحاور الرئيسية، وما سيكتسبه المتعلّم."
        >
          <textarea
            {...control("personalProgram")}
            {...describedBy(idOf("personalProgram"), errors.personalProgram, "hint")}
            rows={5}
            className="ma-input"
          />
        </Field>
        <Field id={idOf("additionalServices")} label="خدمات إضافية تقدّمها (اختياري)" error={errors.additionalServices}>
          <textarea {...control("additionalServices", false)} rows={3} className="ma-input" />
        </Field>
      </Group>
      </div>

      <div hidden={step !== 3}>
      <Group title={copy.sections.presence}>
        <p className="m-0 text-fg-muted">هذه المعلومات اختيارية. حدّد المنصات التي لديك حضور عليها، وأضف الرابط إن وُجد.</p>
        <div className="grid gap-5 sm:grid-cols-3">
          {(
            [
              ["youtube", "يوتيوب", "youtubechannel"],
              ["instagram", "إنستغرام", "instagramprofile"],
              ["facebook", "فيسبوك", "facebookpage"],
            ] as const
          ).map(([name, label, linkField]) => (
            <div key={name} className="flex flex-col gap-3">
              {check(name, `لدي حساب على ${label}`)}
              <Field id={idOf(linkField)} label={`رابط ${label} (اختياري)`} error={errors[linkField]}>
                <input {...control(linkField, false)} type="url" dir="ltr" className="ma-input" placeholder="https://" />
              </Field>
            </div>
          ))}
        </div>
      </Group>
      </div>

      <div hidden={step !== 4}>
      <Group title={copy.sections.options}>
        <p className="m-0 text-fg-muted">أضف رابط السيرة الذاتية أو ارفع ملفاً، ثم أرفق نماذج من أعمالك إن توفرت.</p>
        <Field id={idOf("cvFile")} label="ملف السيرة الذاتية (PDF أو Word)">
          <input id={idOf("cvFile")} type="file" accept=".pdf,.doc,.docx" className="ma-input"
            onChange={async (event) => {
              const file = event.currentTarget.files?.[0];
              if (!file) return;
              setUploading(true); setUploadError("");
              try { setCvId(await uploadTrainerAttachment(file, "cv")); }
              catch (error) { setUploadError(error instanceof Error ? error.message : "تعذّر رفع الملف"); }
              finally { setUploading(false); }
            }} />
        </Field>
        <input type="hidden" name="cvAttachmentId" value={cvId || values?.cvAttachmentId || ""} />
        {cvId || values?.cvAttachmentId ? <p className="ma-help">تم رفع السيرة الذاتية.</p> : null}
        <Field
          id={idOf("cvUrl")}
          label="رابط السيرة الذاتية (اختياري)"
          error={errors.cvUrl}
          hint="رابط Google Drive أو LinkedIn أو أي رابط عام لسيرتك الذاتية."
        >
          <input
            {...control("cvUrl", false)}
            {...describedBy(idOf("cvUrl"), errors.cvUrl, "hint")}
            type="url"
            dir="ltr"
            className="ma-input"
            placeholder="https://"
          />
        </Field>
        <Field id={idOf("portfolioFiles")} label="صور أو ملفات داعمة (حتى 5)">
          <input id={idOf("portfolioFiles")} type="file" multiple accept=".png,.jpg,.jpeg,.webp,.pdf,.doc,.docx" className="ma-input"
            onChange={async (event) => {
              const files = Array.from(event.currentTarget.files ?? []);
              if (files.length + portfolioIds.length > 5) { setUploadError("يمكن رفع خمسة ملفات داعمة فقط."); return; }
              setUploading(true); setUploadError("");
              try {
                const ids = await Promise.all(files.map((file) => uploadTrainerAttachment(file, "portfolio")));
                setPortfolioIds((current) => [...current, ...ids]);
              } catch (error) { setUploadError(error instanceof Error ? error.message : "تعذّر رفع الملف"); }
              finally { setUploading(false); }
            }} />
        </Field>
        {[...new Set([...(values?.portfolioAttachmentIds ?? []), ...portfolioIds])].map((id) =>
          <input key={id} type="hidden" name="portfolioAttachmentIds" value={id} />)}
        {portfolioIds.length ? <p className="ma-help">تم رفع {portfolioIds.length} ملف داعم.</p> : null}
        {check("recorded", "سبق لي تسجيل دورات تدريبية مصوّرة")}
        <div className="flex flex-col gap-2">
          {check("consultancy", "أرغب في تقديم الاستشارات أيضاً")}
          <p className="ma-help m-0 ps-8">نعرض ملفك كمستشار على المنصة ويحجز معك العملاء جلسات استشارية مدفوعة.</p>
        </div>
      </Group>
      </div>

      <div aria-live="polite">
        {categories.length === 0 || skills.length === 0 ? <p className="ma-alert ma-alert--danger" role="alert">تعذّر تحميل المجالات والمهارات حالياً. حاول تحديث الصفحة.</p> : null}
        {uploadError ? <p className="ma-alert ma-alert--danger" role="alert">{uploadError}</p> : null}
        <FormError message={state.status === "error" ? state.message : null} />
        {state.status === "invalid" ? (
          <p className="ma-alert ma-alert--danger m-0" role="alert">
            <span className="ma-alert__text">راجع الحقول المظلّلة ثم أعد الإرسال.</span>
          </p>
        ) : null}
      </div>

      <div className="flex gap-3">
        {step > 0 ? <Button type="button" variant="secondary" size="lg" onClick={() => setStep(step - 1)}>السابق</Button> : null}
        {step < stepNames.length - 1 ? <Button type="button" variant="primary" size="lg" onClick={goNext}>التالي</Button>
          : <Button type="submit" variant="primary" size="lg" block disabled={pending || uploading || categories.length === 0 || skills.length === 0} aria-disabled={pending || uploading || categories.length === 0 || skills.length === 0} className={cn(pending && "is-loading")}>{copy.submit}</Button>}
      </div>
    </form>
    </QueryProvider>
  );
}
