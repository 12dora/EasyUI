// @vitest-environment happy-dom
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

// 测试专用:复用 enterprise 层的挂载工具(仅测试期依赖)。
import { click, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";

import { toast } from "../toast";
import { UiLocaleProvider } from "../ui-locale";
import { CopyButton } from "./copy-button";
import { CopySelectDialog } from "./copy-select-dialog";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
// 手动复制对话框是 React.lazy:先载入模块缓存,失败用例里 settle 后即可断言。
beforeAll(async () => {
  await import("./copy-select-dialog");
});
afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.restoreAllMocks();
});

function stubClipboard(writeText: (t: string) => Promise<void>) {
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
}

function failEverything() {
  stubClipboard(async () => Promise.reject(new Error("denied")));
  Object.defineProperty(document, "execCommand", { value: () => false, configurable: true });
}

describe("CopyButton", () => {
  it("copies via navigator.clipboard and shows 已复制, then resets", async () => {
    const writeText = vi.fn(async () => undefined);
    stubClipboard(writeText);
    const onCopied = vi.fn();
    view = await mount(<CopyButton text="HT-2026-118" resetMs={1000} onCopied={onCopied} testId="cp" />);
    const btn = view.host.querySelector('[data-test-id="cp"]') as HTMLElement;
    expect(btn.textContent).toContain("复制");
    await click(btn);
    await settle(0);
    expect(writeText).toHaveBeenCalledWith("HT-2026-118");
    expect(onCopied).toHaveBeenCalledWith("HT-2026-118");
    expect(btn.textContent).toContain("已复制");
    expect(btn.getAttribute("data-copied")).toBe("true");
    // 成功态保持 1 秒:满载跑全量时 30ms 会在断言之前就复位(偶发失败)。
    await settle(1050);
    expect(btn.getAttribute("data-copied")).toBeNull();
  });

  it("falls back to execCommand when the clipboard API rejects", async () => {
    stubClipboard(async () => Promise.reject(new Error("denied")));
    const exec = vi.fn(() => true);
    Object.defineProperty(document, "execCommand", { value: exec, configurable: true });
    view = await mount(<CopyButton text="abc" testId="cp" />);
    await click(view.host.querySelector('[data-test-id="cp"]') as HTMLElement);
    await settle(0);
    expect(exec).toHaveBeenCalledWith("copy");
    expect(view.host.querySelector('[data-test-id="cp"]')?.getAttribute("data-copied")).toBe("true");
  });

  it("opens the manual-copy dialog with the text selected when every path fails (default)", async () => {
    failEverything();
    const error = vi.spyOn(toast, "error");
    const onError = vi.fn();
    view = await mount(<CopyButton text={"line 1\nline 2"} onError={onError} testId="cp" />);
    await click(view.host.querySelector('[data-test-id="cp"]') as HTMLElement);
    await settle(50);
    const area = document.querySelector('[data-test-id="cp-select-text"]') as HTMLTextAreaElement;
    expect(area).not.toBeNull();
    expect(area.value).toBe("line 1\nline 2");
    expect(area.readOnly).toBe(true);
    expect(area.selectionStart).toBe(0);
    expect(area.selectionEnd).toBe(area.value.length);
    expect(document.body.textContent).toContain("请手动复制");
    expect(onError).toHaveBeenCalledTimes(1);
    expect(error).not.toHaveBeenCalled();
  });

  it('fallback="toast" shows an error toast instead of the dialog', async () => {
    failEverything();
    const error = vi.spyOn(toast, "error");
    view = await mount(<CopyButton text="abc" fallback="toast" testId="cp" />);
    await click(view.host.querySelector('[data-test-id="cp"]') as HTMLElement);
    await settle(0);
    expect(error).toHaveBeenCalledWith("复制失败");
    expect(document.querySelector('[data-test-id="cp-select-text"]')).toBeNull();
  });

  it('fallback="none" only calls onError', async () => {
    failEverything();
    const error = vi.spyOn(toast, "error");
    const onError = vi.fn();
    view = await mount(<CopyButton text="abc" fallback="none" onError={onError} testId="cp" />);
    await click(view.host.querySelector('[data-test-id="cp"]') as HTMLElement);
    await settle(0);
    expect(onError).toHaveBeenCalledTimes(1);
    expect(error).not.toHaveBeenCalled();
    expect(document.querySelector('[data-test-id="cp-select-text"]')).toBeNull();
  });

  it("onUncopyable replaces the built-in dialog", async () => {
    failEverything();
    const onUncopyable = vi.fn();
    view = await mount(<CopyButton text="abc" onUncopyable={onUncopyable} testId="cp" />);
    await click(view.host.querySelector('[data-test-id="cp"]') as HTMLElement);
    await settle(0);
    expect(onUncopyable).toHaveBeenCalledWith("abc");
    expect(document.querySelector('[data-test-id="cp-select-text"]')).toBeNull();
  });

  it("uses English labels under UiLocaleProvider and names icon-only buttons", async () => {
    view = await mount(
      <UiLocaleProvider locale="en">
        <CopyButton text="abc" iconOnly testId="cp" />
      </UiLocaleProvider>,
    );
    expect(view.host.querySelector('[data-test-id="cp"]')?.getAttribute("aria-label")).toBe("Copy");
  });
});

describe("CopySelectDialog", () => {
  it("renders English labels and clamps rows", async () => {
    view = await mount(<CopySelectDialog text="x" onClose={() => undefined} locale="en" testId="copy-select" />);
    await settle(0);
    const area = document.querySelector('[data-test-id="copy-select-text"]') as HTMLTextAreaElement;
    expect(area.getAttribute("rows")).toBe("2");
    expect(document.body.textContent).toContain("Copy manually");
    expect(document.body.textContent).toContain("⌘+C");
  });

  it("shows the keyboard hint on fine pointers and the long-press hint on coarse pointers", async () => {
    view = await mount(<CopySelectDialog text="abc" onClose={() => undefined} />);
    await settle(0);
    const [keys, touch] = Array.from(document.querySelectorAll('[data-part="copy-select-hint"] span'));
    expect(keys.textContent).toContain("Ctrl+C");
    expect(keys.getAttribute("class")).toContain("[@media(pointer:coarse)]:hidden");
    expect(touch.textContent).toBe("文字已选中，长按选择“复制”");
    expect(touch.getAttribute("class")).toContain("hidden [@media(pointer:coarse)]:inline");
  });

  it("selects via setSelectionRange as well (iOS)", async () => {
    const range = vi.spyOn(HTMLTextAreaElement.prototype, "setSelectionRange");
    view = await mount(<CopySelectDialog text="hello" onClose={() => undefined} />);
    await settle(50);
    expect(range).toHaveBeenCalledWith(0, 5);
  });
});

describe("CopyButton 手动复制对话框分包加载失败", () => {
  afterEach(() => {
    vi.doUnmock("./copy-select-dialog");
    vi.resetModules();
  });

  it("改弹「复制失败」并关掉对话框;下次复制失败重新加载,页面不崩", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.resetModules();
    vi.doMock("./copy-select-dialog", () => {
      throw new Error("ChunkLoadError");
    });
    const { CopyButton: FreshCopyButton } = await import("./copy-button");
    const { toast: freshToast } = await import("../toast");
    const error = vi.spyOn(freshToast, "error");
    failEverything();
    view = await mount(<FreshCopyButton text="abc" testId="cp" />);
    const button = view.host.querySelector('[data-test-id="cp"]') as HTMLElement;
    await click(button);
    await settle(50);
    expect(error).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledWith("复制失败");
    expect(document.querySelector('[data-test-id="cp-select-text"]')).toBeNull();
    expect(view.host.querySelector('[data-test-id="cp"]')).not.toBeNull();
    await click(button);
    await settle(50);
    expect(error).toHaveBeenCalledTimes(2);
  });
});
