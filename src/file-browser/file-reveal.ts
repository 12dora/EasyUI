/**
 * Keeping the focused option visible inside the FileBrowser body: the list view's sticky header covers the top of
 * the scroller, so native `focus()` scrolling can leave an option under it; PageUp / PageDown move by what fits
 * below that header.
 */

/** Rows per page before the body has been laid out. */
export const PAGE_ROWS_FALLBACK = 10;

/** Whole rows that fit in the viewport below the header (at least one); `gap` = grid row gap of the icon view. */
export function pageRows(viewport: number, header: number, item: number, gap = 0): number {
  if (viewport <= 0 || item <= 0) return PAGE_ROWS_FALLBACK;
  return Math.max(1, Math.floor((viewport - header + gap) / (item + gap)));
}

function rowGap(list: HTMLElement): number {
  const value = Number.parseFloat(getComputedStyle(list).rowGap);
  return Number.isFinite(value) ? value : 0;
}

function bodyOf(element: HTMLElement): HTMLElement | null {
  return element.closest<HTMLElement>("[data-part='file-body']");
}

function headerHeight(body: HTMLElement): number {
  return body.querySelector<HTMLElement>("[data-part='file-list-header']")?.offsetHeight ?? 0;
}

/** Rows one PageUp / PageDown moves in this listbox. */
export function pageStep(list: HTMLElement): number {
  const body = bodyOf(list);
  const item = list.querySelector<HTMLElement>("[data-file-key]");
  return pageRows(body?.clientHeight ?? 0, body ? headerHeight(body) : 0, item?.offsetHeight ?? 0, rowGap(list));
}

/** Scrolls the body so the option is fully visible below the sticky header. */
export function revealOption(option: HTMLElement): void {
  const body = bodyOf(option);
  if (!body) return;
  const box = option.getBoundingClientRect();
  // Not laid out (hidden panel): nothing to reveal.
  if (box.height === 0) return;
  const view = body.getBoundingClientRect();
  const top = view.top + headerHeight(body);
  if (box.top < top) body.scrollTop -= top - box.top;
  else if (box.bottom > view.bottom) body.scrollTop += box.bottom - view.bottom;
}
