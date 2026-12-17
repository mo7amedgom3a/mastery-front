"use client";

import { useSyncExternalStore } from "react";

const KEY = "ma:study-instant-check";
const CHANGED = "ma:study-instant-check";

const subscribe = (notify: () => void) => {
  window.addEventListener(CHANGED, notify);
  window.addEventListener("storage", notify);
  return () => {
    window.removeEventListener(CHANGED, notify);
    window.removeEventListener("storage", notify);
  };
};
const read = () => {
  try {
    return window.localStorage.getItem(KEY) !== "0";
  } catch {
    return true;
  }
};

/** Whether a quiz shows the right answer after each question (on unless turned off) or only with the result. Kept on this device. */
export function useInstantCheck(): [boolean, (on: boolean) => void] {
  const on = useSyncExternalStore(subscribe, read, () => true);
  return [
    on,
    (next) => {
      try {
        window.localStorage.setItem(KEY, next ? "1" : "0");
      } catch {
        return; // Storage blocked: nothing to remember the choice in.
      }
      window.dispatchEvent(new Event(CHANGED));
    },
  ];
}
