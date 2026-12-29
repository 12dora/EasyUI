// @vitest-environment happy-dom
/**
 * User risk: while the host's listing is in flight the user navigates again (folder, crumb, up, history),
 * opens a stale file, drops / picks an upload into the wrong folder, or types into a search that is about to reset.
 */
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, input, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { FileBrowser, type FileBrowserProps, type FileEntry } from "./index";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ENTRIES: FileEntry[] = [
  { key: "/r/docs", name: "docs", kind: "dir" },
  { key: "/r/a.txt", name: "a.txt", kind: "file", size: 1024 },
];

let view: MountedView | null = null;
let onNavigate = vi.fn();
let onOpenFile = vi.fn();
let onUpload = vi.fn();

beforeEach(() => {
  installReducedMotion(false);
  onNavigate = vi.fn();
  onOpenFile = vi.fn();
  onUpload = vi.fn();
});
afterEach(async () => {
  await view?.unmount();
  view = null;
});

function browser(extra: Partial<FileBrowserProps> = {}): ReactNode {
  return (
    <FileBrowser
      testId="fb"
      locale="zh-CN"
      path="/r"
      crumbs={[{ label: "根", path: "/" }, { label: "r", path: "/r" }]}
      entries={ENTRIES}
      parentPath="/"
      onNavigate={onNavigate}
      onOpenFile={onOpenFile}
      onUpload={onUpload}
      touch={false}
      height={300}
      {...extra}
    />
  );
}

const item = (key: string) => byTestId(document.body, `fb-item-${key}`);
const button = (testId: string) => byTestId(document.body, testId) as HTMLButtonElement;

async function fire(element: Element, event: Event): Promise<Event> {
  await act(async () => {
    element.dispatchEvent(event);
  });
  return event;
}

const keyDown = (value: string, init: KeyboardEventInit = {}) => new KeyboardEvent("keydown", { key: value, bubbles: true, cancelable: true, ...init });
const optionKeys = () => [...document.querySelectorAll("[role=option]")].map((node) => node.getAttribute("data-file-key"));

function dragWith(type: string, entry: object, files: File[]): Event {
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(event, "dataTransfer", { value: { types: ["Files"], items: [{ kind: "file", webkitGetAsEntry: () => entry }], files, dropEffect: "copy" } });
  return event;
}

function fileDrag(type: string): Event {
  const file = new File(["x"], "new.txt");
  return dragWith(type, { isFile: true, isDirectory: false, name: "new.txt", file: (ok: (f: File) => void) => ok(file) }, [file]);
}

/** A dropped folder whose first `readEntries` batch arrives only when the test calls `release()`. */
function deferredFolder() {
  const file = new File(["x"], "inner.txt");
  const child = { isFile: true, isDirectory: false, name: "inner.txt", file: (ok: (f: File) => void) => ok(file) };
  let release: () => void = () => undefined;
  let calls = 0;
  const readEntries = (ok: (entries: object[]) => void) => {
    calls += 1;
    if (calls > 1) ok([]);
    else release = () => ok([child]);
  };
  const folder = { isFile: false, isDirectory: true, name: "photos", createReader: () => ({ readEntries }) };
  return { event: dragWith("drop", folder, []), release: () => release() };
}

describe("FileBrowser disabled", () => {
  it("disables refresh and does not call onRefresh on click", async () => {
    const onRefresh = vi.fn();
    view = await mount(browser({ disabled: true, onRefresh }));
    expect(button("fb-refresh").disabled).toBe(true);
    await click(button("fb-refresh"));
    expect(onRefresh).not.toHaveBeenCalled();
    const viewSwitch = byTestId(document.body, "fb-view");
    expect(viewSwitch.getAttribute("aria-disabled")).toBe("true");
    for (const option of viewSwitch.querySelectorAll("button")) {
      expect((option as HTMLButtonElement).disabled).toBe(true);
    }
  });

  it("blocks folder / file open, keyboard up, crumbs, search and upload pickers", async () => {
    view = await mount(browser({ disabled: true }));
    expect(byTestId(document.body, "fb").getAttribute("data-disabled")).toBe("true");
    await fire(item("/r/docs"), new MouseEvent("dblclick", { bubbles: true }));
    await fire(item("/r/a.txt"), new MouseEvent("dblclick", { bubbles: true }));
    const list = byTestId(document.body, "fb-items");
    await fire(list, keyDown("Backspace"));
    await click(button("fb-path-crumb-0"));
    expect(onNavigate).not.toHaveBeenCalled();
    expect(onOpenFile).not.toHaveBeenCalled();
    expect(button("fb-up").disabled).toBe(true);
    expect(button("fb-back").disabled).toBe(true);
    expect(button("fb-path-crumb-0").disabled).toBe(true);
    expect((byTestId(document.body, "fb-search-input") as HTMLInputElement).disabled).toBe(true);
    expect(button("fb-upload-files").disabled).toBe(true);
    expect(button("fb-upload-folder").disabled).toBe(true);
  });

  it("history: Back available before the lock, inert (button and Alt+Left) while locked", async () => {
    view = await mount(browser());
    await view.rerender(browser({ path: "/r/docs" }));
    expect(button("fb-back").disabled).toBe(false);
    await view.rerender(browser({ path: "/r/docs", disabled: true }));
    expect(button("fb-back").disabled).toBe(true);
    await click(button("fb-back"));
    await fire(byTestId(document.body, "fb-items"), keyDown("ArrowLeft", { altKey: true }));
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it("selection keeps working while disabled", async () => {
    view = await mount(browser({ disabled: true }));
    await click(item("/r/a.txt"));
    expect(item("/r/a.txt").getAttribute("aria-selected")).toBe("true");
  });

  it("touch: taps on a file and on a folder name select the row instead of opening", async () => {
    view = await mount(browser({ disabled: true, touch: true }));
    await click(item("/r/a.txt"));
    const name = item("/r/docs").querySelector("[data-part=file-name]") as HTMLElement;
    await click(name);
    expect(onOpenFile).not.toHaveBeenCalled();
    expect(onNavigate).not.toHaveBeenCalled();
    expect(item("/r/a.txt").getAttribute("aria-selected")).toBe("true");
    expect(item("/r/docs").getAttribute("aria-selected")).toBe("true");
  });

  it("a search debounce pending at lock time is dropped", async () => {
    view = await mount(browser());
    await input(byTestId(document.body, "fb-search-input") as HTMLInputElement, "a.");
    await view.rerender(browser({ disabled: true }));
    await settle(250);
    expect(optionKeys()).toEqual(["/r/docs", "/r/a.txt"]);
    expect((byTestId(document.body, "fb-search-input") as HTMLInputElement).value).toBe("");
  });

  it("a file drop is swallowed without overlay or upload", async () => {
    view = await mount(browser({ disabled: true }));
    const body = byTestId(document.body, "fb-body");
    await fire(body, fileDrag("dragenter"));
    expect(document.querySelector("[data-test-id='fb-drop']")).toBeNull();
    const over = await fire(body, fileDrag("dragover"));
    expect(over.defaultPrevented).toBe(true);
    const drop = await fire(body, fileDrag("drop"));
    await settle(10);
    expect(drop.defaultPrevented).toBe(true);
    expect(onUpload).not.toHaveBeenCalled();
  });

  it("a file drop on the locked panel is refused even without onUpload", async () => {
    view = await mount(browser({ disabled: true, onUpload: undefined }));
    for (const target of [byTestId(document.body, "fb"), byTestId(document.body, "fb-body"), byTestId(document.body, "fb-toolbar")]) {
      expect((await fire(target, fileDrag("dragover"))).defaultPrevented).toBe(true);
      expect((await fire(target, fileDrag("drop"))).defaultPrevented).toBe(true);
    }
  });

  it("a folder expansion still in flight when the panel locks never uploads", async () => {
    view = await mount(browser());
    const folder = deferredFolder();
    await fire(byTestId(document.body, "fb-body"), folder.event);
    await view.rerender(browser({ disabled: true }));
    await act(async () => folder.release());
    await settle(10);
    expect(onUpload).not.toHaveBeenCalled();
  });

  it("re-enabling restores navigation and drop", async () => {
    view = await mount(browser({ disabled: true }));
    await view.rerender(browser({ disabled: false }));
    expect(byTestId(document.body, "fb").hasAttribute("data-disabled")).toBe(false);
    await fire(item("/r/docs"), new MouseEvent("dblclick", { bubbles: true }));
    expect(onNavigate).toHaveBeenLastCalledWith("/r/docs");
    await fire(byTestId(document.body, "fb-items"), keyDown("Backspace"));
    expect(onNavigate).toHaveBeenLastCalledWith("/");
    const body = byTestId(document.body, "fb-body");
    await fire(body, fileDrag("dragenter"));
    expect(byTestId(document.body, "fb-drop")).toBeTruthy();
    await fire(body, fileDrag("drop"));
    await settle(10);
    expect(onUpload).toHaveBeenCalledTimes(1);
  });
});
