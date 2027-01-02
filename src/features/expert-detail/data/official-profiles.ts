/**
 * Curated search identity for experts with an official website: what the catalog has no field for.
 * The page text itself (title line, short bio, page body, tags) stays in the admin.
 */
export type OfficialProfile = {
  /** Name shown on the profile page. The URL keeps using the catalog name, so the page address never changes. */
  displayName: string;
  alternateNames: string[];
  /** Full `<title>`, used as is (no site-name suffix). */
  metaTitle: string;
  metaDescription: string;
  /** `@id` of the Person entity on their own website, so search engines read both pages as one person. */
  personId: string;
  /** Official website and the accounts it links to. */
  sameAs: string[];
};

const officialProfiles: Record<string, OfficialProfile> = {
  "3": {
    displayName: "د. سهل مهدي",
    alternateNames: ["سهل مهدي", "Sahel Mahdi"],
    metaTitle: "د. سهل مهدي | مدرب وخبير التسويق الإلكتروني والذكاء الاصطناعي – ماستري أكاديمي",
    metaDescription:
      "تعرّف على د. سهل مهدي، مدرب ومستشار التسويق الإلكتروني والذكاء الاصطناعي، حاصل على الدكتوراه في التسويق الإلكتروني، ودرّب أكثر من 30 ألف متدرب حول العالم.",
    personId: "https://sahelmahdi.com/about#person",
    sameAs: [
      "https://sahelmahdi.com/",
      "https://www.instagram.com/sahelmahdi",
      "https://www.youtube.com/c/sahelmahdi",
      "https://x.com/Sahelmahdi",
      "https://www.snapchat.com/@sahelmahdi",
    ],
  },
};

export function officialProfileByKey(key: string): OfficialProfile | null {
  return officialProfiles[key] ?? null;
}
