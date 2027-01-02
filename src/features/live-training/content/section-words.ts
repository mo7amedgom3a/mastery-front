/** The outlined word at the left edge of each live-page section, by section id. An id not listed gets none. */
const SECTION_WORDS: Record<string, string> = {
  film: "THE FILM",
  about: "THE STORY",
  market: "THE MARKET",
  objectives: "OUTCOMES",
  challenges: "CHALLENGES",
  journey: "THE JOURNEY",
  curriculum: "THE AGENDA",
  method: "THE METHOD",
  instructor: "THE EXPERTS",
  audience: "FOR YOU",
  bonuses: "BONUSES",
  certificate: "CERTIFIED",
  offer: "BOOK NOW",
  recordings: "ON DEMAND",
  faq: "QUESTIONS",
  register: "CONTACT US",
};

export const sectionWord = (id: string): string | null => (Object.hasOwn(SECTION_WORDS, id) ? SECTION_WORDS[id] : null);
