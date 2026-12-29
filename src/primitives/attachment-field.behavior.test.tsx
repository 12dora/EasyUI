// @vitest-environment happy-dom
/**
 * User risk: 附件字段一旦校验漏掉(超大 / 超量 / 类型不对的文件照样上传),宿主会白白发请求、
 * 用户看不到原因;并行上传先后完成时如果用旧列表覆盖,先传好的附件会悄悄丢失;
 * 只读态还能删除就是越权;大文件 / 视频没有进度与「处理中」,用户以为卡死;取消后请求还在跑、
 * 迟到的结果又挂回列表。这里把这些路径钉死。
 */
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

// 测试专用:复用 enterprise 层的挂载工具(仅测试期依赖,不构成运行时的层级反向引用)。
import { byTestId, change, click, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { AttachmentField, type AttachmentFieldLabels, type AttachmentItem, type AttachmentUploadContext } from "./attachment-field";
import { formatAttachmentSize, matchesAccept } from "./attachment-field-utils";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const labels: AttachmentFieldLabels = {
  add: "添加附件",
  remove: "移除",
  cancel: "取消上传",
  retry: "重试",
  uploading: "上传中",
  processing: "处理中",
  failed: "上传失败",
  tooLarge: (maxText) => `文件不能超过 ${maxText}`,
  tooMany: (max) => `最多 ${max} 个附件`,
  typeNotAllowed: "不支持该文件类型",
  emptyFile: "不能上传空文件",
  noAttachments: "无附件",
};

const existing: AttachmentItem = { id: "a1", name: "合同.pdf", size: 2048, mime: "application/pdf", url: "/files/a1" };

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

function makeFile(name: string, size: number, type: string): File {
  const file = new File(["x"], name, { type });
  Object.defineProperty(file, "size", { value: size });
  return file;
}

async function pickFiles(host: ParentNode, files: File[]): Promise<void> {
  const input = byTestId(host, "attachment-field-input") as HTMLInputElement;
  Object.defineProperty(input, "files", { configurable: true, value: files });
  await change(input);
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe("formatAttachmentSize / matchesAccept", () => {
  it("按 B / KB / MB 显示,一位小数,整数省略 .0", () => {
    expect(formatAttachmentSize(512)).toBe("512 B");
    expect(formatAttachmentSize(1536)).toBe("1.5 KB");
    expect(formatAttachmentSize(20 * 1024 * 1024)).toBe("20 MB");
  });

  it("accept 支持扩展名、MIME 与通配", () => {
    expect(matchesAccept({ name: "A.PDF", type: "" }, ".pdf,.docx")).toBe(true);
    expect(matchesAccept({ name: "a.png", type: "image/png" }, "image/*")).toBe(true);
    expect(matchesAccept({ name: "a.exe", type: "application/x-msdownload" }, ".pdf, image/*")).toBe(false);
    expect(matchesAccept({ name: "a.exe", type: "" }, undefined)).toBe(true);
  });
});

describe("AttachmentField 上传", () => {
  it("选择文件 → 调用 onUpload → onChange 追加返回的附件", async () => {
    const stored: AttachmentItem = { id: "b1", name: "报价.xlsx", size: 1024, mime: "application/vnd.ms-excel" };
    const onUpload = vi.fn(async () => stored);
    const onChange = vi.fn();
    view = await mount(<AttachmentField testId="attachment-field" items={[existing]} onChange={onChange} onUpload={onUpload} labels={labels} />);

    await pickFiles(view.host, [makeFile("报价.xlsx", 1024, "application/vnd.ms-excel")]);
    await settle();

    expect(onUpload).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith([existing, stored]);
  });

  it("并行上传先后完成时累加,不互相覆盖", async () => {
    const first = deferred<AttachmentItem>();
    const second = deferred<AttachmentItem>();
    const onUpload = vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const onChange = vi.fn();
    view = await mount(<AttachmentField testId="attachment-field" items={[]} onChange={onChange} onUpload={onUpload} labels={labels} />);

    await pickFiles(view.host, [makeFile("1.pdf", 10, "application/pdf"), makeFile("2.pdf", 10, "application/pdf")]);
    expect(view.host.querySelectorAll("[data-test-id='attachment-field-pending']")).toHaveLength(2);

    const one: AttachmentItem = { id: "1", name: "1.pdf", size: 10, mime: "application/pdf" };
    const two: AttachmentItem = { id: "2", name: "2.pdf", size: 10, mime: "application/pdf" };
    await act(async () => {
      second.resolve(two);
      first.resolve(one);
    });
    await settle();

    expect(onChange).toHaveBeenLastCalledWith([two, one]);
  });

  it("上传失败的行显示失败标签,可移除", async () => {
    const onUpload = vi.fn(async () => {
      throw new Error("boom");
    });
    view = await mount(<AttachmentField testId="attachment-field" items={[]} onChange={vi.fn()} onUpload={onUpload} labels={labels} />);

    await pickFiles(view.host, [makeFile("坏.pdf", 10, "application/pdf")]);
    await settle();

    // 普通 Error 的 message 不当服务端文案(可能是前端拼的英文):显示通用「上传失败」。
    expect(byTestId(view.host, "attachment-field-pending-status").textContent).toBe("上传失败");
    await click(byTestId(view.host, "attachment-field-pending-remove"));
    expect(view.host.querySelector("[data-test-id='attachment-field-pending']")).toBeNull();
  });
});

describe("AttachmentField 校验", () => {
  it("超过大小:显示错误,不调用 onUpload", async () => {
    const onUpload = vi.fn();
    view = await mount(<AttachmentField testId="attachment-field" items={[]} onChange={vi.fn()} onUpload={onUpload} maxBytes={1024 * 1024} labels={labels} />);

    await pickFiles(view.host, [makeFile("大.pdf", 2 * 1024 * 1024, "application/pdf")]);

    expect(onUpload).not.toHaveBeenCalled();
    expect(byTestId(view.host, "attachment-field-error").textContent).toBe("文件不能超过 1 MB");
  });

  it("超过数量:收下剩余名额内的前 N 个,其余不上传并报错", async () => {
    const onUpload = vi.fn(() => new Promise<AttachmentItem>(() => {}));
    view = await mount(<AttachmentField testId="attachment-field" items={[existing]} onChange={vi.fn()} onUpload={onUpload} maxCount={2} labels={labels} />);

    await pickFiles(view.host, [makeFile("a.pdf", 1, "application/pdf"), makeFile("b.pdf", 1, "application/pdf")]);

    expect(onUpload).toHaveBeenCalledTimes(1);
    expect((onUpload.mock.calls[0] as unknown as [File])[0].name).toBe("a.pdf");
    expect(byTestId(view.host, "attachment-field-error").textContent).toBe("最多 2 个附件");
  });

  it("类型不符:显示错误,不调用 onUpload;下一次操作清除错误", async () => {
    const onUpload = vi.fn();
    view = await mount(<AttachmentField testId="attachment-field" items={[]} onChange={vi.fn()} onUpload={onUpload} accept=".pdf" labels={labels} />);

    await pickFiles(view.host, [makeFile("a.exe", 1, "application/x-msdownload")]);

    expect(onUpload).not.toHaveBeenCalled();
    expect(byTestId(view.host, "attachment-field-error").textContent).toBe("不支持该文件类型");

    await click(byTestId(view.host, "attachment-field-add"));
    expect(view.host.querySelector("[data-test-id='attachment-field-error']")).toBeNull();
  });
});

describe("AttachmentField 移除与只读", () => {
  it("移除调用 onChange(过滤后的列表)", async () => {
    const other: AttachmentItem = { id: "a2", name: "附件2.png", size: 10, mime: "image/png" };
    const onChange = vi.fn();
    view = await mount(<AttachmentField testId="attachment-field" items={[existing, other]} onChange={onChange} onUpload={vi.fn()} labels={labels} />);

    await click(view.host.querySelectorAll("[data-test-id='attachment-field-item-remove']")[0] as Element);

    expect(onChange).toHaveBeenCalledWith([other]);
  });

  it("只读:无添加/移除,文件名是下载链接", async () => {
    view = await mount(<AttachmentField testId="attachment-field" items={[existing]} onChange={vi.fn()} onUpload={vi.fn()} disabled labels={labels} />);

    expect(view.host.querySelector("[data-test-id='attachment-field-add']")).toBeNull();
    expect(view.host.querySelector("[data-test-id='attachment-field-item-remove']")).toBeNull();
    const link = byTestId(view.host, "attachment-field-item").querySelector("a");
    expect(link?.getAttribute("href")).toBe("/files/a1");
    expect(link?.hasAttribute("download")).toBe(true);
  });

  it("只读且无附件:空值行「无附件」,id 落在空值行上", async () => {
    view = await mount(<AttachmentField testId="attachment-field" id="f-files" items={[]} onChange={vi.fn()} onUpload={vi.fn()} disabled labels={labels} />);
    const empty = byTestId(view.host, "attachment-field");
    expect(empty.textContent).toBe("无附件");
    expect(empty.getAttribute("data-empty")).toBe("true");
    expect(empty.id).toBe("f-files");
    expect(view.host.querySelector("[data-test-id='attachment-field-add']")).toBeNull();
  });
});

describe("AttachmentField 上传中信号与归属切换", () => {
  it("onBusyChange:开始上传报 true,全部完成报 false,不重复上报", async () => {
    const first = deferred<AttachmentItem>();
    const second = deferred<AttachmentItem>();
    const onUpload = vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const onBusyChange = vi.fn();
    view = await mount(<AttachmentField testId="attachment-field" items={[]} onChange={vi.fn()} onUpload={onUpload} onBusyChange={onBusyChange} labels={labels} />);
    expect(onBusyChange).not.toHaveBeenCalled();

    await pickFiles(view.host, [makeFile("1.pdf", 10, "application/pdf"), makeFile("2.pdf", 10, "application/pdf")]);
    expect(onBusyChange.mock.calls).toEqual([[true]]);

    await act(async () => first.resolve({ id: "1", name: "1.pdf", size: 10, mime: "application/pdf" }));
    await settle();
    expect(onBusyChange.mock.calls).toEqual([[true]]);

    await act(async () => second.reject(new Error("boom")));
    await settle();
    expect(onBusyChange.mock.calls).toEqual([[true], [false]]);
  });

  it("上传中卸载:补报 false", async () => {
    const onBusyChange = vi.fn();
    const local = await mount(
      <AttachmentField testId="attachment-field" items={[]} onChange={vi.fn()} onUpload={() => new Promise(() => undefined)} onBusyChange={onBusyChange} labels={labels} />,
    );
    await pickFiles(local.host, [makeFile("1.pdf", 10, "application/pdf")]);
    await local.unmount();
    expect(onBusyChange.mock.calls).toEqual([[true], [false]]);
  });

  it("ownerKey 切换后,旧对象迟到的上传结果被丢弃", async () => {
    const pendingUpload = deferred<AttachmentItem>();
    const onChange = vi.fn();
    const render = (ownerKey: string) => (
      <AttachmentField testId="attachment-field" items={[]} ownerKey={ownerKey} onChange={onChange} onUpload={() => pendingUpload.promise} labels={labels} />
    );
    view = await mount(render("2026-10-15"));
    await pickFiles(view.host, [makeFile("1.pdf", 10, "application/pdf")]);

    await view.rerender(render("2026-10-16"));
    expect(view.host.querySelector("[data-test-id='attachment-field-pending']")).toBeNull();

    await act(async () => pendingUpload.resolve({ id: "1", name: "1.pdf", size: 10, mime: "application/pdf" }));
    await settle();
    expect(onChange).not.toHaveBeenCalled();
  });
});

/** 捕获每次 onUpload 的上下文,用例手动推进进度、落定结果。 */
function controlledUpload() {
  const calls: { file: File; context: AttachmentUploadContext; result: ReturnType<typeof deferred<AttachmentItem>> }[] = [];
  const onUpload = vi.fn((file: File, context: AttachmentUploadContext) => {
    const result = deferred<AttachmentItem>();
    calls.push({ file, context, result });
    return result.promise;
  });
  return { calls, onUpload };
}

const PDF: AttachmentItem = { id: "1", name: "1.pdf", size: 10, mime: "application/pdf" };

describe("AttachmentField 进度、处理中、取消与重试", () => {
  it("上报进度显示百分比与确定进度条;到 100% 未返回显示「处理中」", async () => {
    const upload = controlledUpload();
    view = await mount(<AttachmentField testId="attachment-field" items={[]} onChange={vi.fn()} onUpload={upload.onUpload} labels={labels} />);
    await pickFiles(view.host, [makeFile("1.pdf", 10, "application/pdf")]);

    const host = view.host;
    const status = () => byTestId(host, "attachment-field-pending-status").textContent;
    const progress = () => byTestId(host, "attachment-field-pending-progress");
    expect(status()).toBe("上传中");
    expect(progress().hasAttribute("aria-valuenow")).toBe(false);

    await act(async () => upload.calls[0]?.context.onProgress({ ratio: 0.424 }));
    expect(status()).toBe("42%");
    expect(progress().getAttribute("aria-valuenow")).toBe("42");
    // 读屏名称不重复百分比(值已在 aria-valuenow)
    expect(progress().getAttribute("aria-label")).toBe("上传中 1.pdf");

    await act(async () => upload.calls[0]?.context.onProgress({ ratio: 1 }));
    expect(status()).toBe("处理中");
    expect(progress().getAttribute("aria-label")).toBe("处理中 1.pdf");
    expect(byTestId(view.host, "attachment-field-pending").getAttribute("data-status")).toBe("processing");
    expect(progress().hasAttribute("aria-valuenow")).toBe(false);
  });

  it("取消:中止 signal、移除行;之后迟到的结果不挂上来", async () => {
    const upload = controlledUpload();
    const onChange = vi.fn();
    const onBusyChange = vi.fn();
    view = await mount(<AttachmentField testId="attachment-field" items={[]} onChange={onChange} onUpload={upload.onUpload} onBusyChange={onBusyChange} labels={labels} />);
    await pickFiles(view.host, [makeFile("1.pdf", 10, "application/pdf")]);

    const cancel = byTestId(view.host, "attachment-field-pending-cancel");
    expect(cancel.getAttribute("aria-label")).toBe("取消上传 1.pdf");
    await click(cancel);
    expect(upload.calls[0]?.context.signal.aborted).toBe(true);
    expect(view.host.querySelector("[data-test-id='attachment-field-pending']")).toBeNull();
    expect(onBusyChange.mock.calls).toEqual([[true], [false]]);

    await act(async () => upload.calls[0]?.result.resolve(PDF));
    await settle();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("失败行可重试:同一文件再交给 onUpload,成功后追加", async () => {
    const upload = controlledUpload();
    const onChange = vi.fn();
    view = await mount(<AttachmentField testId="attachment-field" items={[]} onChange={onChange} onUpload={upload.onUpload} labels={labels} />);
    const file = makeFile("1.pdf", 10, "application/pdf");
    await pickFiles(view.host, [file]);
    await act(async () => upload.calls[0]?.result.reject(new Error("boom")));
    await settle();
    expect(view.host.querySelector("[data-test-id='attachment-field-pending-cancel']")).toBeNull();

    await click(byTestId(view.host, "attachment-field-pending-retry"));
    expect(upload.calls).toHaveLength(2);
    expect(upload.calls[1]?.file).toBe(file);
    expect(byTestId(view.host, "attachment-field-pending-status").textContent).toBe("上传中");

    await act(async () => upload.calls[1]?.result.resolve(PDF));
    await settle();
    expect(onChange).toHaveBeenLastCalledWith([PDF]);
  });

  it("ownerKey 切换与卸载都中止在途上传", async () => {
    const upload = controlledUpload();
    const render = (ownerKey: string) => <AttachmentField testId="attachment-field" items={[]} ownerKey={ownerKey} onChange={vi.fn()} onUpload={upload.onUpload} labels={labels} />;
    view = await mount(render("a"));
    await pickFiles(view.host, [makeFile("1.pdf", 10, "application/pdf")]);
    await view.rerender(render("b"));
    expect(upload.calls[0]?.context.signal.aborted).toBe(true);

    await pickFiles(view.host, [makeFile("2.pdf", 10, "application/pdf")]);
    await view.unmount();
    view = null;
    expect(upload.calls[1]?.context.signal.aborted).toBe(true);
  });

  it("已保存但处理中的附件:显示「处理中」,不给下载链接", async () => {
    const video: AttachmentItem = { id: "v1", name: "培训.mp4", size: 10, mime: "video/mp4", url: "/files/v1", processing: true };
    view = await mount(<AttachmentField testId="attachment-field" items={[video]} onChange={vi.fn()} onUpload={vi.fn()} labels={labels} />);
    const row = byTestId(view.host, "attachment-field-item");
    expect(row.getAttribute("data-status")).toBe("processing");
    expect(byTestId(view.host, "attachment-field-item-status").textContent).toBe("处理中");
    expect(row.querySelector("a")).toBeNull();
  });

  it("motion=\"none\":不确定进度条不脉动", async () => {
    const upload = controlledUpload();
    view = await mount(<AttachmentField testId="attachment-field" items={[]} onChange={vi.fn()} onUpload={upload.onUpload} motion="none" labels={labels} />);
    await pickFiles(view.host, [makeFile("1.pdf", 10, "application/pdf")]);
    expect(byTestId(view.host, "attachment-field-pending-progress").querySelector(".animate-pulse")).toBeNull();
  });

  it("缺省文案按 locale 取英文", async () => {
    const upload = controlledUpload();
    view = await mount(<AttachmentField testId="attachment-field" items={[]} onChange={vi.fn()} onUpload={upload.onUpload} locale="en" />);
    await pickFiles(view.host, [makeFile("1.pdf", 10, "application/pdf")]);
    expect(byTestId(view.host, "attachment-field-pending-status").textContent).toBe("Uploading");
    expect(byTestId(view.host, "attachment-field-pending-cancel").getAttribute("title")).toBe("Cancel upload");
  });
});
