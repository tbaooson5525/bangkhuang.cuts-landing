/** Matches the original site's breakpoint for the "mobile" layout. */
export const MOBILE_BREAKPOINT = 680;

export function isNarrow() {
  return typeof window !== "undefined" && window.innerWidth < MOBILE_BREAKPOINT;
}

export function isTouchDevice() {
  return (
    typeof window !== "undefined" &&
    ("ontouchstart" in window || window.matchMedia("(pointer: coarse)").matches)
  );
}

/** "Mobile" in the original = touch device or narrow viewport. */
export function isMobile() {
  return isTouchDevice() || isNarrow();
}

export function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Identifies the layout family the CSS is using. When it changes (phone
 * rotated, devtools device toggled, window dragged across 680px) the pages
 * must rebuild their scrollers and scenes, otherwise the scroll axis no longer
 * matches what is on screen. The original site reloads the page for this.
 */
export function layoutKey() {
  const narrow = isNarrow();
  const portrait = window.innerWidth < window.innerHeight;
  return `${narrow ? "narrow" : "wide"}-${narrow && portrait ? "portrait" : "landscape"}-${
    isTouchDevice() ? "touch" : "pointer"
  }`;
}
