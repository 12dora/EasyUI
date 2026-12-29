// @vitest-environment happy-dom
/**
 * User risk: 失败行重试绕过 maxCount,附件数超出业务上限;键盘用户点了重试 / 取消 / 移除后焦点掉到 `<body>`,
 * 读屏丢失位置、要从页首重新 Tab。
 */
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

// 测试专用:复用 enterprise 层的挂载工具(仅测试期依赖,不构成运行时的层级反向引用)。
import { byTestId, change, click, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { AttachmentField, type AttachmentItem } from "./attachment-field";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

const pdf = (name: string) => new File(["x"], name, { type: "application/pdf" });
const saved = (id: string): AttachmentItem => ({ id, name: `${id}.pdf`, size: 10, mime: "application/pdf", url: `/files/${id}` });

async function pickFiles(host: ParentNode, files: File[]): Promise<void> {
  const input = byTestId(host, "f-input") as HTMLInputElement;
  Object.defineProperty(input, "files", { configurable: true, value: files });
  await change(input);
}

/** 每次 onUpload 返回一个手动落定的 Promise。 */
function controlledUpload() {
  const calls: { file: File; resolve: (item: AttachmentItem) => void; reject: (reason: unknown) => void }[] = [];
  const onUpload = vi.fn(
    (file: File) =>
      new Promise<AttachmentItem>((resolve, reject) => {
        calls.push({ file, resolve, reject });
      }),
  );
  return { calls, onUpload };
}

async function focusAndClick(element: HTMLElement): Promise<void> {
  await act(async () => element.focus());
  await click(element);
}

describe("AttachmentField maxCount 与失败行", () => {
  it("失败行占名额:满额时再选文件被拒,重试不会突破上限", async () => {
    const upload = controlledUpload();
    const onChange = vi.fn();
    view = await mount(<AttachmentField testId="f" items={[saved("a"), saved("b")]} onChange={onChange} onUpload={upload.onUpload} maxCount={3} />);
    await pickFiles(view.host, [pdf("c.pdf")]);
    await act(async () => upload.calls[0]?.reject(new Error("boom")));
    await settle();
    expect(byTestId(view.host, "f-pending").getAttribute("data-status")).toBe("failed");

    await pickFiles(view.host, [pdf("d.pdf")]);
    expect(upload.onUpload).toHaveBeenCalledTimes(1);
    expect(byTestId(view.host, "f-error").getAttribute("role")).toBe("alert");

    await click(byTestId(view.host, "f-pending-retry"));
    expect(upload.onUpload).toHaveBeenCalledTimes(2);
    expect(upload.calls[1]?.file.name).toBe("c.pdf");
  });
});

describe("AttachmentField 焦点", () => {
  it("重试后焦点移到同一行的「取消上传」", async () => {
    const upload = controlledUpload();
    view = await mount(<AttachmentField testId="f" items={[]} onChange={vi.fn()} onUpload={upload.onUpload} />);
    await pickFiles(view.host, [pdf("c.pdf")]);
    await act(async () => upload.calls[0]?.reject(new Error("boom")));
    await settle();
    await focusAndClick(byTestId(view.host, "f-pending-retry"));
    expect(document.activeElement).toBe(byTestId(view.host, "f-pending-cancel"));
  });

  it("取消上传后焦点移到下一行;最后一行取消后回到「添加附件」", async () => {
    const upload = controlledUpload();
    view = await mount(<AttachmentField testId="f" items={[]} onChange={vi.fn()} onUpload={upload.onUpload} />);
    await pickFiles(view.host, [pdf("1.pdf"), pdf("2.pdf")]);
    const rows = () => Array.from(view!.host.querySelectorAll<HTMLElement>("[data-test-id='f-pending']"));
    await focusAndClick(rows()[0]!.querySelector<HTMLElement>("[data-test-id='f-pending-cancel']")!);
    expect(rows()).toHaveLength(1);
    expect(document.activeElement).toBe(rows()[0]!.querySelector("[data-test-id='f-pending-cancel']"));

    await focusAndClick(rows()[0]!.querySelector<HTMLElement>("[data-test-id='f-pending-cancel']")!);
    expect(rows()).toHaveLength(0);
    expect(document.activeElement).toBe(byTestId(view.host, "f-add"));
  });

  it("删除已保存附件:宿主更新 items 后焦点移到原位置的下一行,删的是末行则移到上一行", async () => {
    let items = [saved("a"), saved("b")];
    const render = () => <AttachmentField testId="f" items={items} onChange={(next) => (items = next)} onUpload={vi.fn()} />;
    view = await mount(render());
    const removeOf = (index: number) => view!.host.querySelectorAll<HTMLElement>("[data-test-id='f-item-remove']")[index]!;
    await focusAndClick(removeOf(1));
    await view.rerender(render());
    expect(document.activeElement).toBe(removeOf(0));
  });

  it("鼠标点击未聚焦按钮时不抢焦点", async () => {
    let items = [saved("a"), saved("b")];
    const render = () => <AttachmentField testId="f" items={items} onChange={(next) => (items = next)} onUpload={vi.fn()} />;
    view = await mount(render());
    await click(view.host.querySelectorAll<HTMLElement>("[data-test-id='f-item-remove']")[0]!);
    await view.rerender(render());
    expect(view.host.contains(document.activeElement)).toBe(false);
  });
});
