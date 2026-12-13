import { BarChart3, FileText, Users } from "lucide-react";

// Illustrative figures for the preview only; the caption says so.
const KPIS = [
  { icon: Users, label: "موظفون نشطون", value: "46 / 52" },
  { icon: BarChart3, label: "نسبة الإكمال", value: "78%" },
  { icon: FileText, label: "ساعات التعلّم", value: "1,240" },
] as const;

const TEAMS = [
  { name: "المبيعات", progress: 82 },
  { name: "التسويق", progress: 71 },
  { name: "الموارد البشرية", progress: 64 },
  { name: "المالية", progress: 58 },
] as const;

/** A drawn preview of the training manager's dashboard, so companies see what they get (BUG-010). */
export function BusinessDashboardPreview() {
  return (
    <figure className="m-0 flex flex-col gap-3 self-center">
      <div aria-hidden="true" className="flex flex-col gap-5 rounded-panel border border-line bg-surface p-5 md:p-6">
        <div className="flex items-center justify-between gap-3">
          <span className="font-bold">لوحة متابعة التدريب</span>
          <span className="ma-tag ma-tag--soft">هذا الربع</span>
        </div>
        <div className="grid grid-cols-3 gap-3">
          {KPIS.map(({ icon: Icon, label, value }) => (
            <div key={label} className="flex flex-col gap-2 rounded-ctl border border-line p-3">
              <Icon className="size-4 fill-none text-accent" />
              <span dir="ltr" className="text-start text-lg font-bold tabular-nums md:text-xl">{value}</span>
              <span className="text-xs text-fg-muted">{label}</span>
            </div>
          ))}
        </div>
        <div className="flex flex-col gap-3">
          <span className="text-sm font-medium text-fg-muted">تقدّم الأقسام</span>
          {TEAMS.map((team) => (
            <div key={team.name} className="ma-progress">
              <div className="ma-progress__row">
                <span>{team.name}</span>
                <span>{team.progress}%</span>
              </div>
              <div className="ma-progress__track">
                <div className="ma-progress__bar" style={{ width: `${team.progress}%` }} />
              </div>
            </div>
          ))}
        </div>
        <div className="flex items-center justify-between gap-3 rounded-ctl bg-(--fill-soft) px-4 py-3 text-sm">
          <span className="inline-flex items-center gap-2">
            <FileText className="size-4 fill-none" />
            التقرير الشهري جاهز للتنزيل
          </span>
          <span className="font-medium text-accent">PDF</span>
        </div>
      </div>
      <figcaption className="text-xs text-fg-muted">معاينة توضيحية للوحة المتابعة التي يستخدمها مدير التدريب.</figcaption>
    </figure>
  );
}
