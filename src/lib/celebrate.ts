/** The confetti burst shown after a successful order (and when a coupon is copied). Skipped under reduced motion. */
export async function celebrate(): Promise<void> {
  if (typeof window === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const { default: confetti } = await import("canvas-confetti");
  const colors = ["#ff6f61", "#ffd166", "#06d6a0", "#118ab2", "#c3a6ff"];
  confetti({ particleCount: 140, spread: 80, origin: { y: 0.6 }, colors, disableForReducedMotion: true });
  window.setTimeout(() => {
    confetti({ particleCount: 70, angle: 60, spread: 60, origin: { x: 0 }, colors, disableForReducedMotion: true });
    confetti({ particleCount: 70, angle: 120, spread: 60, origin: { x: 1 }, colors, disableForReducedMotion: true });
  }, 300);
}
