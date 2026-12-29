// @vitest-environment happy-dom
/**
 * User risk: a folder with thousands of files mounts every row (scroll jank on a phone), keyboard users lose the
 * focused row once it is outside the mounted window, typing a name does not jump to it, and small folders change.
 */
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { FILE_WINDOW_THRESHOLD } from "./file-window";
import { FileBrowser, type FileBrowserProps, type FileEntry } from "./index";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const pad = (n: number) => String(n).padStart(4, "0");
const MANY: FileEntry[] = Array.from({ length: 1000 }, (_, i) => ({ key: `/big/f-${pad(i)}.log`, name: `f-${pad(i)}.log`, kind: "file", size: 100 + i }));
const SMALL: FileEntry[] = [
  { key: "/r/docs", name: "docs", kind: "dir" },
  { key: "/r/apple.txt", name: "apple.txt", kind: "file", size: 1 },
  { key: "/r/apricot.txt", name: "apricot.txt", kind: "file", size: 2 },
  { key: "/r/banana.txt", name: "banana.txt", kind: "file", size: 3 },
  { key: "/r/avocado.txt", name: "avocado.txt", kind: "file", size: 4 },
];

let view: MountedView | null = null;

beforeEach(() => {
  installReducedMotion(false);
});
afterEach(async () => {
  await view?.unmount();
  view = null;
});

function browser(extra: Partial<FileBrowserProps> = {}): ReactNode {
  return <FileBrowser testId="fb" locale="zh-CN" path="/r" crumbs={[{ label: "r", path: "/r" }]} entries={SMALL} onNavigate={vi.fn()} touch={false} height={300} {...extra} />;
}

const options = () => [...document.querySelectorAll<HTMLElement>("[role=option]")];
const list = () => byTestId(document.body, "fb-items");
const focusedKey = () => (document.activeElement as HTMLElement | null)?.getAttribute("data-file-key");
const selectedKeys = () => options().filter((node) => node.getAttribute("aria-selected") === "true").map((node) => node.getAttribute("data-file-key"));

async function key(value: string, init: KeyboardEventInit = {}): Promise<void> {
  await act(async () => {
    list().dispatchEvent(new KeyboardEvent("keydown", { key: value, bubbles: true, cancelable: true, ...init }));
  });
}

describe("FileBrowser windowing", () => {
  it("mounts only a window of rows for 1000 entries, with set size / position", async () => {
    view = await mount(browser({ entries: MANY, path: "/big" }));
    await settle(30);
    const mounted = options();
    expect(mounted.length).toBeGreaterThan(0);
    expect(mounted.length).toBeLessThan(FILE_WINDOW_THRESHOLD);
    expect(list().hasAttribute("data-file-window")).toBe(true);
    expect(list().getAttribute("role")).toBe("listbox");
    expect(mounted[0]!.getAttribute("data-file-key")).toBe("/big/f-0000.log");
    expect(mounted[0]!.getAttribute("aria-setsize")).toBe("1000");
    expect(mounted[0]!.getAttribute("aria-posinset")).toBe("1");
    expect(mounted.filter((node) => node.tabIndex === 0)).toHaveLength(1);
  });

  it("End focuses and mounts the last entry; Home returns to the first", async () => {
    view = await mount(browser({ entries: MANY, path: "/big" }));
    await key("ArrowDown");
    await key("End");
    expect(focusedKey()).toBe("/big/f-0999.log");
    const last = byTestId(document.body, "fb-item-/big/f-0999.log");
    expect(last.getAttribute("aria-posinset")).toBe("1000");
    expect(last.tabIndex).toBe(0);
    expect(selectedKeys()).toEqual(["/big/f-0999.log"]);
    expect(options().length).toBeLessThan(FILE_WINDOW_THRESHOLD);
    await key("Home");
    expect(focusedKey()).toBe("/big/f-0000.log");
  });

  it("Shift+End selects the whole range although most rows are not mounted", async () => {
    view = await mount(browser({ entries: MANY, path: "/big", onSelectionChange: vi.fn() }));
    await key("ArrowDown");
    await key("End", { shiftKey: true });
    expect(byTestId(document.body, "fb-status").textContent).toContain("已选 1000 项");
  });

  it("icon view windows by grid rows and keeps the focused tile mounted", async () => {
    view = await mount(browser({ entries: MANY, path: "/big", view: "icons" }));
    expect(list().hasAttribute("data-file-window")).toBe(true);
    expect(options().length).toBeLessThan(FILE_WINDOW_THRESHOLD);
    await key("ArrowRight");
    await key("End");
    expect(focusedKey()).toBe("/big/f-0999.log");
  });

  it("a small folder renders every entry as before: no window, no set size", async () => {
    view = await mount(browser());
    expect(options()).toHaveLength(SMALL.length);
    expect(list().hasAttribute("data-file-window")).toBe(false);
    expect([...list().children].every((child) => child.getAttribute("role") === "option")).toBe(true);
    expect(options().some((node) => node.hasAttribute("aria-setsize") || node.hasAttribute("aria-posinset"))).toBe(false);
  });
});

describe("FileBrowser typeahead", () => {
  it("typed prefix jumps to the matching entry and selects it", async () => {
    view = await mount(browser());
    await key("b");
    expect(focusedKey()).toBe("/r/banana.txt");
    expect(selectedKeys()).toEqual(["/r/banana.txt"]);
    await settle(550);
    await key("a");
    await key("p");
    await key("r");
    expect(focusedKey()).toBe("/r/apricot.txt");
  });

  it("repeating one letter cycles through the entries starting with it", async () => {
    view = await mount(browser());
    await key("a");
    expect(focusedKey()).toBe("/r/apple.txt");
    await key("a");
    expect(focusedKey()).toBe("/r/apricot.txt");
    await key("a");
    expect(focusedKey()).toBe("/r/avocado.txt");
  });

  it("reaches an unmounted entry of a windowed folder", async () => {
    view = await mount(browser({ entries: MANY, path: "/big" }));
    for (const char of "f-0750") await key(char);
    expect(focusedKey()).toBe("/big/f-0750.log");
  });

  it("ignores IME composition keys and modifier chords", async () => {
    view = await mount(browser());
    await key("b", { isComposing: true });
    await key("b", { keyCode: 229 });
    await key("b", { ctrlKey: true });
    expect(selectedKeys()).toEqual([]);
  });
});
