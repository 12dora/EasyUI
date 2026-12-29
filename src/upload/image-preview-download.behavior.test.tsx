// @vitest-environment happy-dom
/**
 * ImagePreview / ProtectedImageGallery 下载行为。
 */
import { act, useState, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { resetSkeletonDelayMs, setSkeletonDelayMs } from "../primitives/skeleton-delay";
import { toast, toastBus } from "../toast";
import { createDisplayUrlCache, type DisplayUrlCache } from "./display-url-cache";
import { ImagePreview, type ImagePreviewItem, type ImagePreviewProps } from "./image-preview";
import { ProtectedImageGallery } from "./protected-image-gallery";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const views: MountedView[] = [];
async function render(node: ReactNode): Promise<MountedView> {
  const view = await mount(node);
  views.push(view);
  return view;
}
const get = (id: string) => byTestId(document.body, id);
const query = (id: string) => document.querySelector<HTMLElement>(`[data-test-id="${id}"]`);

beforeEach(async () => {
  setSkeletonDelayMs(0);
  toast.clear();
  await import("./image-preview-impl");
});

afterEach(async () => {
  for (const view of views.splice(0)) await view.unmount();
  resetSkeletonDelayMs();
  toast.clear();
  document.body.innerHTML = "";
});

function makeCache(): DisplayUrlCache {
  let n = 0;
  return createDisplayUrlCache({ createUrl: () => `blob:test/${++n}`, revokeUrl: () => undefined });
}

const DIRECT: ImagePreviewItem[] = [
  { src: "https://example.com/1.png", alt: "第一张" },
  { src: "https://example.com/2.png", alt: "第二张" },
  { src: "https://example.com/3.png", alt: "第三张" },
];

const STORED: ImagePreviewItem[] = [
  { src: "attachment:a", alt: "甲" },
  { src: "attachment:b", alt: "乙" },
];

function Controlled(props: Partial<ImagePreviewProps>) {
  const [open, setOpen] = useState(true);
  const [current, setCurrent] = useState(0);
  return (
    <>
      <button type="button" data-test-id="opener" onClick={() => setOpen(true)}>
        open
      </button>
      <ImagePreview
        items={DIRECT}
        open={open}
        current={current}
        testId="pv"
        {...props}
        onOpenChange={setOpen}
        onChange={setCurrent}
      />
    </>
  );
}

async function fireImg(type: "load" | "error", rootId = "pv"): Promise<void> {
  await act(async () => {
    const img = get(rootId).querySelector("img");
    if (!img) throw new Error(`Missing <img> in ${rootId}`);
    img.dispatchEvent(new Event(type));
  });
}

function spyAnchorClicks(): { clicks: { href: string; download: string }[]; restore: () => void } {
  const clicks: { href: string; download: string }[] = [];
  const spy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function onClick(this: HTMLAnchorElement) {
    clicks.push({ href: this.href, download: this.download });
  });
  return { clicks, restore: () => spy.mockRestore() };
}

describe("ImagePreview 下载 · 滑动与受控列表变化", () => {
  it("前后切换幻灯片后下载当前张;文件名依次取 downloadName → alt(含句点版本号) → 通用名 + 图片扩展名", async () => {
    const { clicks, restore } = spyAnchorClicks();
    try {
      const mimes: Record<string, string> = { a: "image/jpeg", b: "image/png", c: "image/avif" };
      const load = vi.fn((id: string) => Promise.resolve(new Blob([id], { type: mimes[id] ?? "" })));
      const items: ImagePreviewItem[] = [
        { src: "attachment:a", alt: "Invoice v1.2" },
        { src: "attachment:b", alt: "乙页", downloadName: "合同回签.png" },
        { src: "attachment:c", alt: "" },
      ];
      await render(<Controlled items={items} load={load} cache={makeCache()} />);
      await settle(50);
      await fireImg("load");
      await click(get("pv-download"));
      expect(clicks.at(-1)).toEqual({ href: "blob:test/1", download: "Invoice v1.2.jpg" });
      await click(get("pv-next"));
      await settle(20);
      expect((get("pv-download") as HTMLButtonElement).disabled).toBe(true);
      await fireImg("load");
      await click(get("pv-download"));
      expect(clicks.at(-1)).toEqual({ href: "blob:test/2", download: "合同回签.png" });
      await click(get("pv-next"));
      await settle(20);
      await fireImg("load");
      await click(get("pv-download"));
      expect(clicks.at(-1)).toEqual({ href: "blob:test/3", download: "image.avif" });
      await click(get("pv-prev"));
      await settle(20);
      expect((get("pv-download") as HTMLButtonElement).disabled).toBe(true);
      await fireImg("load");
      await click(get("pv-download"));
      expect(clicks.at(-1)).toEqual({ href: "blob:test/2", download: "合同回签.png" });
    } finally {
      restore();
    }
  });

  it("打开期间 items 替换或缩短时夹紧索引并下载新的当前张", async () => {
    const { clicks, restore } = spyAnchorClicks();
    try {
      function ShrinkingHost() {
        const [items, setItems] = useState<readonly ImagePreviewItem[]>(DIRECT);
        const [current, setCurrent] = useState(2);
        return (
          <>
            <button
              type="button"
              data-test-id="shrink"
              onClick={() => setItems([{ src: "data:image/svg+xml;utf8,<svg/>", alt: "架构图 v2.0" }])}
            >
              shrink
            </button>
            <ImagePreview items={items} open current={current} onChange={setCurrent} onOpenChange={() => undefined} testId="pv" />
          </>
        );
      }
      await render(<ShrinkingHost />);
      await settle(50);
      await fireImg("load");
      expect((get("pv-download") as HTMLButtonElement).disabled).toBe(false);
      await click(get("shrink"));
      await settle(20);
      expect((get("pv-download") as HTMLButtonElement).disabled).toBe(true);
      await fireImg("load");
      await click(get("pv-download"));
      expect(clicks).toEqual([{ href: "data:image/svg+xml;utf8,<svg/>", download: "架构图 v2.0.svg" }]);
    } finally {
      restore();
    }
  });
});

describe("ImagePreview 下载 · 加载门控与快速关闭重开", () => {
  it("仅在当前 <img> 触发 load 后启用,触发 error 或切换图片时重置为禁用", async () => {
    const { clicks, restore } = spyAnchorClicks();
    try {
      let resolveA: (blob: Blob) => void = () => undefined;
      const load = vi.fn((id: string) =>
        id === "a" ? new Promise<Blob>((resolve) => (resolveA = resolve)) : Promise.reject(new Error("404")),
      );
      await render(<Controlled items={STORED} load={load} cache={makeCache()} />);
      await settle(50);
      expect((get("pv-download") as HTMLButtonElement).disabled).toBe(true);
      await act(async () => resolveA(new Blob(["a"], { type: "image/jpeg" })));
      await settle(20);
      expect((get("pv-download") as HTMLButtonElement).disabled).toBe(true);
      await fireImg("load");
      expect((get("pv-download") as HTMLButtonElement).disabled).toBe(false);
      await fireImg("error");
      expect((get("pv-download") as HTMLButtonElement).disabled).toBe(true);
      await click(get("pv-download"));
      expect(clicks).toEqual([]);
      await fireImg("load");
      expect((get("pv-download") as HTMLButtonElement).disabled).toBe(false);
      await click(get("pv-next"));
      await settle(20);
      expect((get("pv-download") as HTMLButtonElement).disabled).toBe(true);
    } finally {
      restore();
    }
  });

  it("退场动画移除 DOM 前快速关闭又重开:按既有 <img> 的 complete 与 naturalWidth 恢复启用或保持禁用", async () => {
    await render(<Controlled />);
    await settle(50);
    const img = get("pv").querySelector("img")!;
    Object.defineProperty(img, "complete", { value: true, configurable: true });
    Object.defineProperty(img, "naturalWidth", { value: 240, configurable: true });
    await fireImg("load");
    expect((get("pv-download") as HTMLButtonElement).disabled).toBe(false);

    // 关闭后立即重开(同一 <img> 仍在 DOM 且不再触发新的 load 事件):根据 complete && naturalWidth > 0 恢复启用
    await click(get("pv-close"));
    await click(get("opener"));
    await settle(20);
    expect(get("pv").querySelector("img")).toBe(img);
    expect((get("pv-download") as HTMLButtonElement).disabled).toBe(false);

    // complete 但 naturalWidth === 0(解码失败的残留在场 <img>):重开后保持禁用
    Object.defineProperty(img, "naturalWidth", { value: 0, configurable: true });
    await click(get("pv-close"));
    await click(get("opener"));
    await settle(20);
    expect((get("pv-download") as HTMLButtonElement).disabled).toBe(true);
  });
});

describe("ImagePreview 下载 · 自定义钩子、跨域兜底与缩略图透传", () => {
  it("ProtectedImageGallery 把 download / downloadName 透传给预览下载", async () => {
    const { clicks, restore } = spyAnchorClicks();
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(new Blob(["png"], { type: "image/png" }), { status: 200 }));
    const customDownload = vi.fn();
    try {
      const items: ImagePreviewItem[] = [
        { src: "https://example.com/1.png", alt: "第一张", download: customDownload },
        { src: "https://example.com/2.png", alt: "第二张", downloadName: "回签件-02.png" },
      ];
      await render(<ProtectedImageGallery items={items} motion="none" testId="gal" />);
      expect(query("gal-preview")).toBeNull();
      await click(get("gal-thumb-1"));
      await settle(50);
      await fireImg("load", "gal-preview");
      await click(get("gal-preview-download"));
      await settle(20);
      expect(fetchSpy).toHaveBeenCalledWith("https://example.com/2.png");
      expect(clicks.at(-1)?.download).toBe("回签件-02.png");
      expect(clicks.at(-1)?.href).toMatch(/^blob:/);
      await click(get("gal-preview-prev"));
      await settle(20);
      await fireImg("load", "gal-preview");
      await click(get("gal-preview-download"));
      expect(customDownload).toHaveBeenCalledTimes(1);
    } finally {
      fetchSpy.mockRestore();
      restore();
    }
  });

  it("http(s) 缺省经 downloadFromUrl(fetch + triggerBrowserDownload)下载;拉取失败或环境不支持时弹本地化 toast 且不跳转", async () => {
    const { clicks, restore } = spyAnchorClicks();
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    try {
      await render(<Controlled items={[{ src: "https://cdn.example.com/scan", alt: "回单 v1.1" }]} />);
      await settle(50);
      await fireImg("load");

      fetchSpy.mockResolvedValueOnce(new Response(new Blob(["bmp"], { type: "image/bmp" }), { status: 200 }));
      await click(get("pv-download"));
      await settle(20);
      expect(clicks).toHaveLength(1);
      expect(clicks[0]?.download).toBe("回单 v1.1.bmp");
      expect(clicks[0]?.href).toMatch(/^blob:/);
      expect(toastBus.getSnapshot()).toEqual([]);

      fetchSpy.mockResolvedValueOnce(new Response("forbidden", { status: 403 }));
      await click(get("pv-download"));
      await settle(20);
      expect(toastBus.getSnapshot().map((t) => t.message)).toEqual(["下载失败"]);
      toast.clear();

      const uaSpy = vi
        .spyOn(navigator, "userAgent", "get")
        .mockReturnValue("Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 DingTalk/8.0.0");
      try {
        await click(get("pv-download"));
        await settle(20);
        expect(toastBus.getSnapshot().map((t) => t.message)).toEqual(["当前环境不支持下载"]);
      } finally {
        uaSpy.mockRestore();
      }
    } finally {
      fetchSpy.mockRestore();
      restore();
    }
  });
});
