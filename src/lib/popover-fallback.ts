/**
 * The mobile menu and the search filters are native popovers. Browsers without them (iOS below 17, Chrome below
 * 114) get the three methods and working `popovertarget` buttons, over a class that `globals.css` styles.
 */
const OPEN = "is-popover-open";

export function installPopoverFallback(): void {
  const proto = HTMLElement.prototype as Partial<Pick<HTMLElement, "showPopover" | "hidePopover" | "togglePopover">>;
  if (typeof proto.showPopover === "function") return;

  const set = (element: HTMLElement, open: boolean) => {
    if (element.classList.contains(OPEN) === open) return;
    element.classList.toggle(OPEN, open);
    // The menu button's icon follows this event.
    element.dispatchEvent(Object.assign(new Event("toggle"), { newState: open ? "open" : "closed" }));
  };
  proto.showPopover = function (this: HTMLElement) {
    set(this, true);
  };
  proto.hidePopover = function (this: HTMLElement) {
    set(this, false);
  };
  proto.togglePopover = function (this: HTMLElement) {
    set(this, !this.classList.contains(OPEN));
    return this.classList.contains(OPEN);
  };

  document.addEventListener("click", (event) => {
    const button = (event.target as Element | null)?.closest?.("[popovertarget]");
    const popover = button && document.getElementById(button.getAttribute("popovertarget") ?? "");
    if (!button || !popover) return;
    const action = button.getAttribute("popovertargetaction");
    set(popover, action === "show" || (action !== "hide" && !popover.classList.contains(OPEN)));
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") document.querySelectorAll<HTMLElement>(`.${OPEN}`).forEach((element) => set(element, false));
  });
}
