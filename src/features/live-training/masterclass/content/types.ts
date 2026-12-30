/**
 * Hand-written page content for a live diploma drawn with the masterclass layout (`marketing.layout =
 * "masterclass"`). The README (admin studio) keeps the shared sections; these are the custom-coded
 * ones: the intro film, the outcomes before/after, the journey roadmap, the day-by-day agenda, the bonus
 * stack and the offer.
 */

/** One phase colour of the programme; each carries a single meaning (who leads that phase). */
export type PhaseTone = "coral" | "sky" | "yellow" | "ink";

export type JourneyPhase = {
  id: string;
  kind: "join" | "week" | "bootcamp" | "crown";
  title: string;
  text: string;
  /** "4 – 8 أبريل 2027"; omitted for the join step. */
  dates?: string;
  tone: PhaseTone;
  /** The support the learner gets on the way out of this phase («توجيه»، «متابعة» …). */
  support: string;
};

export type AgendaDay = { title: string; titleEn?: string; points: string[]; /** Week 3 hot-seat line. */ bonus?: string };

export type AgendaInterlude = {
  label: string;
  labelEn: string;
  title: string;
  dates: string;
  lead: string;
  points: string[];
  /** A closing note under the list. */
  note?: string;
};

export type AgendaWeek = {
  id: string;
  label: string;
  title: string;
  trainer: string;
  dates: string;
  time: string;
  tone: PhaseTone;
  lead: string;
  days: AgendaDay[];
  /** The applied gap after this week. */
  interlude?: AgendaInterlude;
  /** Extra list under the days (week 3: what gets reviewed). */
  review?: { title: string; items: string[] };
};

export type Pillar = { title: string; text: string };

export type Bonus = { icon: "award" | "globe" | "badge" | "gift" | "platform" | "sparkles" | "users"; title: string; text: string };

/** One «ماذا ستحقق» pillar as a before/after claim; matched to the README `:::training` group by title. */
export type OutcomePillar = {
  /** The README group title («صناعة القيمة»). */
  title: string;
  icon: "spark" | "megaphone" | "chart";
  /** The usual way, struck through. */
  old: string;
  /** The Training Star way, underlined. */
  next: string;
  /** Who leads it, shown on the scene's root chip. */
  by: string;
};

export type MasterclassContent = {
  /** Hero lines from the brochure cover. */
  hero: {
    kicker: string;
    wordmark: [string, string];
    promise: string;
    /** Under the time: «15 جلسة مباشرة · 52 ساعة تدريب». */
    sessionsNote: string;
    accreditation: { lead: string; items: string[] };
    /** `tone` is the trainer's colour everywhere on the page (their week, their expert card). */
    trainers: { name: string; role: string; tone: PhaseTone; /** Portrait under `public/`. */ photo: string }[];
  };
  /** The intro film block under the hero (the trailer is the diploma's YouTube id). */
  film: { kicker: string; title: string };
  /** «ماذا ستحقق من البرنامج؟» as an animated before/after per pillar. */
  outcomes: { oldTag: string; nextTag: string; pillars: OutcomePillar[] };
  journey: { title: string; lead: string; phases: JourneyPhase[] };
  agenda: { title: string; lead: string; weeks: AgendaWeek[] };
  method: { title: string; lead: string; pillars: Pillar[] };
  bonuses: { title: string; lead: string; items: Bonus[]; closing: string };
  offer: {
    title: string;
    facts: { label: string; value: string }[];
    includes: string[];
    scarcity: { title: string; text: string; push: string };
  };
};
