// @vitest-environment happy-dom
/**
 * User risk: 截图只能先存盘再选文件;粘贴绕过校验(超大 / 类型不符照样上传);关掉粘贴后仍被接管;
 * 粘贴纯文本被吞掉。
 */
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { byTestId, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { AttachmentField, type AttachmentFieldProps, type AttachmentItem } from "./attachment-field";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

function fileOf(name: string, size: number, type: string): File {
  const file = new File(["x"], name, { type });
  Object.defineProperty(file, "size", { value: size });
  return file;
}

type Carrier = "files" | "items" | "text";

function pasteEvent(files: File[], carrier: Carrier = "files"): Event {
  const event = new Event("paste", { bubbles: true, cancelable: true });
  const fileItems = files.map((file) => ({ kind: "file", getAsFile: () => file }));
  const data = {
    files: carrier === "files" ? files : [],
    items: carrier === "text" ? [{ kind: "string", getAsFile: () => null }] : fileItems,
  };
  Object.defineProperty(event, "clipboardData", { value: data });
  return event;
}

async function pasteOn(target: Element, event: Event): Promise<Event> {
  await act(async () => {
    target.dispatchEvent(event);
  });
  await settle();
  return event;
}

function mountField(extra: Partial<AttachmentFieldProps> = {}) {
  const onUpload = vi.fn(async (file: File): Promise<AttachmentItem> => ({ id: file.name, name: file.name, size: file.size, mime: file.type }));
  const onChange = vi.fn();
  const node = <AttachmentField testId="af" items={[]} onChange={onChange} onUpload={onUpload} locale="en" {...extra} />;
  return { node, onUpload, onChange };
}

describe("AttachmentField 粘贴添加", () => {
  it("字段内控件有焦点时粘贴文件 → 与拖拽同一条上传路径", async () => {
    const { node, onUpload, onChange } = mountField();
    view = await mount(node);
    const shot = fileOf("image.png", 1024, "image/png");
    const event = await pasteOn(byTestId(view.host, "af-add"), pasteEvent([shot]));
    expect(event.defaultPrevented).toBe(true);
    expect(onUpload).toHaveBeenCalledTimes(1);
    expect(onUpload.mock.calls[0]![0]).toBe(shot);
    expect(onChange).toHaveBeenCalledWith([expect.objectContaining({ name: "image.png" })]);
  });

  it("剪贴板只在 items 里给文件(截图)也能收下", async () => {
    const { node, onUpload } = mountField();
    view = await mount(node);
    await pasteOn(byTestId(view.host, "af"), pasteEvent([fileOf("clip.png", 10, "image/png")], "items"));
    expect(onUpload).toHaveBeenCalledTimes(1);
  });

  it("粘贴同样过 accept / maxBytes 校验并报原因", async () => {
    const { node, onUpload } = mountField({ accept: ".pdf" });
    view = await mount(node);
    await pasteOn(byTestId(view.host, "af-add"), pasteEvent([fileOf("image.png", 1024, "image/png")]));
    expect(onUpload).not.toHaveBeenCalled();
    expect(byTestId(view.host, "af-error").textContent).toBe("File type not supported");
  });

  it("纯文本粘贴不接管", async () => {
    const { node, onUpload } = mountField();
    view = await mount(node);
    const event = await pasteOn(byTestId(view.host, "af-add"), pasteEvent([], "text"));
    expect(event.defaultPrevented).toBe(false);
    expect(onUpload).not.toHaveBeenCalled();
  });

  it("paste={false} 关闭;只读态不接收", async () => {
    const off = mountField({ paste: false });
    view = await mount(off.node);
    const event = await pasteOn(byTestId(view.host, "af-add"), pasteEvent([fileOf("a.png", 10, "image/png")]));
    expect(event.defaultPrevented).toBe(false);
    expect(off.onUpload).not.toHaveBeenCalled();
    await view.unmount();
    const readOnly = mountField({ disabled: true, items: [{ id: "x", name: "x.pdf", size: 1, mime: "application/pdf" }] });
    view = await mount(readOnly.node);
    await pasteOn(byTestId(view.host, "af"), pasteEvent([fileOf("a.png", 10, "image/png")]));
    expect(readOnly.onUpload).not.toHaveBeenCalled();
  });
});
