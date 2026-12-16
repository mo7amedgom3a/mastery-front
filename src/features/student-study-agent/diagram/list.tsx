import { BidiText } from "@/components/content/bidi";
import type { StudyArtifactDetail, StudyDiagramNode } from "@/lib/api/study";
import { cn } from "@/lib/cn";
import { formatNumber } from "@/lib/format";

import { childrenOf, isMap } from "./model";

/** The same content as text: easier on a small screen, and the version for screen readers. */
export function DiagramList({ item, selected, onSelect }: { item: StudyArtifactDetail; selected: string | null; onSelect: (id: string) => void }) {
  return (
    <div dir={item.language === "en" ? "ltr" : "rtl"} className="absolute inset-0 overflow-y-auto overscroll-contain p-4 pb-24 md:p-5">
      {isMap(item) ? (
        <Branches nodes={item.nodes.filter((node) => !node.parent)} children_={childrenOf(item.nodes)} selected={selected} onSelect={onSelect} />
      ) : (
        <Steps item={item} selected={selected} onSelect={onSelect} />
      )}
    </div>
  );
}

function Entry({ node, selected, onSelect }: { node: StudyDiagramNode; selected: boolean; onSelect: (id: string) => void }) {
  return (
    <button
      type="button"
      data-node={node.id}
      onClick={() => onSelect(node.id)}
      className={cn(
        "flex min-h-11 w-full cursor-pointer flex-col justify-center rounded-ctl border-0 px-3 py-2 text-start font-[inherit] text-fg hover:bg-(--fill-soft)",
        selected ? "bg-(--fill-soft)" : "bg-transparent",
      )}
    >
      <BidiText text={node.label} className={cn("leading-7", node.level === 0 ? "text-lg font-bold" : node.level === 1 ? "text-base font-bold" : "text-sm font-semibold")} />
      {node.note ? <BidiText text={node.note} className="text-sm leading-7 text-fg-muted" /> : null}
    </button>
  );
}

function Branches({
  nodes,
  children_,
  selected,
  onSelect,
}: {
  nodes: readonly StudyDiagramNode[];
  children_: ReadonlyMap<string, StudyDiagramNode[]>;
  selected: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <ul className="m-0 flex list-none flex-col gap-1 p-0">
      {nodes.map((node) => {
        const below = children_.get(node.id);
        return (
          <li key={node.id}>
            <Entry node={node} selected={selected === node.id} onSelect={onSelect} />
            {below ? (
              <div className={node.level === 0 ? "pt-2" : "ms-4 border-s border-line ps-2"}>
                <Branches nodes={below} children_={children_} selected={selected} onSelect={onSelect} />
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

function Steps({ item, selected, onSelect }: { item: StudyArtifactDetail; selected: string | null; onSelect: (id: string) => void }) {
  const number = new Map(item.nodes.map((node, index) => [node.id, index + 1]));
  return (
    <ol className="m-0 flex list-none flex-col gap-2 p-0">
      {item.nodes.map((node, index) => {
        const next = item.edges.filter((edge) => edge.source === node.id);
        // "Then step 4" is worth saying only when it is not simply the next one, or depends on the answer.
        const branching = next.length > 1 || next.some((edge) => edge.label || number.get(edge.target) !== index + 2);
        return (
          <li key={node.id} className="flex gap-2">
            <span className="mt-2.5 grid size-6 shrink-0 place-items-center rounded-full bg-(--fill-soft) text-xs font-bold tabular-nums">{formatNumber(index + 1)}</span>
            <div className="min-w-0 flex-1">
              <Entry node={node} selected={selected === node.id} onSelect={onSelect} />
              {branching ? (
                <ul className="m-0 flex list-none flex-col gap-0.5 px-3 pb-1 text-sm leading-6 text-fg">
                  {next.map((edge) => (
                    <li key={edge.id}>
                      {edge.label ? (
                        <>
                          <BidiText text={edge.label} className="font-bold text-fg" />
                          {": "}
                        </>
                      ) : null}
                      {item.language === "en" ? "go to step " : "انتقل إلى الخطوة "}
                      {formatNumber(number.get(edge.target)!)}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
