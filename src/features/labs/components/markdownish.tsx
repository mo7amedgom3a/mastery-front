import { cn } from "@/lib/cn";

/** Author text with light Markdown: paragraphs, line breaks, `**bold**` and "-" lists. Never HTML. */
export function Markdownish({ value, className }: { value: string; className?: string }) {
  const paragraphs = value.split(/\n{2,}/).filter((part) => part.trim());
  if (!paragraphs.length) return null;
  const inline = (line: string) => line.split(/\*\*(.+?)\*\*/g).map((chunk, index) => (index % 2 ? <strong key={index}>{chunk}</strong> : chunk));
  const BULLET = /^\s*[-*•]\s+/;
  return (
    <div className={cn("flex flex-col gap-3 text-sm leading-7", className)}>
      {paragraphs.flatMap((part, index) => {
        // Lines that start with "-" become one list; the lines around them stay a paragraph.
        const groups: { list: boolean; lines: string[] }[] = [];
        for (const line of part.split("\n").filter((candidate) => candidate.trim())) {
          const list = BULLET.test(line);
          const last = groups.at(-1);
          if (last && last.list === list) last.lines.push(line);
          else groups.push({ list, lines: [line] });
        }
        return groups.map((group, groupIndex) =>
          group.list ? (
            <ul key={`${index}:${groupIndex}`} className="m-0 flex list-none flex-col gap-1.5 p-0">
              {group.lines.map((line, lineIndex) => (
                <li key={lineIndex} className="flex items-start gap-2.5">
                  <span aria-hidden className="mt-[0.7rem] size-1.5 shrink-0 rounded-full bg-accent" />
                  <span className="min-w-0">{inline(line.replace(BULLET, ""))}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p key={`${index}:${groupIndex}`} className="m-0">
              {group.lines.map((line, lineIndex) => (
                <span key={lineIndex}>
                  {lineIndex ? <br /> : null}
                  {inline(line)}
                </span>
              ))}
            </p>
          ),
        );
      })}
    </div>
  );
}
