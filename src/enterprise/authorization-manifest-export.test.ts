// @vitest-environment happy-dom
/**
 * 用户风险:在钉钉内嵌页面或浏览器拒绝生成下载时,点「导出应用声明」毫无反应。
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { toast } from "../toast";
import { downloadManifest } from "./authorization-descriptor-keys";
import type { EnterpriseManifestOverview } from "./authorization-workspace";

const MESSAGES = { downloadUnsupported: "当前环境不支持下载", downloadFailed: "下载失败" };
const manifest = { version: "1" } as unknown as EnterpriseManifestOverview;

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("downloadManifest", () => {
  it("移动端内置 WebView:提示不支持下载", () => {
    const error = vi.spyOn(toast, "error").mockImplementation(() => "");
    vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile DingTalk/7.0" });
    downloadManifest(manifest, "manifest.json", MESSAGES);
    expect(error).toHaveBeenCalledWith(MESSAGES.downloadUnsupported);
  });

  it("生成下载地址失败:提示下载失败", () => {
    const error = vi.spyOn(toast, "error").mockImplementation(() => "");
    vi.spyOn(URL, "createObjectURL").mockImplementation(() => {
      throw new Error("blocked");
    });
    downloadManifest(manifest, "manifest.json", MESSAGES);
    expect(error).toHaveBeenCalledWith(MESSAGES.downloadFailed);
  });
});
