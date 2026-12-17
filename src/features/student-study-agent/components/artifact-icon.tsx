import { BookText, GraduationCap, History, Layers, ListChecks, LoaderCircle, Network, NotepadText, Workflow, type LucideIcon } from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  mind_map: Network,
  flowchart: Workflow,
  quiz: ListChecks,
  exam: GraduationCap,
  flashcards: Layers,
  study_guide: BookText,
  briefing: NotepadText,
  timeline: History,
};

export function ArtifactIcon({ kind, making = false }: { kind: string; making?: boolean }) {
  const Icon = making ? LoaderCircle : (ICONS[kind] ?? Network);
  return <Icon aria-hidden="true" className={making ? "size-5 shrink-0 animate-spin text-fg-muted" : "size-5 shrink-0 text-fg-muted"} />;
}
