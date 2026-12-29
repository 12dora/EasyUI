// @vitest-environment happy-dom
/**
 * User risk: on a phone a file can never be opened (tap only toggles selection), a double-tapped action keeps
 * showing busy after the first run finished, and a non-file drop over the browser is swallowed.
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { FileBrowser, type FileBrowserAction, type FileBrowserProps, type FileEntry } from "./index";
import { useActionRunner } from "./use-file-browser-parts";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ENTRIES: FileEntry[] = [
  { key: "/r/docs", name: "docs", kind: "dir" },
  { key: "/r/a.txt", name: "a.txt", kind: "file", size: 1024 },
  { key: "/r/b.txt", name: "b.txt", kind: "file", size: 2048 },
];

let view: MountedView | null = null;
const onNavigate = vi.fn();
const onOpenFile = vi.fn();

beforeEach(() => {
  installReducedMotion(false);
  onNavigate.mockClear();
  onOpenFile.mockClear();
});
afterEach(async () => {
  await view?.unmount();
  view = null;
});

async function render(extra: Partial<FileBrowserProps> = {}): Promise<HTMLElement> {
  view = await mount(
    <FileBrowser testId="fb" locale="zh-CN" path="/r" crumbs={[{ label: "r", path: "/r" }]} entries={ENTRIES} onNavigate={onNavigate} onOpenFile={onOpenFile} height={300} {...extra} />,
  );
  return view.host;
}

const item = (host: ParentNode, key: string) => byTestId(host, `fb-item-${key}`);
const selectedKeys = (host: ParentNode) => [...host.querySelectorAll("[role=option][aria-selected=true]")].map((node) => node.getAttribute("data-file-key"));

describe("FileBrowser touch: tap opens a file", () => {
  it("with nothing selected a tap opens the file like a desktop double-click", async () => {
    const host = await render({ touch: true });
    await click(item(host, "/r/a.txt"));
    expect(onOpenFile).toHaveBeenCalledWith(ENTRIES[1]);
    expect(selectedKeys(host)).toEqual([]);
  });

  it("the check mark selects instead; once something is selected a tap toggles", async () => {
    const host = await render({ touch: true });
    await click(item(host, "/r/a.txt").querySelector("[data-part=file-check]")!);
    expect(selectedKeys(host)).toEqual(["/r/a.txt"]);
    expect(onOpenFile).not.toHaveBeenCalled();
    await click(item(host, "/r/b.txt"));
    expect(selectedKeys(host)).toEqual(["/r/a.txt", "/r/b.txt"]);
    expect(onOpenFile).not.toHaveBeenCalled();
  });

  it("the check mark is a named checkbox for assistive tech and its click does not open the file", async () => {
    const host = await render({ touch: true });
    const check = item(host, "/r/a.txt").querySelector("[data-part=file-check]")!;
    expect(check.getAttribute("role")).toBe("checkbox");
    expect(check.getAttribute("aria-checked")).toBe("false");
    expect(check.getAttribute("aria-label")).toBe("选择「a.txt」");
    expect(check.closest("[aria-hidden=true]")).toBeNull();
    await click(check);
    expect(onOpenFile).not.toHaveBeenCalled();
    expect(item(host, "/r/a.txt").querySelector("[data-part=file-check]")!.getAttribute("aria-checked")).toBe("true");
  });

  it("without onOpenFile a tap still selects (nothing to open)", async () => {
    const host = await render({ touch: true, onOpenFile: undefined });
    await click(item(host, "/r/a.txt"));
    expect(selectedKeys(host)).toEqual(["/r/a.txt"]);
  });

  it("desktop single click still only selects", async () => {
    const host = await render({ touch: false });
    await click(item(host, "/r/a.txt"));
    expect(onOpenFile).not.toHaveBeenCalled();
    expect(selectedKeys(host)).toEqual(["/r/a.txt"]);
  });
});

describe("FileBrowser action busy state", () => {
  const runner: { current: ReturnType<typeof useActionRunner> | null } = { current: null };

  function Probe() {
    runner.current = useActionRunner(ENTRIES);
    return null;
  }

  it("the same action run twice stays busy until the latest run settles", async () => {
    const releases: (() => void)[] = [];
    const action: FileBrowserAction = { key: "pull", label: "取回", onRun: () => new Promise<void>((resolve) => releases.push(resolve)) };
    view = await mount(<Probe />);
    await act(async () => {
      runner.current!.run(action);
      runner.current!.run(action);
    });
    expect(releases).toHaveLength(2);
    expect(runner.current!.busyKey).toBe("pull");
    await act(async () => releases[0]!());
    expect(runner.current!.busyKey).toBe("pull");
    await act(async () => releases[1]!());
    expect(runner.current!.busyKey).toBeNull();
  });

  it("an older run finishing does not clear a newer action's busy state", async () => {
    const releases: (() => void)[] = [];
    const slow = () => new Promise<void>((resolve) => releases.push(resolve));
    view = await mount(<Probe />);
    await act(async () => {
      runner.current!.run({ key: "a", label: "A", onRun: slow });
      runner.current!.run({ key: "b", label: "B", onRun: slow });
    });
    await act(async () => releases[0]!());
    expect(runner.current!.busyKey).toBe("b");
  });
});

describe("FileBrowser drop", () => {
  function dragEvent(type: string, types: string[]): Event {
    const event = new Event(type, { bubbles: true, cancelable: true });
    Object.defineProperty(event, "dataTransfer", { value: { types, items: [], files: [] } });
    return event;
  }

  it("a drop that carries no files is not prevented; a file drop is", async () => {
    const host = await render({ onUpload: vi.fn() });
    const body = byTestId(host, "fb-body");
    const text = dragEvent("drop", ["text/plain"]);
    await act(async () => {
      body.dispatchEvent(text);
    });
    expect(text.defaultPrevented).toBe(false);
    const files = dragEvent("drop", ["Files"]);
    await act(async () => {
      body.dispatchEvent(files);
    });
    expect(files.defaultPrevented).toBe(true);
  });

  it("leaving before the folder walk finishes drops the late result", async () => {
    const onUpload = vi.fn();
    const host = await render({ onUpload });
    const body = byTestId(host, "fb-body");
    let finish: (file: File) => void = () => undefined;
    const entry = { isFile: true, isDirectory: false, name: "late.txt", file: (ok: (f: File) => void) => (finish = ok) };
    const event = new Event("drop", { bubbles: true, cancelable: true });
    Object.defineProperty(event, "dataTransfer", { value: { types: ["Files"], items: [{ kind: "file", webkitGetAsEntry: () => entry }], files: [] } });
    await act(async () => {
      body.dispatchEvent(event);
    });
    await view!.unmount();
    view = null;
    await act(async () => finish(new File(["x"], "late.txt")));
    await settle(10);
    expect(onUpload).not.toHaveBeenCalled();
  });

  it("two overlapping drops both upload; the second does not cancel the first walk", async () => {
    const onUpload = vi.fn();
    const host = await render({ onUpload });
    const body = byTestId(host, "fb-body");
    const finishers: ((file: File) => void)[] = [];
    const drop = async (name: string) => {
      const entry = { isFile: true, isDirectory: false, name, file: (ok: (f: File) => void) => finishers.push(ok) };
      const event = new Event("drop", { bubbles: true, cancelable: true });
      Object.defineProperty(event, "dataTransfer", { value: { types: ["Files"], items: [{ kind: "file", webkitGetAsEntry: () => entry }], files: [] } });
      await act(async () => {
        body.dispatchEvent(event);
      });
    };
    await drop("one.txt");
    await drop("two.txt");
    await act(async () => finishers[1]!(new File(["2"], "two.txt")));
    await act(async () => finishers[0]!(new File(["1"], "one.txt")));
    await settle(10);
    expect(onUpload).toHaveBeenCalledTimes(2);
    const names = onUpload.mock.calls.map((call) => (call[0] as { file: File }[])[0]!.file.name);
    expect(names.sort()).toEqual(["one.txt", "two.txt"]);
  });
});
