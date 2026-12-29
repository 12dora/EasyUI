// @vitest-environment happy-dom
/**
 * 用户风险:导出全部进行中被重复点击;条数提示与菜单项不符;移动端 WebView 拿到签名链接却无处可去;
 * 外部打开接口没有被调用(库私自依赖容器 SDK)。
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { UiLocaleProvider } from "../ui-locale";
import { DOWNLOAD_LINK_LABEL_CATALOG, DownloadLinkDialog, EXPORT_CHOOSER_LABEL_CATALOG, ExportChooser } from "./index";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

const URL_SIGNED = "https://example.com/files/export.csv?sig=abc";

describe("ExportChooser", () => {
  it("菜单两项带条数提示,选中各自回调", async () => {
    const onExportPage = vi.fn();
    const onExportAll = vi.fn();
    view = await mount(<ExportChooser onExportPage={onExportPage} onExportAll={onExportAll} pageCount={20} total={1234} locale="zh-CN" testId="exp" />);
    expect(byTestId(view.host, "exp").textContent).toContain("导出");
    await click(byTestId(view.host, "exp"));
    expect(byTestId(document.body, "exp-page").textContent).toContain("导出当前页");
    expect(byTestId(document.body, "exp-page").textContent).toContain("20 条");
    expect(byTestId(document.body, "exp-all").textContent).toContain("1,234 条");
    await click(byTestId(document.body, "exp-all"));
    expect(onExportAll).toHaveBeenCalledTimes(1);
    await click(byTestId(view.host, "exp"));
    await click(byTestId(document.body, "exp-page"));
    expect(onExportPage).toHaveBeenCalledTimes(1);
  });

  it("scopes 只留一项:普通按钮(无菜单),文字为该项,点击直接回调;busy 同样生效", async () => {
    const onExportPage = vi.fn();
    view = await mount(<ExportChooser scopes={["page"]} onExportPage={onExportPage} pageCount={20} locale="zh-CN" testId="exp" />);
    const button = byTestId(view.host, "exp");
    expect(button.getAttribute("aria-haspopup")).toBeNull();
    expect(button.textContent).toBe("导出当前页");
    await click(button);
    expect(onExportPage).toHaveBeenCalledTimes(1);
    expect(document.querySelector("[data-test-id='exp-all']")).toBeNull();
    await view.rerender(<ExportChooser scopes={["page"]} onExportPage={onExportPage} busy locale="zh-CN" testId="exp" />);
    expect(byTestId(view.host, "exp").getAttribute("aria-busy")).toBe("true");
    expect(byTestId(view.host, "exp").textContent).toContain("正在导出");
    await view.unmount();
    const onExportAll = vi.fn();
    view = await mount(<ExportChooser scopes={["all"]} onExportAll={onExportAll} locale="en" testId="exp" />);
    expect(byTestId(view.host, "exp").textContent).toBe("Export all");
    await click(byTestId(view.host, "exp"));
    expect(onExportAll).toHaveBeenCalledTimes(1);
  });

  it("busy:按钮转圈不可点,文字为「正在导出」;英文跟随 UiLocaleProvider", async () => {
    view = await mount(
      <UiLocaleProvider locale="en">
        <ExportChooser onExportPage={() => undefined} onExportAll={() => undefined} busy testId="exp" />
      </UiLocaleProvider>,
    );
    const button = byTestId(view.host, "exp") as HTMLButtonElement;
    expect(button.textContent).toContain("Exporting");
    expect(button.disabled || button.getAttribute("aria-disabled") === "true").toBe(true);
  });

  it("busy 切换时触发按钮是同一个元素,键盘焦点不丢", async () => {
    const chooser = (busy: boolean) => <ExportChooser onExportPage={() => undefined} onExportAll={() => undefined} busy={busy} locale="zh-CN" testId="exp" />;
    view = await mount(chooser(false));
    const trigger = byTestId(view.host, "exp");
    trigger.focus();
    expect(document.activeElement).toBe(trigger);
    await view.rerender(chooser(true));
    expect(byTestId(view.host, "exp")).toBe(trigger);
    expect(trigger.getAttribute("aria-busy")).toBe("true");
    expect(trigger.textContent).toContain("正在导出");
    expect(trigger.getAttribute("aria-haspopup")).toBe("menu");
    await view.rerender(chooser(false));
    expect(byTestId(view.host, "exp")).toBe(trigger);
    expect(document.activeElement).toBe(trigger);
    expect(trigger.textContent).toContain("导出");
  });
});

describe("DownloadLinkDialog", () => {
  it("url 为 null 时不渲染;给了显示链接与文件名,注入的外部打开接口收到地址", async () => {
    const openExternal = vi.fn();
    view = await mount(<DownloadLinkDialog url={null} onClose={() => undefined} testId="dl" />);
    expect(document.querySelector('[data-test-id="dl-url"]')).toBeNull();
    await view.unmount();
    view = await mount(<DownloadLinkDialog url={URL_SIGNED} filename="订单.csv" onClose={() => undefined} openExternal={openExternal} locale="zh-CN" testId="dl" />);
    const input = byTestId(document.body, "dl-url") as HTMLInputElement;
    expect(input.value).toBe(URL_SIGNED);
    expect(input.readOnly).toBe(true);
    expect(input.getAttribute("aria-label")).toBe("下载链接");
    expect(byTestId(document.body, "dl-filename").textContent).toBe("订单.csv");
    expect(byTestId(document.body, "dl-copy").textContent).toContain("复制链接");
    expect(byTestId(document.body, "dl-open").textContent).toContain("在浏览器中打开");
    await click(byTestId(document.body, "dl-open"));
    expect(openExternal).toHaveBeenCalledWith(URL_SIGNED);
  });

  it("未注入外部打开时主按钮是新窗口链接;英文文案", async () => {
    view = await mount(<DownloadLinkDialog url={URL_SIGNED} onClose={() => undefined} locale="en" testId="dl" />);
    const open = byTestId(document.body, "dl-open");
    expect(open.tagName).toBe("A");
    expect(open.getAttribute("href")).toBe(URL_SIGNED);
    expect(open.getAttribute("target")).toBe("_blank");
    expect(open.getAttribute("rel")).toBe("noopener noreferrer");
    expect(open.textContent).toContain("Open link");
  });

  it("文案目录 zh-CN / en 键一致", () => {
    for (const catalog of [EXPORT_CHOOSER_LABEL_CATALOG, DOWNLOAD_LINK_LABEL_CATALOG]) {
      expect(Object.keys(catalog.en).sort()).toEqual(Object.keys(catalog["zh-CN"]).sort());
    }
  });
});
