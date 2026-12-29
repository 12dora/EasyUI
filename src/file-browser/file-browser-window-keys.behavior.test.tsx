// @vitest-environment happy-dom
/**
 * User risk in large folders: the focused option loses DOM focus on a reflow or Esc, rows overlap after a density
 * change, PageUp / PageDown leave focus behind, Back lands at a clamped scroll offset, the drop overlay is out of
 * view or sticks after rows unmount, IME confirmation keys open / toggle items, and a context-only `none` motion
 * policy still animates the overlay.
 */
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { MotionPolicy } from "../motion-policy";
import { pageRows, revealOption } from "./file-reveal";
import { FileBrowser, type FileBrowserProps, type FileEntry } from "./index";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const pad = (n: number) => String(n).padStart(4, "0");
const MANY: FileEntry[] = Array.from({ length: 1000 }, (_, i) => ({ key: `/big/f-${pad(i)}.log`, name: `f-${pad(i)}.log`, kind: "file", size: 100 + i }));
const SMALL: FileEntry[] = [
  { key: "/r/docs", name: "docs", kind: "dir" },
  { key: "/r/apple.txt", name: "apple.txt", kind: "file", size: 1 },
  { key: "/r/apricot.txt", name: "apricot.txt", kind: "file", size: 2 },
  { key: "/r/banana.txt", name: "banana.txt", kind: "file", size: 3 },
];

/** Layout happy-dom does not compute: per-element sizes chosen by the test. */
const geometry = { listWidth: 0, itemHeight: 0, headerHeight: 0, bodyHeight: 0 };
const ORIGINAL = {
  clientWidth: Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientWidth") ?? Object.getOwnPropertyDescriptor(Element.prototype, "clientWidth"),
  clientHeight: Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientHeight") ?? Object.getOwnPropertyDescriptor(Element.prototype, "clientHeight"),
  offsetHeight: Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetHeight"),
};

function installGeometry(): void {
  Object.defineProperty(HTMLElement.prototype, "clientWidth", {
    configurable: true,
    get(this: HTMLElement) {
      return this.hasAttribute("data-file-window") ? geometry.listWidth : 0;
    },
  });
  Object.defineProperty(HTMLElement.prototype, "clientHeight", {
    configurable: true,
    get(this: HTMLElement) {
      return this.dataset.part === "file-body" ? geometry.bodyHeight : 0;
    },
  });
  Object.defineProperty(HTMLElement.prototype, "offsetHeight", {
    configurable: true,
    get(this: HTMLElement) {
      if (this.hasAttribute("data-file-key")) return geometry.itemHeight;
      return this.dataset.part === "file-list-header" ? geometry.headerHeight : 0;
    },
  });
}

function restoreGeometry(): void {
  for (const [name, descriptor] of Object.entries(ORIGINAL)) {
    if (descriptor) Object.defineProperty(HTMLElement.prototype, name, descriptor);
    else delete (HTMLElement.prototype as unknown as Record<string, unknown>)[name];
  }
}

let view: MountedView | null = null;
let onNavigate = vi.fn();

beforeEach(() => {
  installReducedMotion(false);
  onNavigate = vi.fn();
  Object.assign(geometry, { listWidth: 0, itemHeight: 0, headerHeight: 0, bodyHeight: 0 });
  installGeometry();
});
afterEach(async () => {
  await view?.unmount();
  view = null;
  restoreGeometry();
  vi.unstubAllGlobals();
});

function browser(extra: Partial<FileBrowserProps> = {}): ReactNode {
  return <FileBrowser testId="fb" locale="zh-CN" path="/big" crumbs={[{ label: "big", path: "/big" }]} entries={MANY} onNavigate={onNavigate} touch={false} height={300} {...extra} />;
}

const options = () => [...document.querySelectorAll<HTMLElement>("[role=option]")];
const list = () => byTestId(document.body, "fb-items");
const body = () => byTestId(document.body, "fb-body");
const focusedKey = () => (document.activeElement as HTMLElement | null)?.getAttribute("data-file-key");
const selectedKeys = () => options().filter((node) => node.getAttribute("aria-selected") === "true").map((node) => node.getAttribute("data-file-key"));

async function key(value: string, init: KeyboardEventInit = {}, target: Element = list()): Promise<void> {
  await act(async () => {
    target.dispatchEvent(new KeyboardEvent("keydown", { key: value, bubbles: true, cancelable: true, ...init }));
  });
}

/** Scroll event on the body, then one animation frame for the window to re-measure. */
async function scrollBody(top?: number): Promise<void> {
  await act(async () => {
    if (top !== undefined) body().scrollTop = top;
    body().dispatchEvent(new Event("scroll"));
  });
  await settle(40);
}

describe("windowed focus", () => {
  it("a column reflow in the icon grid keeps DOM focus on the same option", async () => {
    geometry.listWidth = 4 * 104;
    view = await mount(browser({ view: "icons" }));
    await scrollBody();
    expect(list().getAttribute("data-file-columns")).toBe("4");
    await key("ArrowRight");
    await key("End");
    const focused = document.activeElement;
    expect(focusedKey()).toBe("/big/f-0999.log");
    geometry.listWidth = 3 * 104;
    await scrollBody();
    expect(list().getAttribute("data-file-columns")).toBe("3");
    expect(document.activeElement).toBe(focused);
    expect(focused?.isConnected).toBe(true);
  });

  it("an entry inserted before the focused row keeps DOM focus", async () => {
    view = await mount(browser());
    await key("ArrowDown");
    await key("End");
    const focused = document.activeElement;
    await view.rerender(browser({ entries: [{ key: "/big/a-first.log", name: "a-first.log", kind: "file", size: 1 }, ...MANY] }));
    expect(document.activeElement).toBe(focused);
    expect(focused?.getAttribute("aria-posinset")).toBe("1001");
  });

  it("Esc clears the selection but keeps the focused, scrolled-away option mounted", async () => {
    view = await mount(browser());
    await key("ArrowDown");
    await key("End");
    const focused = document.activeElement as HTMLElement;
    await key("Escape", {}, focused);
    expect(selectedKeys()).toEqual([]);
    expect(focused.isConnected).toBe(true);
    expect(document.activeElement).toBe(focused);
    expect(focused.tabIndex).toBe(0);
  });

  it("a row height change (density) re-measures through the observed item", async () => {
    const observers: { callback: () => void; targets: Set<Element> }[] = [];
    vi.stubGlobal(
      "ResizeObserver",
      class {
        targets = new Set<Element>();
        constructor(callback: () => void) {
          observers.push({ callback, targets: this.targets });
        }
        observe(target: Element) {
          this.targets.add(target);
        }
        unobserve(target: Element) {
          this.targets.delete(target);
        }
        disconnect() {
          this.targets.clear();
        }
      },
    );
    geometry.itemHeight = 32;
    view = await mount(browser());
    await settle(40);
    expect(list().style.height).toBe("32000px");
    const watching = observers.find((observer) => [...observer.targets].some((target) => target.hasAttribute("data-file-key")));
    expect(watching).toBeTruthy();
    geometry.itemHeight = 48;
    await act(async () => watching!.callback());
    await settle(40);
    expect(list().style.height).toBe("48000px");
  });
});

describe("page keys", () => {
  it("PageDown / PageUp move focus by the rows that fit below the sticky header", async () => {
    Object.assign(geometry, { bodyHeight: 320, headerHeight: 32, itemHeight: 32 });
    view = await mount(browser());
    await key("ArrowDown");
    await key("PageDown");
    expect(focusedKey()).toBe("/big/f-0009.log");
    await key("PageDown", { shiftKey: true });
    expect(focusedKey()).toBe("/big/f-0018.log");
    expect(byTestId(document.body, "fb-status").textContent).toContain("已选 10 项");
    await key("PageUp");
    expect(focusedKey()).toBe("/big/f-0009.log");
  });

  it("pageRows: whole rows below the header, a fallback before layout", () => {
    expect(pageRows(320, 32, 32)).toBe(9);
    expect(pageRows(20, 32, 32)).toBe(1);
    expect(pageRows(0, 0, 0)).toBe(10);
  });

  it("revealOption scrolls an option out from under the sticky header", () => {
    const scroller = document.createElement("div");
    scroller.dataset.part = "file-body";
    const header = document.createElement("div");
    header.dataset.part = "file-list-header";
    const option = document.createElement("div");
    scroller.append(header, option);
    document.body.append(scroller);
    geometry.headerHeight = 30;
    const rect = (top: number, height: number) => ({ top, bottom: top + height, left: 0, right: 100, width: 100, height, x: 0, y: top, toJSON: () => ({}) }) as DOMRect;
    scroller.getBoundingClientRect = () => rect(100, 300);
    scroller.scrollTop = 500;
    option.getBoundingClientRect = () => rect(110, 32);
    revealOption(option);
    expect(scroller.scrollTop).toBe(480);
    option.getBoundingClientRect = () => rect(390, 32);
    revealOption(option);
    expect(scroller.scrollTop).toBe(502);
    scroller.remove();
  });
});

describe("Back / Forward scroll restoration", () => {
  it("Back returns to the offset the folder was left at; a new visit starts at the top", async () => {
    view = await mount(browser());
    await scrollBody(5000);
    await view.rerender(browser({ path: "/r", entries: SMALL }));
    expect(body().scrollTop).toBe(0);
    await scrollBody(40);
    await click(byTestId(document.body, "fb-back"));
    expect(onNavigate).toHaveBeenLastCalledWith("/big");
    await view.rerender(browser());
    expect(body().scrollTop).toBe(5000);
    await view.rerender(browser({ path: "/other", entries: SMALL }));
    expect(body().scrollTop).toBe(0);
  });
});

describe("drop overlay in a scrolled folder", () => {
  const drag = (type: string, relatedTarget?: EventTarget) => {
    const event = new Event(type, { bubbles: true, cancelable: true });
    Object.defineProperty(event, "dataTransfer", { value: { types: ["Files"], items: [], files: [] } });
    if (relatedTarget) Object.defineProperty(event, "relatedTarget", { value: relatedTarget });
    return event;
  };
  const fire = (target: Element, event: Event) =>
    act(async () => {
      target.dispatchEvent(event);
    });

  it("sits outside the scroller, so it covers the visible viewport", async () => {
    view = await mount(browser({ onUpload: vi.fn() }));
    await fire(body(), drag("dragenter"));
    const overlay = byTestId(document.body, "fb-drop");
    expect(body().contains(overlay)).toBe(false);
    expect(overlay.parentElement).toBe(body().parentElement);
  });

  it("a leave towards outside ends the drag although an unmounted row never sent its dragleave", async () => {
    view = await mount(browser({ onUpload: vi.fn() }));
    const [first, second] = options();
    await fire(first!, drag("dragenter"));
    await fire(second!, drag("dragenter"));
    await fire(second!, drag("dragleave", document.body));
    expect(byTestId(document.body, "fb-drop").getAttribute("data-exiting")).toBe("true");
  });

  it("silence after a drift (no dragover) ends the drag", async () => {
    view = await mount(browser({ onUpload: vi.fn() }));
    const [first, second] = options();
    await fire(first!, drag("dragenter"));
    await fire(second!, drag("dragenter"));
    await fire(second!, drag("dragleave"));
    expect(byTestId(document.body, "fb-drop").hasAttribute("data-exiting")).toBe(false);
    await settle(1100);
    expect(byTestId(document.body, "fb-drop").getAttribute("data-exiting")).toBe("true");
    await settle(250);
    expect(document.querySelector("[data-test-id='fb-drop']")).toBeNull();
  });

  it("a context-only none policy shows the overlay without motion and removes it at once", async () => {
    view = await mount(
      <MotionPolicy level="none" wrapper={false} mirrorToDocument={false}>
        {browser({ onUpload: vi.fn() })}
      </MotionPolicy>,
    );
    await fire(body(), drag("dragenter"));
    const overlay = byTestId(document.body, "fb-drop");
    expect(overlay.className).not.toContain("easy-popover-enter");
    expect(overlay.getAttribute("data-easy-motion")).toBe("none");
    await fire(body(), drag("dragleave", document.body));
    expect(document.querySelector("[data-test-id='fb-drop']")).toBeNull();
  });
});

describe("IME and typeahead reset", () => {
  it("composing Enter / Space neither open nor toggle", async () => {
    view = await mount(browser({ path: "/r", entries: SMALL }));
    await key("ArrowDown");
    expect(selectedKeys()).toEqual(["/r/docs"]);
    await key("Enter", { isComposing: true });
    await key("Enter", { keyCode: 229 });
    expect(onNavigate).not.toHaveBeenCalled();
    await key(" ", { isComposing: true });
    expect(selectedKeys()).toEqual(["/r/docs"]);
    await key("Enter");
    expect(onNavigate).toHaveBeenCalledWith("/r/docs");
  });

  it("an arrow between letters starts a fresh prefix", async () => {
    view = await mount(browser({ path: "/r", entries: SMALL }));
    await key("a");
    expect(focusedKey()).toBe("/r/apple.txt");
    await key("ArrowDown");
    await key("b");
    expect(focusedKey()).toBe("/r/banana.txt");
  });
});
