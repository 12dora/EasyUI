// @vitest-environment happy-dom
/**
 * User risk: Finder habits do not work (Shift / Cmd click, arrows, Cmd+A, Esc, Enter, Backspace), the context menu
 * acts on the wrong rows, disabled actions still run, history forgets where the user came from, touch users
 * cannot multi-select.
 */
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { FileBrowser, type FileBrowserAction, type FileBrowserProps, type FileEntry } from "./index";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ENTRIES: FileEntry[] = [
  { key: "/r/docs", name: "docs", kind: "dir" },
  { key: "/r/a.txt", name: "a.txt", kind: "file", size: 1024 },
  { key: "/r/b.txt", name: "b.txt", kind: "file", size: 2048 },
  { key: "/r/c.txt", name: "c.txt", kind: "file", size: 512 },
];

let view: MountedView | null = null;
let onNavigate = vi.fn();
let onSelectionChange = vi.fn();
let onOpenFile = vi.fn();
let download = vi.fn();
let remove = vi.fn();

beforeEach(() => {
  installReducedMotion(false);
  onNavigate = vi.fn();
  onSelectionChange = vi.fn();
  onOpenFile = vi.fn();
  download = vi.fn();
  remove = vi.fn();
});
afterEach(async () => {
  await view?.unmount();
  view = null;
});

function actions(): FileBrowserAction[] {
  return [
    { key: "download", label: "下载", primary: true, enabled: (sel) => sel.length > 0, onRun: download },
    { key: "delete", label: "删除", danger: true, enabled: (sel) => (sel.some((e) => e.kind === "dir") ? "文件夹不能删除" : sel.length > 0), onRun: remove },
  ];
}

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
      onSelectionChange={onSelectionChange}
      onOpenFile={onOpenFile}
      actions={actions()}
      {...extra}
    />
  );
}

async function render(extra: Partial<FileBrowserProps> = {}): Promise<HTMLElement> {
  view = await mount(browser(extra));
  return view.host;
}

const item = (host: ParentNode, key: string) => byTestId(host, `fb-item-${key}`);
const selectedKeys = (host: ParentNode) => [...host.querySelectorAll("[role=option][aria-selected=true]")].map((node) => node.getAttribute("data-file-key"));
const status = (host: ParentNode) => byTestId(host, "fb-status").textContent ?? "";

async function mouse(element: Element, type: string, init: MouseEventInit = {}): Promise<void> {
  await act(async () => {
    element.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, ...init }));
  });
}

async function key(element: Element, value: string, init: KeyboardEventInit = {}): Promise<void> {
  await act(async () => {
    element.dispatchEvent(new KeyboardEvent("keydown", { key: value, bubbles: true, cancelable: true, ...init }));
  });
}

describe("FileBrowser selection", () => {
  it("click / Cmd+click / Shift+click like Finder, folders listed first", async () => {
    const host = await render();
    const order = [...host.querySelectorAll("[role=option]")].map((node) => node.getAttribute("data-file-key"));
    expect(order).toEqual(["/r/docs", "/r/a.txt", "/r/b.txt", "/r/c.txt"]);
    await click(item(host, "/r/a.txt"));
    expect(selectedKeys(host)).toEqual(["/r/a.txt"]);
    await mouse(item(host, "/r/c.txt"), "click", { metaKey: true });
    expect(selectedKeys(host)).toEqual(["/r/a.txt", "/r/c.txt"]);
    await mouse(item(host, "/r/a.txt"), "click", { ctrlKey: true });
    expect(selectedKeys(host)).toEqual(["/r/c.txt"]);
    // Cmd+click moved the anchor to a.txt (Finder): Shift+click c.txt ranges a..c.
    await mouse(item(host, "/r/c.txt"), "click", { shiftKey: true });
    expect(selectedKeys(host)).toEqual(["/r/a.txt", "/r/b.txt", "/r/c.txt"]);
    expect(status(host)).toContain("已选 3 项，共 3.5 KB");
    expect(onSelectionChange).toHaveBeenLastCalledWith(["/r/a.txt", "/r/b.txt", "/r/c.txt"]);
    await click(byTestId(host, "fb-body"));
    expect(selectedKeys(host)).toEqual([]);
    expect(status(host)).toContain("4 项");
  });

  it("keyboard: arrows, Shift extends, Cmd+A, Esc, Enter opens, Backspace goes up", async () => {
    const host = await render();
    const list = byTestId(host, "fb-items");
    await key(list, "ArrowDown");
    expect(selectedKeys(host)).toEqual(["/r/docs"]);
    expect(document.activeElement).toBe(item(host, "/r/docs"));
    await key(list, "ArrowDown", { shiftKey: true });
    await key(list, "ArrowDown", { shiftKey: true });
    expect(selectedKeys(host)).toEqual(["/r/docs", "/r/a.txt", "/r/b.txt"]);
    await key(list, "a", { metaKey: true });
    expect(selectedKeys(host)).toHaveLength(4);
    await key(list, "Escape");
    expect(selectedKeys(host)).toEqual([]);
    await key(list, "Home");
    await key(list, "Enter");
    expect(onNavigate).toHaveBeenLastCalledWith("/r/docs");
    await key(list, "Backspace");
    expect(onNavigate).toHaveBeenLastCalledWith("/");
  });

  it("roving tabindex: one tab stop, it follows the focused item", async () => {
    const host = await render();
    const stops = () => [...host.querySelectorAll("[role=option][tabindex='0']")].map((node) => node.getAttribute("data-file-key"));
    expect(stops()).toEqual(["/r/docs"]);
    await click(item(host, "/r/b.txt"));
    expect(stops()).toEqual(["/r/b.txt"]);
    expect(byTestId(host, "fb-items").getAttribute("aria-multiselectable")).toBe("true");
  });

  it("double-click opens folders and files", async () => {
    const host = await render();
    await mouse(item(host, "/r/a.txt"), "dblclick");
    expect(onOpenFile).toHaveBeenCalledWith(expect.objectContaining({ key: "/r/a.txt" }));
    await mouse(item(host, "/r/docs"), "dblclick");
    expect(onNavigate).toHaveBeenCalledWith("/r/docs");
  });
});

describe("FileBrowser actions", () => {
  it("toolbar action follows enabled() and runs with the selection", async () => {
    const host = await render();
    const button = byTestId(host, "fb-action-download") as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    await click(item(host, "/r/b.txt"));
    expect(button.disabled).toBe(false);
    await click(button);
    expect(download).toHaveBeenCalledWith([expect.objectContaining({ key: "/r/b.txt" })]);
  });

  it("right-click selects the row first and shows context actions with reasons", async () => {
    const host = await render();
    await click(item(host, "/r/a.txt"));
    await mouse(item(host, "/r/docs"), "contextmenu", { button: 2 });
    expect(selectedKeys(host)).toEqual(["/r/docs"]);
    const menu = byTestId(document.body, "fb-context-menu");
    const del = byTestId(menu, "fb-context-item-delete");
    expect(del.getAttribute("aria-disabled")).toBe("true");
    await click(del);
    expect(remove).not.toHaveBeenCalled();
    await click(byTestId(document.body, "fb-context-item-download"));
    expect(download).toHaveBeenCalledWith([expect.objectContaining({ key: "/r/docs" })]);
  });

  it("right-click inside a multi-selection keeps it", async () => {
    const host = await render();
    await click(item(host, "/r/a.txt"));
    await mouse(item(host, "/r/b.txt"), "click", { shiftKey: true });
    await mouse(item(host, "/r/b.txt"), "contextmenu", { button: 2 });
    await click(byTestId(document.body, "fb-context-item-delete"));
    expect(remove).toHaveBeenCalledWith([expect.objectContaining({ key: "/r/a.txt" }), expect.objectContaining({ key: "/r/b.txt" })]);
  });
});

describe("FileBrowser navigation", () => {
  it("history back / forward; a host path change drops the forward part", async () => {
    const host = await render();
    await view!.rerender(browser({ path: "/r/docs" }));
    const back = byTestId(host, "fb-back") as HTMLButtonElement;
    expect(back.disabled).toBe(false);
    await click(back);
    expect(onNavigate).toHaveBeenLastCalledWith("/r");
    await view!.rerender(browser({ path: "/r" }));
    const forward = byTestId(host, "fb-forward") as HTMLButtonElement;
    expect(forward.disabled).toBe(false);
    await click(forward);
    expect(onNavigate).toHaveBeenLastCalledWith("/r/docs");
    await view!.rerender(browser({ path: "/elsewhere" }));
    expect(forward.disabled).toBe(true);
  });

  it("crumbs, up and sorting by header", async () => {
    const host = await render();
    await click(byTestId(host, "fb-path-crumb-0"));
    expect(onNavigate).toHaveBeenLastCalledWith("/");
    await click(byTestId(host, "fb-up"));
    expect(onNavigate).toHaveBeenLastCalledWith("/");
    await click(byTestId(host, "fb-sort-size"));
    const order = () => [...host.querySelectorAll("[role=option]")].map((node) => node.getAttribute("data-file-key"));
    expect(order()).toEqual(["/r/docs", "/r/c.txt", "/r/a.txt", "/r/b.txt"]);
    await click(byTestId(host, "fb-sort-size"));
    expect(order()).toEqual(["/r/docs", "/r/b.txt", "/r/a.txt", "/r/c.txt"]);
  });

  it("search filters this folder and clears on navigate", async () => {
    const host = await render();
    const input = byTestId(host, "fb-search-input") as HTMLInputElement;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    await act(async () => {
      setter?.call(input, "b.");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await settle(200);
    expect(host.querySelectorAll("[role=option]")).toHaveLength(1);
    expect(status(host)).toContain("1 项匹配");
    await view!.rerender(browser({ path: "/r/docs" }));
    await settle(20);
    expect(host.querySelectorAll("[role=option]")).toHaveLength(4);
  });
});

describe("FileBrowser touch + upload", () => {
  it("touch: tap toggles, select-all, tapping a folder name opens it", async () => {
    const host = await render({ touch: true, onOpenFile: undefined });
    await click(item(host, "/r/a.txt"));
    await click(item(host, "/r/b.txt"));
    expect(selectedKeys(host)).toEqual(["/r/a.txt", "/r/b.txt"]);
    await click(item(host, "/r/a.txt"));
    expect(selectedKeys(host)).toEqual(["/r/b.txt"]);
    const all = byTestId(host, "fb-select-all") as HTMLInputElement;
    await act(async () => {
      all.click();
    });
    expect(selectedKeys(host)).toHaveLength(4);
    const name = item(host, "/r/docs").querySelector("[data-part=file-name]") as HTMLElement;
    await click(name);
    expect(onNavigate).toHaveBeenLastCalledWith("/r/docs");
  });

  it("drop shows the overlay and hands expanded files to onUpload", async () => {
    const onUpload = vi.fn();
    const host = await render({ onUpload });
    const body = byTestId(host, "fb-body");
    const file = new File(["x"], "new.txt");
    const dataTransfer = { types: ["Files"], items: [{ kind: "file", webkitGetAsEntry: () => ({ isFile: true, isDirectory: false, name: "new.txt", file: (ok: (f: File) => void) => ok(file) }) }], files: [file] };
    const drag = (type: string) => {
      const event = new Event(type, { bubbles: true, cancelable: true });
      Object.defineProperty(event, "dataTransfer", { value: dataTransfer });
      return event;
    };
    await act(async () => {
      body.dispatchEvent(drag("dragenter"));
    });
    expect(byTestId(host, "fb-drop").textContent).toContain("拖放到此处上传到「r」");
    await act(async () => {
      body.dispatchEvent(drag("drop"));
    });
    await settle(10);
    expect(onUpload).toHaveBeenCalledWith([{ file, relativeDir: "" }]);
    // The overlay fades out (popover exit tokens), then unmounts.
    expect(byTestId(host, "fb-drop").getAttribute("data-exiting")).toBe("true");
    await settle(200);
    expect(host.querySelector("[data-test-id='fb-drop']")).toBeNull();
    expect(byTestId(host, "fb-upload-files")).toBeTruthy();
  });
});
