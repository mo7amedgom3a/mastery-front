"use client";

import { clsx as cn } from "clsx";
import { useRef, useState, type ClipboardEvent, type KeyboardEvent } from "react";

type OtpInputProps = {
  /** Id of the first box, so a `<label htmlFor>` focuses it. */
  id: string;
  /** Name of the hidden field that carries the whole code in the form. */
  name: string;
  length?: number;
  /** Accessible name of the group, e.g. «رمز التحقق». */
  label: string;
  invalid?: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
  describedById?: string;
  /** Called once every box holds a digit (e.g. to submit the form). */
  onComplete?: (code: string) => void;
  /** Called whenever the code changes (e.g. to clear an error). */
  onChange?: (code: string) => void;
};

/** Western digits only: Arabic-Indic and Persian digits typed or pasted are converted. */
function digitsOf(text: string): string {
  return text
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/\D/g, "");
}

/**
 * A one-time code in separate boxes, one digit each. Typing moves to the next box, Backspace goes
 * back, and pasting (or the phone's code autofill) fills every box at once. Copying from any box
 * copies the whole code. The boxes always read left to right, as the code does in the email.
 */
export function OtpInput({
  id,
  name,
  length = 6,
  label,
  invalid = false,
  disabled = false,
  autoFocus = false,
  describedById,
  onComplete,
  onChange,
}: OtpInputProps) {
  const [digits, setDigits] = useState<string[]>(() => Array.from({ length }, () => ""));
  const boxes = useRef<(HTMLInputElement | null)[]>([]);
  const code = digits.join("");

  const focusBox = (index: number) => {
    const box = boxes.current[Math.max(0, Math.min(length - 1, index))];
    box?.focus();
    box?.select();
  };

  const apply = (next: string[], focusIndex: number) => {
    setDigits(next);
    const joined = next.join("");
    onChange?.(joined);
    focusBox(focusIndex);
    if (joined.length === length && next.every(Boolean)) onComplete?.(joined);
  };

  /** Writes `text`'s digits from box `start` on (several at once when pasted or autofilled). */
  const fill = (start: number, text: string) => {
    const incoming = digitsOf(text);
    if (!incoming) return;
    // A whole code pasted anywhere starts from the first box.
    const from = incoming.length >= length ? 0 : start;
    const next = [...digits];
    let index = from;
    for (const digit of incoming.slice(0, length - from)) next[index++] = digit;
    apply(next, Math.min(index, length - 1));
  };

  const onKeyDown = (index: number, event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Backspace") {
      event.preventDefault();
      const next = [...digits];
      if (next[index]) {
        next[index] = "";
        apply(next, index);
      } else if (index > 0) {
        next[index - 1] = "";
        apply(next, index - 1);
      }
    } else if (event.key === "Delete") {
      event.preventDefault();
      const next = [...digits];
      next[index] = "";
      apply(next, index);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      focusBox(index - 1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      focusBox(index + 1);
    } else if (event.key === "Home") {
      event.preventDefault();
      focusBox(0);
    } else if (event.key === "End") {
      event.preventDefault();
      focusBox(length - 1);
    }
  };

  const onPaste = (index: number, event: ClipboardEvent<HTMLInputElement>) => {
    event.preventDefault();
    fill(index, event.clipboardData.getData("text"));
  };

  const onCopy = (event: ClipboardEvent<HTMLInputElement>) => {
    if (!code) return;
    event.preventDefault();
    event.clipboardData.setData("text/plain", code);
  };

  return (
    <div role="group" aria-label={label} aria-describedby={describedById} dir="ltr" className="flex justify-center gap-2 sm:gap-3">
      <input type="hidden" name={name} value={code} />
      {digits.map((digit, index) => (
        <input
          key={index}
          ref={(element) => {
            boxes.current[index] = element;
          }}
          id={index === 0 ? id : undefined}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          // The phone offers the emailed code on the first box; the whole code then lands at once.
          autoComplete={index === 0 ? "one-time-code" : "off"}
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          // Room for a pasted or autofilled code; `fill` spreads it over the boxes.
          maxLength={index === 0 ? length : 2}
          value={digit}
          disabled={disabled}
          autoFocus={autoFocus && index === 0}
          aria-label={`${label}: الرقم ${index + 1} من ${length}`}
          aria-invalid={invalid || undefined}
          onFocus={(event) => event.currentTarget.select()}
          onChange={(event) => {
            const value = event.currentTarget.value;
            if (!value) {
              const next = [...digits];
              next[index] = "";
              apply(next, index);
              return;
            }
            // The newest character wins when a box already held a digit.
            const typed = value.length > 1 && digit && value.startsWith(digit) ? value.slice(1) : value;
            fill(index, typed);
          }}
          onKeyDown={(event) => onKeyDown(index, event)}
          onPaste={(event) => onPaste(index, event)}
          onCopy={onCopy}
          onCut={onCopy}
          className={cn(
            "ma-input size-12 min-h-12 p-0 text-center text-xl font-bold tabular-nums sm:size-14 sm:min-h-14 sm:text-2xl",
            digit && "border-fg",
          )}
        />
      ))}
    </div>
  );
}
