// @vitest-environment happy-dom
/**
 * User risk: 后端写好的失败原因被吞成「上传失败」,用户不知道为什么;`<label htmlFor>` 指空,点标签没反应;
 * 手机上添加钮太小;多选超出名额时整批作废、要重选;只读空附件什么都不画,表单里标签下一片空白。
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { byTestId, change, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { UploadRequestError } from "../upload/multipart";
import { AttachmentField, type AttachmentItem } from "./attachment-field";
import { selectAttachments } from "./attachment-field-utils";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

function makeFile(name: string, size: number, type = "application/pdf"): File {
  const file = new File(["x"], name, { type });
  Object.defineProperty(file, "size", { value: size });
  return file;
}

async function pickFiles(host: ParentNode, files: File[]): Promise<void> {
  const input = byTestId(host, "attachment-field-input") as HTMLInputElement;
  Object.defineProperty(input, "files", { configurable: true, value: files });
  await change(input);
}

async function failWith(error: unknown, extra: { uploadErrorMessage?: (error: unknown) => string | undefined } = {}) {
  const onUpload = vi.fn(async (): Promise<AttachmentItem> => {
    throw error;
  });
  view = await mount(<AttachmentField testId="attachment-field" items={[]} onChange={vi.fn()} onUpload={onUpload} {...extra} />);
  await pickFiles(view.host, [makeFile("坏.pdf", 10)]);
  await settle();
  return byTestId(view.host, "attachment-field-pending-status");
}

describe("AttachmentField 失败原因", () => {
  it("缺省:服务端文案(detail)显示在失败行,全文在 title,可截断", async () => {
    const status = await failWith(new UploadRequestError("文件已损坏,请重新导出", 422, { detail: "文件已损坏,请重新导出" }));
    expect(status.textContent).toBe("文件已损坏,请重新导出");
    expect(status.getAttribute("title")).toBe("文件已损坏,请重新导出");
    expect(status.className.split(" ")).toEqual(expect.arrayContaining(["truncate", "max-w-1/2"]));
  });

  it("缺省:框架通用英文 / 网络错误不当原因,回落到文案目录「上传失败」", async () => {
    const status = await failWith(new UploadRequestError("Request failed with status code 500", 500, null));
    expect(status.textContent).toBe("上传失败");
    expect(status.hasAttribute("title")).toBe(false);
  });

  it("uploadErrorMessage 自定义;返回 undefined / 空白时回落「上传失败」", async () => {
    const status = await failWith(new Error("磁盘已满"), { uploadErrorMessage: (error) => (error instanceof Error ? error.message : undefined) });
    expect(status.textContent).toBe("磁盘已满");
    await view?.unmount();
    const blank = await failWith(new Error("x"), { uploadErrorMessage: () => "  " });
    expect(blank.textContent).toBe("上传失败");
  });
});

describe("AttachmentField id / size", () => {
  it("id 给添加钮(label htmlFor 的目标);size 缺省 md 紧凑钮", async () => {
    view = await mount(
      <>
        <label htmlFor="f-files">附件</label>
        <AttachmentField testId="attachment-field" id="f-files" items={[]} onChange={vi.fn()} onUpload={vi.fn()} />
      </>,
    );
    const add = byTestId(view.host, "attachment-field-add");
    expect(add.id).toBe("f-files");
    expect(add.tagName).toBe("BUTTON");
    expect(add.className.split(" ")).not.toContain("w-full");
  });

  it("size=lg:大号整宽添加钮", async () => {
    view = await mount(<AttachmentField testId="attachment-field" size="lg" items={[]} onChange={vi.fn()} onUpload={vi.fn()} />);
    const add = byTestId(view.host, "attachment-field-add");
    expect(add.className.split(" ")).toContain("w-full");
    expect(add.getAttribute("data-control")).toBeNull();
  });

  it("只读有附件:id 落在根节点", async () => {
    const item: AttachmentItem = { id: "a1", name: "合同.pdf", size: 2048, mime: "application/pdf" };
    view = await mount(<AttachmentField testId="attachment-field" id="f-files" disabled items={[item]} onChange={vi.fn()} onUpload={vi.fn()} />);
    expect(byTestId(view.host, "attachment-field").id).toBe("f-files");
  });

  it("只读无附件:缺省文案按 locale 取英文", async () => {
    view = await mount(<AttachmentField testId="attachment-field" disabled locale="en" items={[]} onChange={vi.fn()} onUpload={vi.fn()} />);
    expect(byTestId(view.host, "attachment-field").textContent).toBe("No attachments");
  });
});

describe("selectAttachments", () => {
  const limits = { maxBytes: 100, maxCount: 3, occupied: 1 };

  it("超出名额:按选择顺序收下前 N 个合规文件,其余报 tooMany", () => {
    const files = [makeFile("1.pdf", 1), makeFile("2.pdf", 1), makeFile("3.pdf", 1)];
    const result = selectAttachments(files, limits);
    expect(result.accepted.map((file) => file.name)).toEqual(["1.pdf", "2.pdf"]);
    expect(result.rejection).toBe("tooMany");
  });

  it("不合规的文件不占名额;空文件报 emptyFile;第一条原因优先", () => {
    const files = [makeFile("空.pdf", 0), makeFile("大.pdf", 200), makeFile("1.pdf", 1), makeFile("2.pdf", 1), makeFile("3.pdf", 1)];
    const result = selectAttachments(files, limits);
    expect(result.accepted.map((file) => file.name)).toEqual(["1.pdf", "2.pdf"]);
    expect(result.rejection).toBe("emptyFile");
  });

  it("名额已满:全部报 tooMany", () => {
    const result = selectAttachments([makeFile("1.pdf", 1)], { ...limits, occupied: 3 });
    expect(result).toEqual({ accepted: [], rejection: "tooMany" });
  });
});
