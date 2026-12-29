// @vitest-environment happy-dom
/**
 * User risk: Esc inside a SlideOver closes the whole panel instead of clearing the selection;
 * actions run on items the search hid; an unreadable dropped file fails silently; history drifts from the
 * shown folder when the host refuses a navigation; marquee hit testing / auto-scroll is wrong.
 */
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { SlideOver } from "../primitives/slide-over";
import { FileBrowser, type FileBrowserProps, type FileEntry } from "./index";
import { edgeScrollStep, hitKeys, MARQUEE_EDGE } from "./use-marquee";
import { historyArrive } from "./use-file-history";
import { historyGo, historyInit, historyVisit } from "./file-browser-model";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ENTRIES: FileEntry[] = [
  { key: "/r/a.txt", name: "a.txt", kind: "file", size: 1024 },
  { key: "/r/b.txt", name: "b.txt", kind: "file", size: 2048 },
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
  return <FileBrowser testId="fb" locale="zh-CN" path="/r" crumbs={[{ label: "r", path: "/r" }]} entries={ENTRIES} onNavigate={onNavigate} height={300} {...extra} />;
}

const item = (key: string) => byTestId(document.body, `fb-item-${key}`);
const selected = () => [...document.querySelectorAll("[role=option][aria-selected=true]")].map((node) => node.getAttribute("data-file-key"));

async function key(element: Element, value: string): Promise<void> {
  await act(async () => {
    element.dispatchEvent(new KeyboardEvent("keydown", { key: value, bubbles: true, cancelable: true }));
  });
}

describe("Esc inside a SlideOver", () => {
  it("first Esc clears the selection, the next one closes the panel", async () => {
    const onClose = vi.fn();
    view = await mount(
      <SlideOver open onClose={onClose} label="文件" testId="sheet">
        {browser()}
      </SlideOver>,
    );
    await click(item("/r/a.txt"));
    await act(async () => {
      item("/r/a.txt").focus();
    });
    await settle(0);
    expect(selected()).toEqual(["/r/a.txt"]);
    await key(item("/r/a.txt"), "Escape");
    expect(selected()).toEqual([]);
    expect(onClose).not.toHaveBeenCalled();
    await settle(0);
    await key(document.activeElement ?? document, "Escape");
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe("search prunes the selection", () => {
  it("hidden items leave the selection; status and actions see only shown ones", async () => {
    const onRun = vi.fn();
    view = await mount(browser({ actions: [{ key: "dl", label: "下载", primary: true, onRun }] }));
    await click(item("/r/a.txt"));
    await act(async () => {
      item("/r/b.txt").dispatchEvent(new MouseEvent("click", { bubbles: true, shiftKey: true }));
    });
    expect(selected()).toHaveLength(2);
    const input = byTestId(document.body, "fb-search-input") as HTMLInputElement;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, "b.");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await settle(200);
    expect(selected()).toEqual(["/r/b.txt"]);
    expect(byTestId(document.body, "fb-status").textContent).toContain("已选 1 项，共 2 KB");
    await click(byTestId(document.body, "fb-action-dl"));
    expect(onRun).toHaveBeenCalledWith([expect.objectContaining({ key: "/r/b.txt" })]);
  });
});

describe("unreadable drop", () => {
  it("reports read_failed", async () => {
    const onUploadRejected = vi.fn();
    const onUpload = vi.fn();
    view = await mount(browser({ onUpload, onUploadRejected }));
    const broken = { isFile: true, isDirectory: false, name: "x", file: (_ok: unknown, fail: (error: unknown) => void) => fail(new Error("denied")) };
    const event = new Event("drop", { bubbles: true, cancelable: true });
    Object.defineProperty(event, "dataTransfer", { value: { types: ["Files"], items: [{ kind: "file", webkitGetAsEntry: () => broken }], files: [] } });
    await act(async () => {
      byTestId(document.body, "fb-body").dispatchEvent(event);
    });
    await settle(10);
    expect(onUploadRejected).toHaveBeenCalledWith("read_failed");
    expect(onUpload).not.toHaveBeenCalled();
  });
});

describe("history commits on arrival", () => {
  it("a refused back leaves the history where the shown folder is", async () => {
    view = await mount(browser());
    await view.rerender(browser({ path: "/r/docs" }));
    await click(byTestId(document.body, "fb-back"));
    expect(onNavigate).toHaveBeenLastCalledWith("/r");
    // Host refused: path stays /r/docs, so back is still possible and there is nothing forward.
    expect((byTestId(document.body, "fb-forward") as HTMLButtonElement).disabled).toBe(true);
    expect((byTestId(document.body, "fb-back") as HTMLButtonElement).disabled).toBe(false);
  });

  it("historyArrive commits a pending target, otherwise visits", () => {
    const at = historyVisit(historyInit("/"), "/a");
    const pending = historyGo(at, -1);
    expect(historyArrive(at, "/", pending)).toBe(pending);
    expect(historyArrive(at, "/x", pending).stack).toEqual(["/", "/a", "/x"]);
  });
});

describe("marquee helpers", () => {
  it("hit test against cached boxes and edge scroll steps", () => {
    const boxes = [
      { key: "a", left: 0, top: 0, width: 100, height: 20 },
      { key: "b", left: 0, top: 20, width: 100, height: 20 },
    ];
    expect(hitKeys(boxes, { left: 50, top: 10, width: 5, height: 5 })).toEqual(["a"]);
    expect(hitKeys(boxes, { left: 50, top: 15, width: 5, height: 10 })).toEqual(["a", "b"]);
    expect(edgeScrollStep(150, 0, 300)).toBe(0);
    expect(edgeScrollStep(0, 0, 300)).toBeLessThan(0);
    expect(edgeScrollStep(300 - MARQUEE_EDGE / 2, 0, 300)).toBeGreaterThan(0);
  });
});
