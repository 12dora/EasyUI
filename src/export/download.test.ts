// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { downloadFromUrl, isMobileEmbeddedWebView, triggerBrowserDownload } from "./download";

const DINGTALK_UA = "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 DingTalk/8.0.0";

const MOBILE_UAS = {
  dingtalkAndroid: DINGTALK_UA,
  dingtalkIphone: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 DingTalk/8.0.0",
  wechatAndroid: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36 MicroMessenger/8.0.47",
  wechatHarmony: "Mozilla/5.0 (Phone; OpenHarmony 5.0) AppleWebKit/537.36 Chrome/114.0 Mobile Safari/537.36 MicroMessenger/8.0.50",
  larkIphone: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Lark/7.10.0",
  feishuAndroid: "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/118.0 Mobile Safari/537.36 Feishu/7.10.0",
};
const DESKTOP_UAS = {
  dingtalkWindows: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/114.0 Safari/537.36 DingTalk/7.6.0",
  dingtalkMac: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/114.0 Safari/537.36 DingTalk/7.6.0",
  wechatWindows: "Mozilla/5.0 (Windows NT 10.0; WOW64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/107.0 Safari/537.36 NetType/WIFI MicroMessenger/7.0.20.1781(0x6700143B) WindowsWechat(0x63090a13)",
  wechatMac: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/107.0 Safari/537.36 MicroMessenger/3.8.0 MacWechat/3.8.0",
  larkDesktop: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Lark/7.10.0 Chrome/120.0 Electron/28.0 Safari/537.36",
  feishuMac: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Feishu/7.10.0 Chrome/120.0 Electron/28.0 Safari/537.36",
  plainChrome: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36",
  plainMobileSafari: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1",
};

let created: Blob[] = [];
let revoked: string[] = [];

beforeEach(() => {
  vi.useFakeTimers();
  created = [];
  revoked = [];
  URL.createObjectURL = (blob: Blob | MediaSource) => {
    created.push(blob as Blob);
    return `blob:mock/${created.length}`;
  };
  URL.revokeObjectURL = (url: string) => void revoked.push(url);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

describe("triggerBrowserDownload", () => {
  it("clicks a hidden <a download> with the sanitized filename, then removes it and revokes the URL later", () => {
    const clicks: { href: string; download: string }[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function click(this: HTMLAnchorElement) {
      clicks.push({ href: this.href, download: this.download });
      expect(document.body.contains(this)).toBe(true);
    });
    expect(triggerBrowserDownload("a,b\r\n1,2", "orders/2026:03.csv")).toBe("started");
    expect(clicks).toEqual([{ href: "blob:mock/1", download: "orders_2026_03.csv" }]);
    expect(document.querySelector("a")).toBeNull();
    expect(created[0]?.type).toBe("text/csv;charset=utf-8");
    expect(revoked).toEqual([]);
    vi.advanceTimersByTime(10_000);
    expect(revoked).toEqual(["blob:mock/1"]);
  });

  it("honours an explicit mime for strings and keeps a Blob's own type unless overridden", () => {
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    triggerBrowserDownload("{}", "a.json", "application/json");
    const blob = new Blob(["x"], { type: "application/pdf" });
    triggerBrowserDownload(blob, "a.pdf");
    triggerBrowserDownload(blob, "a.bin", "application/octet-stream");
    expect(created.map((item) => item.type)).toEqual(["application/json", "application/pdf", "application/octet-stream"]);
    expect(created[1]).toBe(blob);
  });

  it("treats URL-looking strings as file content rather than navigating to them directly", async () => {
    const clicks: { href: string; download: string }[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function click(this: HTMLAnchorElement) {
      clicks.push({ href: this.href, download: this.download });
    });
    expect(triggerBrowserDownload("https://example.com/a.csv", "url.csv")).toBe("started");
    expect(triggerBrowserDownload("blob:https://example.com/1", "blob.txt", "text/plain")).toBe("started");
    expect(triggerBrowserDownload("data:text/plain,hi", "data.txt", "text/plain")).toBe("started");
    expect(clicks.map((c) => c.href)).toEqual(["blob:mock/1", "blob:mock/2", "blob:mock/3"]);
    expect(await Promise.all(created.map((b) => b.text()))).toEqual([
      "https://example.com/a.csv",
      "blob:https://example.com/1",
      "data:text/plain,hi",
    ]);
  });

  it("returns failed instead of throwing when object URL creation or the click fails, still releasing the URL", () => {
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(triggerBrowserDownload("x", "a.csv")).toBe("failed");
    vi.advanceTimersByTime(10_000);
    expect(revoked).toEqual(["blob:mock/1"]);
    URL.createObjectURL = () => {
      throw new Error("denied");
    };
    expect(triggerBrowserDownload("x", "a.csv")).toBe("failed");
  });
});

describe("triggerBrowserDownload · unsupported environments", () => {
  it("returns unsupported inside embedded mobile WebViews without creating a URL, opening a window or navigating", () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue(DINGTALK_UA);
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    const open = vi.spyOn(window, "open");
    expect(triggerBrowserDownload("x", "a.csv")).toBe("unsupported");
    expect(created).toEqual([]);
    expect(click).not.toHaveBeenCalled();
    expect(open).not.toHaveBeenCalled();
  });

  it.each(Object.entries(MOBILE_UAS))("returns unsupported for the mobile embedded WebView %s", (_name, ua) => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue(ua);
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    expect(triggerBrowserDownload("x", "a.csv")).toBe("unsupported");
    expect(created).toEqual([]);
  });

  it.each(Object.entries(DESKTOP_UAS))("downloads in the desktop client / plain browser %s", (_name, ua) => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue(ua);
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    expect(triggerBrowserDownload("x", "a.csv")).toBe("started");
    expect(click).toHaveBeenCalledTimes(1);
  });

  it("returns unsupported when the download attribute is missing, and never navigates to a blob: URL", () => {
    const original = Object.getOwnPropertyDescriptor(HTMLAnchorElement.prototype, "download");
    delete (HTMLAnchorElement.prototype as { download?: string }).download;
    try {
      const open = vi.spyOn(window, "open");
      const assign = vi.fn();
      vi.spyOn(window, "location", "get").mockReturnValue({ assign } as unknown as Location);
      expect(triggerBrowserDownload("x", "a.csv")).toBe("unsupported");
      expect(open).not.toHaveBeenCalled();
      expect(assign).not.toHaveBeenCalled();
      expect(created).toEqual([]);
    } finally {
      if (original) Object.defineProperty(HTMLAnchorElement.prototype, "download", original);
    }
  });

  it("returns unsupported when object URLs are unavailable", () => {
    (URL as { createObjectURL?: unknown }).createObjectURL = undefined;
    expect(triggerBrowserDownload("x", "a.csv")).toBe("unsupported");
  });
});

describe("downloadFromUrl", () => {
  it("clicks a hidden <a download> directly for blob:, data: and same-origin URLs without fetching or creating an object URL", async () => {
    const clicks: { href: string; download: string }[] = [];
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function click(this: HTMLAnchorElement) {
      clicks.push({ href: this.href, download: this.download });
      expect(document.body.contains(this)).toBe(true);
    });
    const origin = window.location.origin;
    expect(await downloadFromUrl("blob:existing/1", "orders/2026:03.jpg")).toBe("started");
    expect(await downloadFromUrl("data:text/plain,hi", "note.txt")).toBe("started");
    expect(await downloadFromUrl("/api/files/a.png", "rel.png")).toBe("started");
    expect(await downloadFromUrl(`${origin}/files/b.png`, "abs.png")).toBe("started");
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(created).toEqual([]);
    expect(revoked).toEqual([]);
    expect(clicks).toEqual([
      { href: "blob:existing/1", download: "orders_2026_03.jpg" },
      { href: "data:text/plain,hi", download: "note.txt" },
      { href: `${origin}/api/files/a.png`, download: "rel.png" },
      { href: `${origin}/files/b.png`, download: "abs.png" },
    ]);
  });

  it("fetches cross-origin http(s) URLs into a Blob and downloads via object URL, returning failed when fetch fails", async () => {
    const clicks: { href: string; download: string }[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function click(this: HTMLAnchorElement) {
      clicks.push({ href: this.href, download: this.download });
    });
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    fetchSpy.mockResolvedValueOnce(new Response(new Blob(["img"], { type: "image/png" }), { status: 200 }));
    expect(
      await downloadFromUrl("https://cdn.example.com/a", (blob) => `pic.${blob?.type.split("/")[1] ?? "bin"}`),
    ).toBe("started");
    expect(fetchSpy).toHaveBeenCalledWith("https://cdn.example.com/a");
    expect(clicks).toEqual([{ href: "blob:mock/1", download: "pic.png" }]);
    vi.advanceTimersByTime(10_000);
    expect(revoked).toEqual(["blob:mock/1"]);

    fetchSpy.mockResolvedValueOnce(new Response("missing", { status: 404 }));
    expect(await downloadFromUrl("https://cdn.example.com/missing.png", "a.png")).toBe("failed");

    fetchSpy.mockRejectedValueOnce(new Error("cors"));
    expect(await downloadFromUrl("https://cdn.example.com/cors.png", "a.png")).toBe("failed");
    expect(clicks).toHaveLength(1);
  });

  it("resolves relative URLs against <base href> like the anchor does, so a CDN base is fetched instead of navigated to", async () => {
    const base = document.createElement("base");
    base.href = "https://cdn.example.com/assets/";
    document.head.appendChild(base);
    const clicks: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function click(this: HTMLAnchorElement) {
      clicks.push(this.href);
    });
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response(new Blob(["img"]), { status: 200 }));
    try {
      expect(await downloadFromUrl("scan.png", "scan.png")).toBe("started");
      expect(fetchSpy).toHaveBeenCalledWith("https://cdn.example.com/assets/scan.png");
      expect(clicks).toEqual(["blob:mock/1"]);
    } finally {
      base.remove();
    }
  });

  it("returns unsupported in mobile embedded WebViews and failed on empty/unsupported URL or click error", async () => {
    expect(await downloadFromUrl("   ", "a.png")).toBe("failed");
    expect(await downloadFromUrl("ftp://example.com/a.png", "a.png")).toBe("failed");
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(await downloadFromUrl("blob:existing/1", "a.png")).toBe("failed");
    expect(document.querySelector("a")).toBeNull();
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue(DINGTALK_UA);
    expect(await downloadFromUrl("blob:existing/1", "a.png")).toBe("unsupported");
    expect(await downloadFromUrl("https://cdn.example.com/a.png", "a.png")).toBe("unsupported");
  });
});

describe("isMobileEmbeddedWebView", () => {
  it("is true only for DingTalk / WeChat / Lark containers on mobile devices", () => {
    for (const ua of Object.values(MOBILE_UAS)) expect(isMobileEmbeddedWebView(ua)).toBe(true);
    for (const ua of Object.values(DESKTOP_UAS)) expect(isMobileEmbeddedWebView(ua)).toBe(false);
    expect(isMobileEmbeddedWebView("")).toBe(false);
  });
});
