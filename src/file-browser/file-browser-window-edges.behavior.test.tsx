// @vitest-environment happy-dom
/**
 * User risk: Back into a large folder while a search was active lands at a clamped offset; a refresh that crosses the
 * window threshold drops keyboard focus; icon paging overshoots by ignoring the grid gap; a folder fade keeps
 * running after the motion policy turned to none.
 */
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, input, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { MotionPolicy } from "../motion-policy";
import { pageRows, pageStep } from "./file-reveal";
import { FileBrowser, type FileBrowserProps, type FileEntry } from "./index";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const pad = (n: number) => String(n).padStart(4, "0");
const entriesOf = (count: number): FileEntry[] => Array.from({ length: count }, (_, i) => ({ key: `/big/f-${pad(i)}.log`, name: `f-${pad(i)}.log`, kind: "file", size: 100 + i }));
const MANY = entriesOf(1000);
const SMALL: FileEntry[] = [
  { key: "/r/apple.txt", name: "apple.txt", kind: "file", size: 1 },
  { key: "/r/banana.txt", name: "banana.txt", kind: "file", size: 3 },
];

let view: MountedView | null = null;
let onNavigate = vi.fn();

beforeEach(() => {
  installReducedMotion(false);
  onNavigate = vi.fn();
});
afterEach(async () => {
  await view?.unmount();
  view = null;
});

function browser(extra: Partial<FileBrowserProps> = {}): ReactNode {
  return <FileBrowser testId="fb" locale="zh-CN" path="/big" crumbs={[{ label: "big", path: "/big" }]} entries={MANY} onNavigate={onNavigate} touch={false} height={300} {...extra} />;
}

const list = () => byTestId(document.body, "fb-items");
const body = () => byTestId(document.body, "fb-body");
const focusedKey = () => (document.activeElement as HTMLElement | null)?.getAttribute("data-file-key");

async function key(value: string, init: KeyboardEventInit = {}): Promise<void> {
  await act(async () => {
    list().dispatchEvent(new KeyboardEvent("keydown", { key: value, bubbles: true, cancelable: true, ...init }));
  });
}

/** Browser-like clamping of the body's scrollTop to the listbox height (happy-dom does not lay out). */
function clampScroll(element: HTMLElement): void {
  let top = 0;
  Object.defineProperty(element, "scrollTop", {
    configurable: true,
    get: () => top,
    set: (value: number) => {
      const height = Number.parseFloat(element.querySelector<HTMLElement>("[role=listbox]")?.style.height || "0");
      top = Math.min(Math.max(0, value), Number.isFinite(height) ? height : 0);
    },
  });
}

describe("Back with a search active", () => {
  it("the destination's first commit is unfiltered, so the saved offset is restored", async () => {
    view = await mount(browser());
    clampScroll(body());
    await act(async () => {
      body().scrollTop = 5000;
      body().dispatchEvent(new Event("scroll"));
    });
    await view.rerender(browser({ path: "/r", entries: SMALL }));
    await input(byTestId(document.body, "fb-search-input") as HTMLInputElement, "ban");
    await settle(250);
    expect(document.querySelectorAll("[role=option]")).toHaveLength(1);
    await click(byTestId(document.body, "fb-back"));
    await view.rerender(browser());
    expect(body().scrollTop).toBe(5000);
    expect((byTestId(document.body, "fb-search-input") as HTMLInputElement).value).toBe("");
  });
});

describe("crossing the window threshold", () => {
  it.each(["list", "icons"] as const)("%s: 100 → 101 → 100 entries keeps DOM focus on the option", async (mode) => {
    view = await mount(browser({ entries: entriesOf(100), view: mode }));
    await key(mode === "icons" ? "ArrowRight" : "ArrowDown");
    await key("End");
    const focused = document.activeElement;
    expect(focusedKey()).toBe("/big/f-0099.log");
    await view.rerender(browser({ entries: entriesOf(101), view: mode }));
    expect(list().hasAttribute("data-file-window")).toBe(true);
    expect(document.activeElement).toBe(focused);
    await view.rerender(browser({ entries: entriesOf(100), view: mode }));
    expect(list().hasAttribute("data-file-window")).toBe(false);
    expect(document.activeElement).toBe(focused);
    expect((focused as HTMLElement).style.position).toBe("");
  });
});

describe("icon paging", () => {
  it("counts the grid gap in the row pitch", () => {
    expect(pageRows(500, 0, 100, 4)).toBe(4);
    expect(pageRows(500, 0, 100)).toBe(5);
  });

  it("pageStep reads the listbox row gap", () => {
    const scroller = document.createElement("div");
    scroller.dataset.part = "file-body";
    const grid = document.createElement("div");
    grid.style.rowGap = "4px";
    const tile = document.createElement("div");
    tile.setAttribute("data-file-key", "/a");
    grid.append(tile);
    scroller.append(grid);
    document.body.append(scroller);
    Object.defineProperty(scroller, "clientHeight", { configurable: true, value: 500 });
    Object.defineProperty(tile, "offsetHeight", { configurable: true, value: 100 });
    expect(pageStep(grid)).toBe(4);
    scroller.remove();
  });
});

describe("folder fade", () => {
  function inPolicy(level: "default" | "none", path: string): ReactNode {
    return (
      <MotionPolicy level={level} wrapper={false} mirrorToDocument={false}>
        {browser({ path, entries: SMALL })}
      </MotionPolicy>
    );
  }
  const folder = () => document.querySelector("[data-part='file-folder']") as HTMLElement;

  it("drops the fade class when a context-only policy turns to none mid-fade", async () => {
    view = await mount(inPolicy("default", "/a"));
    expect(folder().className).not.toContain("easy-motion-fade");
    await view.rerender(inPolicy("default", "/b"));
    expect(folder().className).toContain("easy-motion-fade");
    await view.rerender(inPolicy("none", "/b"));
    expect(folder().className).not.toContain("easy-motion-fade");
  });
});
