/**
 * Ref-counted page scroll lock shared by the modal surfaces (Dialog, SlideOver).
 * The first lock snapshots html/body (and the host's scrolling `<main>`) overflow; nested locks
 * only count; the last unlock restores the snapshot — so the order modals close in does not matter.
 * Callers lock on frame mount and unlock on unmount, i.e. the lock is held through exit animations.
 */
type StyleSnapshot = ReadonlyArray<readonly [element: HTMLElement, property: string, value: string, priority: string]>;

let scrollLockDepth = 0;
let scrollSnapshot: StyleSnapshot | null = null;

const OVERFLOW_LONGHANDS = ["overflow-x", "overflow-y"] as const;
const OVERSCROLL_LONGHANDS = ["overscroll-behavior-x", "overscroll-behavior-y"] as const;

/**
 * Snapshot longhands with their priority: restoring the `overflow` shorthand alone would wipe a
 * pre-existing `overflow-y: hidden !important` (or similar) the page had set inline.
 */
function capture(element: HTMLElement, properties: readonly string[]): StyleSnapshot {
  return properties.map((property) => [element, property, element.style.getPropertyValue(property), element.style.getPropertyPriority(property)] as const);
}

function setAll(element: HTMLElement, properties: readonly string[], value: string): void {
  for (const property of properties) element.style.setProperty(property, value, "important");
}

export function lockPageScroll() {
  scrollLockDepth += 1;
  if (scrollLockDepth > 1) return;
  const html = document.documentElement;
  const main = document.querySelector('main[class*="overflow-y-auto"]') as HTMLElement | null;
  scrollSnapshot = [
    ...capture(html, OVERFLOW_LONGHANDS),
    ...capture(document.body, OVERFLOW_LONGHANDS),
    ...(main ? [...capture(main, OVERFLOW_LONGHANDS), ...capture(main, OVERSCROLL_LONGHANDS)] : []),
  ];
  setAll(html, OVERFLOW_LONGHANDS, "hidden");
  setAll(document.body, OVERFLOW_LONGHANDS, "hidden");
  if (main) {
    setAll(main, OVERFLOW_LONGHANDS, "hidden");
    setAll(main, OVERSCROLL_LONGHANDS, "contain");
  }
}

export function unlockPageScroll() {
  scrollLockDepth = Math.max(0, scrollLockDepth - 1);
  if (scrollLockDepth > 0 || !scrollSnapshot) return;
  for (const [element, property, value, priority] of scrollSnapshot) {
    if (value) element.style.setProperty(property, value, priority);
    else element.style.removeProperty(property);
  }
  scrollSnapshot = null;
}
