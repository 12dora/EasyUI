// @vitest-environment happy-dom
/**
 * User risk: 钉钉 / iOS WebView 里 display:none 的文件框点了没反应;选同一个文件第二次不触发;
 * 禁用态还能弹出选择器。
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { byTestId, change, click, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { useNativeFilePicker, type NativeFilePickerOptions } from "./use-native-file-picker";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.restoreAllMocks();
});

function Harness(props: NativeFilePickerOptions) {
  const picker = useNativeFilePicker(props);
  return (
    <div>
      <button type="button" onClick={picker.open} data-test-id="open">open</button>
      <input {...picker.inputProps} data-test-id="file" />
    </div>
  );
}

async function pick(input: HTMLInputElement, files: File[]) {
  Object.defineProperty(input, "files", { configurable: true, value: files });
  await change(input);
}

describe("useNativeFilePicker", () => {
  it("open() clicks a visually hidden (not display:none) input", async () => {
    const clickSpy = vi.spyOn(HTMLInputElement.prototype, "click").mockImplementation(() => undefined);
    view = await mount(<Harness onPicked={() => undefined} accept="image/*" />);
    const input = byTestId(view.host, "file") as HTMLInputElement;
    expect(input.type).toBe("file");
    expect(input.accept).toBe("image/*");
    expect(input.hidden).toBe(false);
    expect(input.style.display).not.toBe("none");
    expect(input.style.opacity).toBe("0");
    expect(input.style.position).toBe("absolute");
    expect(input.style.width).toBe("1px");
    expect(input.style.overflow).toBe("hidden");
    expect(input.tabIndex).toBe(-1);
    expect(input.getAttribute("aria-hidden")).toBe("true");
    await click(byTestId(view.host, "open"));
    expect(clickSpy).toHaveBeenCalledTimes(1);
  });

  it("passes a real array and clears value so the same file can be re-picked", async () => {
    const onPicked = vi.fn();
    view = await mount(<Harness onPicked={onPicked} multiple />);
    const input = byTestId(view.host, "file") as HTMLInputElement;
    expect(input.multiple).toBe(true);
    const a = new File(["a"], "a.png", { type: "image/png" });
    const b = new File(["b"], "b.png", { type: "image/png" });
    await pick(input, [a, b]);
    expect(onPicked).toHaveBeenCalledTimes(1);
    const files = onPicked.mock.calls[0]![0] as File[];
    expect(Array.isArray(files)).toBe(true);
    expect(files).toEqual([a, b]);
    expect(input.value).toBe("");
    await pick(input, [a]);
    expect(onPicked).toHaveBeenCalledTimes(2);
  });

  it("lets callers keep the input in the a11y tree", async () => {
    view = await mount(<Harness onPicked={() => undefined} ariaHidden={false} />);
    expect(byTestId(view.host, "file").hasAttribute("aria-hidden")).toBe(false);
  });

  it("open() is a no-op when disabled", async () => {
    const clickSpy = vi.spyOn(HTMLInputElement.prototype, "click").mockImplementation(() => undefined);
    view = await mount(<Harness onPicked={() => undefined} disabled />);
    expect((byTestId(view.host, "file") as HTMLInputElement).disabled).toBe(true);
    await click(byTestId(view.host, "open"));
    expect(clickSpy).not.toHaveBeenCalled();
  });
});
