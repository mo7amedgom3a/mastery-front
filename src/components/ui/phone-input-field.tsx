"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useId, useMemo, useRef, useState } from "react";

import { describedBy, Field } from "@/features/auth/components/field";
import { locationQueries, type PhoneCode } from "@/features/business-request/api/locations";

const PRIORITY_CODES = ["SA", "AE", "EG", "KW", "QA", "BH", "OM", "JO"];

const DEFAULT_FALLBACK_CODES: PhoneCode[] = [
  { code: "SA", name: "السعودية", nameEn: "Saudi Arabia", callingCode: "+966", flag: "🇸🇦" },
  { code: "AE", name: "الإمارات", nameEn: "United Arab Emirates", callingCode: "+971", flag: "🇦🇪" },
  { code: "EG", name: "مصر", nameEn: "Egypt", callingCode: "+20", flag: "🇪🇬" },
  { code: "KW", name: "الكويت", nameEn: "Kuwait", callingCode: "+965", flag: "🇰🇼" },
  { code: "QA", name: "قطر", nameEn: "Qatar", callingCode: "+974", flag: "🇶🇦" },
  { code: "BH", name: "البحرين", nameEn: "Bahrain", callingCode: "+973", flag: "🇧🇭" },
  { code: "OM", name: "عمان", nameEn: "Oman", callingCode: "+968", flag: "🇴🇲" },
  { code: "JO", name: "الأردن", nameEn: "Jordan", callingCode: "+962", flag: "🇯🇴" },
];

const COUNTRY_SAMPLE_NUMBERS: Record<string, string> = {
  "+966": "5x xxx xxxx",
  "+20": "1x xxx xxxx",
  "+971": "5x xxx xxxx",
  "+965": "5x xxx xxxx",
  "+974": "3x xxx xxxx",
  "+973": "3x xxx xxxx",
  "+968": "9x xxx xxxx",
  "+962": "7x xxx xxxx",
  "+961": "7x xxx xxxx",
  "+964": "7x xxx xxxx",
  "+212": "6x xxx xxxx",
  "+213": "5x xxx xxxx",
  "+216": "2x xxx xxxx",
  "+249": "9x xxx xxxx",
  "+967": "7x xxx xxxx",
  "+218": "9x xxx xxxx",
  "+970": "5x xxx xxxx",
  "+963": "9x xxx xxxx",
  "+1": "202 555 0123",
  "+44": "7911 123456",
  "+33": "6 12 34 56 78",
  "+49": "151 23456789",
  "+90": "512 345 67 89",
};

export function getPhonePlaceholder(callingCode: string): string {
  const sample = COUNTRY_SAMPLE_NUMBERS[callingCode] ?? "x xxx xxxx";
  return sample;
}

/** Keeps what a phone number may contain: digits (Arabic-Indic digits become 0-9), spaces and dashes. */
function phoneCharacters(raw: string): string {
  return raw
    .replace(/[\u0660-\u0669]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/[^\d\s-]/g, "");
}

function splitPhoneNumber(raw: string, codes: PhoneCode[]): { code: string; local: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { code: "+966", local: "" };

  const sorted = [...codes].sort((a, b) => b.callingCode.length - a.callingCode.length);
  for (const item of sorted) {
    if (trimmed.startsWith(item.callingCode)) {
      return { code: item.callingCode, local: trimmed.slice(item.callingCode.length).trim() };
    }
  }
  return { code: "+966", local: trimmed.replace(/^\+/, "") };
}

/**
 * What was typed, pasted or autofilled, as a country code and a local number. A full international number
 * ("+971 50…", "00971 50…", or "97150…" typed out) picks its own code; without this the selected code was
 * put in front of it and the saved number was wrong.
 */
export function readPhoneEntry(raw: string, selected: string, codes: PhoneCode[], marked = raw.trim().startsWith("+")): { code: string; local: string } {
  const text = phoneCharacters(raw).trim();
  const digits = text.replace(/\D/g, "");
  const national = marked ? digits : digits.replace(/^00/, "");
  const international = marked || national !== digits;
  const known = codes
    // Without "+" or "00" only the usual countries count, and only when the number is too long to be a local one.
    .filter((item) => international || (digits.length >= 11 && PRIORITY_CODES.includes(item.code)))
    .map((item) => item.callingCode)
    .sort((a, b) => b.length - a.length)
    .find((code) => national.startsWith(code.slice(1)) && national.length - (code.length - 1) >= 6);
  return known ? { code: known, local: national.slice(known.length - 1) } : { code: selected, local: phoneCharacters(raw) };
}

export type PhoneInputFieldProps = {
  id?: string;
  name?: string;
  label: string;
  countryCode?: string;
  value?: string;
  defaultValue?: string;
  error?: string;
  hint?: string;
  required?: boolean;
  disabled?: boolean;
  autoComplete?: string;
  placeholder?: string;
  onChange?: (fullPhoneNumber: string) => void;
};

export function PhoneInputField({
  id: externalId,
  name,
  label,
  countryCode,
  value,
  defaultValue = "",
  error,
  hint,
  required,
  disabled = false,
  autoComplete = "tel",
  placeholder,
  onChange,
}: PhoneInputFieldProps) {
  const generatedId = useId();
  const id = externalId ?? generatedId;
  const phoneCodesQuery = useQuery(locationQueries.phoneCodes());

  const allCodes = useMemo(() => {
    const list = phoneCodesQuery.data && phoneCodesQuery.data.length > 0 ? phoneCodesQuery.data : DEFAULT_FALLBACK_CODES;
    const seen = new Set<string>();
    return list.filter((item) => {
      if (!item.callingCode) return false;
      const key = `${item.code}-${item.callingCode}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [phoneCodesQuery.data]);

  const nearby = useMemo(
    () =>
      allCodes
        .filter((c) => PRIORITY_CODES.includes(c.code))
        .sort((a, b) => PRIORITY_CODES.indexOf(a.code) - PRIORITY_CODES.indexOf(b.code)),
    [allCodes],
  );

  const others = useMemo(
    () => allCodes.filter((c) => !PRIORITY_CODES.includes(c.code)),
    [allCodes],
  );

  const targetCallingCode = useMemo(() => {
    if (!countryCode) return null;
    const q = countryCode.trim().toLowerCase();
    const match = allCodes.find(
      (c) =>
        c.code.toLowerCase() === q ||
        c.name.toLowerCase() === q ||
        c.nameEn.toLowerCase() === q,
    );
    return match?.callingCode ?? null;
  }, [countryCode, allCodes]);

  const isControlled = value !== undefined;
  const parsedValue = isControlled ? splitPhoneNumber(value, allCodes) : null;

  const initialDefaultCode = targetCallingCode || splitPhoneNumber(defaultValue, allCodes).code;
  const [uncontrolledCode, setUncontrolledCode] = useState(initialDefaultCode);
  const [uncontrolledLocal, setUncontrolledLocal] = useState(() => splitPhoneNumber(defaultValue, allCodes).local);
  const [manualCode, setManualCode] = useState<string | null>(null);
  const [blurError, setBlurError] = useState<string>();
  // The field shows no "+", so remember that this number was started with one while it is being typed.
  const plusTyped = useRef(false);

  // Sync calling code when countryCode prop changes
  const [prevTargetCode, setPrevTargetCode] = useState(targetCallingCode);
  if (targetCallingCode && targetCallingCode !== prevTargetCode) {
    setPrevTargetCode(targetCallingCode);
    setUncontrolledCode(targetCallingCode);
    setManualCode(null);
  }

  // Active calling code
  const callingCode = manualCode
    ? manualCode
    : targetCallingCode
      ? targetCallingCode
    : isControlled && parsedValue
      ? parsedValue.code
      : uncontrolledCode;

  const localNumber = isControlled && parsedValue ? parsedValue.local : uncontrolledLocal;

  // Sync controlled onChange when targetCallingCode changes externally
  const lastSyncedTarget = useRef<string | null>(null);
  useEffect(() => {
    if (targetCallingCode && isControlled && targetCallingCode !== lastSyncedTarget.current) {
      lastSyncedTarget.current = targetCallingCode;
      const cleanedLocal = localNumber.trim();
      const full = cleanedLocal ? `${targetCallingCode} ${cleanedLocal}` : "";
      onChange?.(full);
    }
  }, [targetCallingCode, isControlled, localNumber, onChange]);

  const updateNumber = (newCode: string, newLocal: string) => {
    if (newCode !== callingCode) setManualCode(newCode);
    if (!isControlled) {
      setUncontrolledCode(newCode);
      setUncontrolledLocal(newLocal);
    }
    const entered = newLocal.trim();
    const cleanedLocal = entered.startsWith(newCode) ? entered.slice(newCode.length).trim() : entered;
    const full = cleanedLocal ? `${newCode} ${cleanedLocal}` : "";
    onChange?.(full);
  };

  const fullPhone = localNumber.trim() ? `${callingCode} ${localNumber.trim()}` : "";
  // A number checked when the field is left, so a mistake shows before submitting (BUG-020, BUG-024).
  const shownError = error ?? blurError;
  const dynamicPlaceholder = placeholder ?? getPhonePlaceholder(callingCode);

  return (
    <Field id={id} label={label} error={shownError} hint={hint} required={required}>
      {name ? <input type="hidden" name={name} value={fullPhone} /> : null}
      <div className="flex gap-2" dir="ltr">
        <select
          aria-label="رمز الدولة"
          value={callingCode}
          disabled={disabled}
          className="ma-select w-36 shrink-0 font-medium sm:w-48"
          onChange={(event) => updateNumber(event.target.value, localNumber)}
        >
          {nearby.length > 0 ? (
            <optgroup label="الأكثر اختياراً">
              {nearby.map((c) => (
                <option key={`${c.code}-${c.callingCode}`} value={c.callingCode}>
                  {c.flag} {c.callingCode} ({c.name})
                </option>
              ))}
            </optgroup>
          ) : null}
          <optgroup label="كل الدول">
            {others.map((c) => (
              <option key={`${c.code}-${c.callingCode}`} value={c.callingCode}>
                {c.flag} {c.callingCode} ({c.name})
              </option>
            ))}
          </optgroup>
        </select>
        <input
          id={id}
          type="tel"
          dir="ltr"
          inputMode="tel"
          disabled={disabled}
          autoComplete={autoComplete}
          placeholder={dynamicPlaceholder}
          value={localNumber}
          className="ma-input flex-1 text-start"
          {...describedBy(id, shownError, hint)}
          onChange={(event) => {
            setBlurError(undefined);
            const raw = event.target.value;
            if (raw.trim().startsWith("+")) plusTyped.current = true;
            else if (!raw.trim()) plusTyped.current = false;
            const entry = readPhoneEntry(raw, callingCode, allCodes, plusTyped.current);
            if (entry.code !== callingCode) plusTyped.current = false;
            updateNumber(entry.code, entry.local);
          }}
          onBlur={() => {
            const digits = localNumber.replace(/\D/g, "");
            setBlurError(digits && (digits.length < 6 || digits.length > 15) ? "اكتب رقم جوال صحيحاً بالأرقام فقط، مثل 5XXXXXXXX" : undefined);
          }}
        />
      </div>
    </Field>
  );
}
