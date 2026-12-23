/** The launcher button; the panel returns focus to it when it closes. */
export const ADVISOR_LAUNCHER_ID = "ma-advisor-launcher";
export const ADVISOR_PANEL_ID = "ma-advisor-panel";
export const ADVISOR_INPUT_ID = "ma-advisor-input";

/** Puts the keyboard in the composer, after any text already there. */
export function focusAdvisorInput(): void {
  const input = document.getElementById(ADVISOR_INPUT_ID);
  if (!(input instanceof HTMLTextAreaElement)) return;
  input.focus();
  input.setSelectionRange(input.value.length, input.value.length);
}
