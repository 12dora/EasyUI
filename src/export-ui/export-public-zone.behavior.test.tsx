// @vitest-environment happy-dom
/**
 * 用户风险:外网里仍出现「导出」与签名下载地址(服务端会拒绝,用户只看到报错;地址本身也不该外露)。
 */
import { afterEach, describe, expect, it } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { AttachmentField } from "../primitives/attachment-field";
import { PublicZoneProvider } from "../public-zone/context";
import { DownloadLinkDialog, ExportChooser } from "./index";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

const query = (id: string) => document.querySelector(`[data-test-id="${id}"]`);
const SIGNED = "https://example.com/files/export.csv?sig=abc";
const noop = () => undefined;

describe("外网模式收起下载入口", () => {
  it("ExportChooser 与 DownloadLinkDialog 外网不渲染,公司网络照常", async () => {
    view = await mount(
      <>
        <PublicZoneProvider zone="public">
          <ExportChooser onExportPage={noop} onExportAll={noop} testId="exp-public" />
          <ExportChooser scopes={["page"]} onExportPage={noop} testId="exp-public-page" />
          <DownloadLinkDialog url={SIGNED} onClose={noop} testId="dl-public" />
        </PublicZoneProvider>
        <ExportChooser onExportPage={noop} onExportAll={noop} testId="exp-plain" />
      </>,
    );
    expect(query("exp-public")).toBeNull();
    expect(query("exp-public-page")).toBeNull();
    expect(query("dl-public")).toBeNull();
    expect(document.body.textContent).not.toContain(SIGNED);
    expect(query("exp-plain")).not.toBeNull();
  });

  it("AttachmentField 已保存附件:外网只显示文件名,不是下载链接", async () => {
    const item = { id: "f1", name: "合同.pdf", size: 1024, mime: "application/pdf", url: "https://example.com/f1.pdf" };
    const upload = async () => item;
    view = await mount(
      <>
        <div data-test-id="public"><PublicZoneProvider zone="public"><AttachmentField items={[item]} onChange={noop} onUpload={upload} disabled /></PublicZoneProvider></div>
        <div data-test-id="plain"><AttachmentField items={[item]} onChange={noop} onUpload={upload} disabled /></div>
      </>,
    );
    expect(query("public")?.querySelector("a[download]")).toBeNull();
    expect(query("public")?.textContent).toContain("合同.pdf");
    expect(query("plain")?.querySelector("a[download]")?.getAttribute("href")).toBe("https://example.com/f1.pdf");
  });
});
