// @vitest-environment happy-dom
/**
 * 用户风险:钉钉 WebView 里 window.open / blob 下载无反应,用户打不开 PDF;
 * 传入 javascript: / data: 地址被当成可执行链接(XSS)。
 * 钉钉内必须转 dingtalk:// 协议;其它环境新开标签页,被拦截时退回当前页;非 http(s) 一律拒绝。
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { dingTalkExternalBrowserHref, openExternalBrowser } from "./open-external";

const DINGTALK_UA = "Mozilla/5.0 DingTalk/7.0";
const CHROME_UA = "Mozilla/5.0 Chrome/120";
const URL_WITH_QUERY = "https://files.example.com/a b.pdf?sig=1&x=2";
const NORMALIZED = "https://files.example.com/a%20b.pdf?sig=1&x=2";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("dingTalkExternalBrowserHref", () => {
  it("把规范化后的完整 URL 编码进 url 参数,并带 pc_slide=false", () => {
    expect(dingTalkExternalBrowserHref(URL_WITH_QUERY)).toBe(
      `dingtalk://dingtalkclient/page/link?url=${encodeURIComponent(NORMALIZED)}&pc_slide=false`,
    );
  });

  it("相对地址按当前页补全成绝对地址", () => {
    const href = dingTalkExternalBrowserHref("/files/a.pdf");
    expect(decodeURIComponent(href)).toContain(`${window.location.origin}/files/a.pdf`);
  });

  it.each(["javascript:alert(1)", "data:text/html,<script>alert(1)</script>", "ftp://example.com/a", "dingtalk://x"])(
    "非 http(s) 地址 %s 抛 TypeError",
    (url) => {
      expect(() => dingTalkExternalBrowserHref(url)).toThrow(TypeError);
    },
  );
});

describe("openExternalBrowser", () => {
  it("钉钉内用协议地址跳出,不开新窗口", () => {
    const assign = vi.spyOn(window.location, "assign").mockImplementation(() => undefined);
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    openExternalBrowser(URL_WITH_QUERY, { userAgent: DINGTALK_UA });
    expect(assign).toHaveBeenCalledWith(dingTalkExternalBrowserHref(URL_WITH_QUERY));
    expect(open).not.toHaveBeenCalled();
  });

  it("其它环境新开标签页并断开 opener", () => {
    const assign = vi.spyOn(window.location, "assign").mockImplementation(() => undefined);
    const opened = { opener: window } as unknown as Window;
    const open = vi.spyOn(window, "open").mockReturnValue(opened);
    openExternalBrowser(URL_WITH_QUERY, { userAgent: CHROME_UA });
    expect(open).toHaveBeenCalledWith(NORMALIZED, "_blank");
    expect(opened.opener).toBeNull();
    expect(assign).not.toHaveBeenCalled();
  });

  it("新窗口被拦截时退回当前页跳转", () => {
    const assign = vi.spyOn(window.location, "assign").mockImplementation(() => undefined);
    vi.spyOn(window, "open").mockReturnValue(null);
    openExternalBrowser(URL_WITH_QUERY, { userAgent: CHROME_UA });
    expect(assign).toHaveBeenCalledWith(NORMALIZED);
  });

  it.each([DINGTALK_UA, CHROME_UA])("javascript: / data: 地址在任何环境都被拒绝,不开窗也不跳转(%s)", (userAgent) => {
    const assign = vi.spyOn(window.location, "assign").mockImplementation(() => undefined);
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    expect(() => openExternalBrowser("javascript:alert(1)", { userAgent })).toThrow(TypeError);
    expect(() => openExternalBrowser("data:text/html,x", { userAgent })).toThrow(TypeError);
    expect(assign).not.toHaveBeenCalled();
    expect(open).not.toHaveBeenCalled();
  });

  it("相对地址按当前页补全后再打开", () => {
    vi.spyOn(window.location, "assign").mockImplementation(() => undefined);
    const open = vi.spyOn(window, "open").mockReturnValue({ opener: null } as unknown as Window);
    openExternalBrowser("/files/a.pdf", { userAgent: CHROME_UA });
    expect(open).toHaveBeenCalledWith(`${window.location.origin}/files/a.pdf`, "_blank");
  });
});
