"use client";

import WheelPicker, { type WheelColumn } from "@/components/kokonutui/wheel-picker";
import { cn } from "@/lib/cn";

const pad = (value: number) => String(value).padStart(2, "0");

const HOURS = Array.from({ length: 12 }, (_, index) => ({ value: String(index + 1), label: String(index + 1) }));

/**
 * A time of day on the Kokonut UI wheel picker: hour, minute and ص/م drums, like the native iOS
 * picker. The value is a 24-hour "HH:MM", the same as `<input type="time">`.
 *
 * Minutes turn in `minuteStep` steps; a value off the step (e.g. 12:43) still shows its own minute.
 */
export function TimeWheel({
  value,
  onChange,
  label,
  minuteStep = 5,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  /** Accessible name of the picker, e.g. "وقت البداية". */
  label: string;
  minuteStep?: number;
  className?: string;
}) {
  const [hours24 = 0, minutes = 0] = value.split(":").map(Number);
  const minuteValues = new Set<number>();
  for (let minute = 0; minute < 60; minute += minuteStep) minuteValues.add(minute);
  minuteValues.add(minutes);
  const columns: WheelColumn[] = [
    { id: "hour", label: "الساعة", loop: true, className: "w-14", options: HOURS },
    {
      id: "minute",
      label: "الدقائق",
      loop: true,
      className: "w-14",
      options: [...minuteValues].sort((a, b) => a - b).map((minute) => ({ value: pad(minute), label: pad(minute) })),
    },
    {
      id: "period",
      label: "صباحاً أو مساءً",
      className: "w-12",
      options: [
        { value: "am", label: "ص" },
        { value: "pm", label: "م" },
      ],
    },
  ];
  const selection = {
    hour: String(hours24 % 12 || 12),
    minute: pad(minutes),
    period: hours24 >= 12 ? "pm" : "am",
  };

  return (
    // The drums read like a clock face ("6 : 30 م"), whatever the page direction.
    <div dir="ltr" className={cn("w-fit", className)}>
      <WheelPicker
        label={label}
        columns={columns}
        value={selection}
        onValueChange={(next) => {
          const hour = (Number(next.hour) % 12) + (next.period === "pm" ? 12 : 0);
          onChange(`${pad(hour)}:${next.minute}`);
        }}
      />
    </div>
  );
}
