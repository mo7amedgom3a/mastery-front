import { BookText, GraduationCap, History, Layers, ListChecks, LoaderCircle, Network, NotepadText, Workflow, type LucideIcon } from "lucide-react";

import { cn } from "@/lib/cn";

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

export function ArtifactIcon({ kind, making = false, small = false }: { kind: string; making?: boolean; small?: boolean }) {
  const Icon = making ? LoaderCircle : (ICONS[kind] ?? Network);
  return <Icon aria-hidden="true" className={cn(small ? "size-3.5" : "size-5", "shrink-0", making ? "animate-spin text-fg-muted" : "text-coral")} />;
}
