// @vitest-environment happy-dom
/**
 * ImagePreview / ProtectedImageGallery。
 * 用户风险:预览里的按钮读屏只念英文类型名;受保护图片在预览里取不到或关闭后 blob URL 泄漏;
 * 对话框里打开预览按 Esc 连对话框一起关掉、未保存的草稿丢失。
 */
import { act, useState, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { MotionPolicy } from "../motion-policy";
import { Dialog } from "../primitives/dialog";
import { resetSkeletonDelayMs, setSkeletonDelayMs } from "../primitives/skeleton-delay";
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

beforeEach(() => setSkeletonDelayMs(0));
afterEach(async () => {
  for (const view of views.splice(0)) await view.unmount();
  resetSkeletonDelayMs();
  document.body.innerHTML = "";
});

/** 记录 acquire / release 的缓存(包一层真实缓存)。 */
function trackedCache(): { cache: DisplayUrlCache; acquired: string[]; released: string[] } {
  let n = 0;
  const inner = createDisplayUrlCache({ createUrl: () => `blob:test/${++n}`, revokeUrl: () => undefined });
  const acquired: string[] = [];
  const released: string[] = [];
  const cache: DisplayUrlCache = {
    ...inner,
    acquire: (id, load, options) =>
      inner.acquire(id, load, options).then((handle) => {
        acquired.push(id);
        const release = () => {
          released.push(id);
          handle.release();
        };
        return { url: handle.url, mime: handle.mime, release };
      }),
  };
  return { cache, acquired, released };
}

const DIRECT: ImagePreviewItem[] = [
  { src: "https://example.com/1.png", alt: "第一张" },
  { src: "https://example.com/2.png", alt: "第二张" },
  { src: "https://example.com/3.png", alt: "第三张" },
];

const STORED: ImagePreviewItem[] = [
  { src: "attachment:a", alt: "甲" },
  { src: "attachment:b", alt: "乙" },
  { src: "attachment:c", alt: "丙" },
  { src: "attachment:d", alt: "丁" },
];

function Controlled(props: Partial<ImagePreviewProps> & { initialOpen?: boolean }) {
  const { initialOpen = true, ...rest } = props;
  const [open, setOpen] = useState(initialOpen);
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
        {...rest}
        onOpenChange={(next) => {
          setOpen(next);
          rest.onOpenChange?.(next);
        }}
        onChange={(next) => {
          setCurrent(next);
          rest.onChange?.(next);
        }}
      />
    </>
  );
}

async function esc(): Promise<KeyboardEvent> {
  const event = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
  await act(async () => {
    (document.activeElement ?? document.body).dispatchEvent(event);
  });
  await settle(20);
  return event;
}

/** 首次打开要等分包(antd Image)加载完。 */
async function until(check: () => boolean, timeoutMs = 5000): Promise<void> {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > timeoutMs) throw new Error("等待超时");
    await settle(20);
  }
}

beforeEach(async () => {
  // 预热分包:之后各用例 settle 即可
  await import("./image-preview-impl");
});

describe("ImagePreview 文案与切换", () => {
  it("未打开过不挂载(不拉分包、不建容器)", async () => {
    await render(<Controlled initialOpen={false} />);
    await settle(30);
    expect(query("pv")).toBeNull();
    await click(get("opener"));
    await until(() => query("pv")?.querySelector('[role="dialog"]') != null);
  });

  it("按钮读屏名与页码走文案目录(中文缺省, en 可切换)", async () => {
    await render(<Controlled />);
    await settle(50);
    expect(get("pv-close").getAttribute("aria-label")).toBe("关闭");
    expect(get("pv-prev").getAttribute("aria-label")).toBe("上一张");
    expect(get("pv-next").getAttribute("aria-label")).toBe("下一张");
    expect(get("pv-zoom-in").getAttribute("aria-label")).toBe("放大");
    expect(get("pv-zoom-out").getAttribute("aria-label")).toBe("缩小");
    expect(get("pv-rotate").getAttribute("aria-label")).toBe("旋转");
    expect(get("pv-download").getAttribute("aria-label")).toBe("下载");
    expect(get("pv-counter").textContent).toBe("1 / 3");
    // 缩到最小时「缩小」禁用
    expect((get("pv-zoom-out") as HTMLButtonElement).disabled).toBe(true);
    const dialog = get("pv").querySelector('[role="dialog"]');
    expect(dialog?.getAttribute("aria-label")).toBe("第一张");
  });

  it("locale=en 与 labels 覆盖", async () => {
    await render(<Controlled locale="en" labels={{ rotate: "Turn" }} />);
    await settle(50);
    expect(get("pv-close").getAttribute("aria-label")).toBe("Close");
    expect(get("pv-next").getAttribute("aria-label")).toBe("Next");
    expect(get("pv-rotate").getAttribute("aria-label")).toBe("Turn");
    expect(get("pv-download").getAttribute("aria-label")).toBe("Download");
  });

  it("下一张:受控 onChange,页码与当前图片随之更新", async () => {
    const onChange = vi.fn();
    await render(<Controlled onChange={onChange} />);
    await settle(50);
    await click(get("pv-next"));
    await settle(20);
    expect(onChange).toHaveBeenCalledWith(1);
    expect(get("pv-counter").textContent).toBe("2 / 3");
    expect(get("pv").querySelector("img")?.getAttribute("src")).toBe("https://example.com/2.png");
  });

  it("关闭按钮 → onOpenChange(false)", async () => {
    const onOpenChange = vi.fn();
    await render(<Controlled onOpenChange={onOpenChange} />);
    await settle(50);
    await click(get("pv-close"));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

});

describe("ImagePreview 受控越界与占位", () => {
  it("图集缩短使受控 current 越界:按夹紧后的下标通知 onChange", async () => {
    const onChange = vi.fn();
    const props = { open: true, current: 2, onChange, onOpenChange: vi.fn(), testId: "pv" };
    const view = await render(<ImagePreview items={DIRECT} {...props} />);
    await settle(50);
    expect(onChange).not.toHaveBeenCalled();
    await view.rerender(<ImagePreview items={DIRECT.slice(0, 1)} {...props} />);
    await settle(20);
    expect(onChange).toHaveBeenCalledWith(0);
  });

  it("没取到的张不给 antd 空 src", async () => {
    const load = vi.fn(() => new Promise<Blob>(() => undefined));
    await render(<Controlled items={STORED} load={load} cache={createDisplayUrlCache()} />);
    await settle(50);
    expect(get("pv-pending")).toBeTruthy();
    expect(document.body.querySelectorAll('img[src=""]')).toHaveLength(0);
  });
});

describe("ImagePreview 受保护图片", () => {
  it("受保护图片:只取当前张与相邻张,取到前显示骨架;关闭后全部 release", async () => {
    const { cache, acquired, released } = trackedCache();
    const resolvers = new Map<string, (blob: Blob) => void>();
    const load = vi.fn((id: string) => new Promise<Blob>((resolve) => resolvers.set(id, resolve)));
    await render(<Controlled items={STORED} load={load} cache={cache} />);
    await settle(50);
    expect(load.mock.calls.map(([id]) => id)).toEqual(["a", "b"]);
    expect(get("pv-pending").getAttribute("aria-busy")).toBe("true");
    await act(async () => {
      resolvers.get("a")?.(new Blob(["a"]));
      resolvers.get("b")?.(new Blob(["b"]));
    });
    await settle(20);
    expect(query("pv-pending")).toBeNull();
    expect(get("pv").querySelector("img")?.getAttribute("src")).toBe("blob:test/1");
    // 翻到第二张:预取第三张
    await click(get("pv-next"));
    await settle(20);
    expect(load.mock.calls.map(([id]) => id)).toEqual(["a", "b", "c"]);
    await act(async () => resolvers.get("c")?.(new Blob(["c"])));
    await settle(20);
    expect(acquired.sort()).toEqual(["a", "b", "c"]);
    await click(get("pv-close"));
    await settle(20);
    expect(released.sort()).toEqual(["a", "b", "c"]);
  });

  it("关闭预览时中止在途的取图请求", async () => {
    const { cache } = trackedCache();
    const signals: AbortSignal[] = [];
    const load = vi.fn((_id: string, signal: AbortSignal) => {
      signals.push(signal);
      return new Promise<Blob>(() => undefined);
    });
    await render(<Controlled items={STORED} load={load} cache={cache} />);
    await settle(50);
    expect(signals.length).toBeGreaterThan(0);
    expect(signals.every((signal) => !signal.aborted)).toBe(true);
    await click(get("pv-close"));
    await settle(20);
    expect(signals.every((signal) => signal.aborted)).toBe(true);
  });

  it("卸载时释放;加载中卸载则放弃这次加载,迟到的结果不入缓存", async () => {
    const { cache, released } = trackedCache();
    let finish: (blob: Blob) => void = () => undefined;
    const load = vi.fn((id: string) => (id === "a" ? Promise.resolve(new Blob(["a"])) : new Promise<Blob>((resolve) => (finish = resolve))));
    const view = await render(<Controlled items={STORED.slice(0, 2)} load={load} cache={cache} />);
    await settle(50);
    await view.unmount();
    views.splice(views.indexOf(view), 1);
    expect(released).toEqual(["a"]);
    await act(async () => finish(new Blob(["b"])));
    expect(released).toEqual(["a"]);
    expect(cache.peek("b")).toBeUndefined();
  });

  it("取不到的图片显示失败提示;没给 load 的受保护 src 直接失败", async () => {
    await render(<Controlled items={[{ src: "attachment:x", alt: "合同" }]} load={() => Promise.reject(new Error("401"))} cache={createDisplayUrlCache()} />);
    await settle(50);
    expect(get("pv-failed").textContent).toBe("图片加载失败");
  });

  it("翻出当前张 ±1 窗口的图片立即 release,翻回来重新取", async () => {
    const { cache, released } = trackedCache();
    const load = vi.fn((id: string) => Promise.resolve(new Blob([id])));
    await render(<Controlled items={STORED} load={load} cache={cache} />);
    await settle(50);
    await click(get("pv-next"));
    await settle(20);
    expect(released).toEqual([]);
    await click(get("pv-next"));
    await settle(20);
    // 当前第 3 张:窗口是 b / c / d,a 已释放
    expect(released).toEqual(["a"]);
    expect(load.mock.calls.map(([id]) => id)).toEqual(["a", "b", "c", "d"]);
    // 翻回第 1 张:窗口 a / b,c / d 释放,a 重新取到
    await click(get("pv-prev"));
    await click(get("pv-prev"));
    await settle(20);
    expect([...released].sort()).toEqual(["a", "c", "d"]);
    expect(get("pv-counter").textContent).toBe("1 / 4");
    expect(get("pv").querySelector("img")?.getAttribute("src")).toMatch(/^blob:test\//);
  });
});

describe("ImagePreview 层、主题与动效", () => {
  it("每次打开把容器移到 body 末尾:排在之后才打开的 Dialog 后面,不被 Dialog 当成被盖住的层", async () => {
    await render(<Controlled initialOpen={false} />);
    await click(get("opener"));
    await until(() => query("pv")?.querySelector('[role="dialog"]') != null);
    await click(get("pv-close"));
    await settle(20);
    const later = document.body.appendChild(document.createElement("div"));
    expect(document.body.lastElementChild).toBe(later);
    await click(get("opener"));
    await settle(30);
    expect(document.body.lastElementChild).toBe(get("pv"));
  });

  it("单张不显示页码", async () => {
    await render(<Controlled items={DIRECT.slice(0, 1)} />);
    await settle(50);
    expect(query("pv-counter")).toBeNull();
  });

  it("Esc:盖在 Dialog 上时只关预览,对话框不动", async () => {
    const dialogClose = vi.fn();
    const previewChange = vi.fn();
    function Host() {
      const [open, setOpen] = useState(false);
      return (
        <Dialog open onClose={dialogClose} title="编辑" testId="host">
          <button type="button" data-test-id="opener" onClick={() => setOpen(true)}>
            查看
          </button>
          <ImagePreview
            items={DIRECT}
            open={open}
            motion="none"
            onOpenChange={(next) => {
              previewChange(next);
              setOpen(next);
            }}
            testId="pv"
          />
        </Dialog>
      );
    }
    await render(<Host />);
    await settle(50);
    await click(get("opener"));
    await settle(80);
    const event = await esc();
    expect(event.defaultPrevented).toBe(true);
    expect(previewChange).toHaveBeenCalledTimes(1);
    expect(previewChange).toHaveBeenCalledWith(false);
    expect(dialogClose).not.toHaveBeenCalled();
    await esc();
    expect(dialogClose).toHaveBeenCalledTimes(1);
    expect(previewChange).toHaveBeenCalledTimes(1);
  });

  it("主题:遮罩与关闭按钮用 token 类", async () => {
    await render(<Controlled />);
    await settle(50);
    const root = get("pv");
    expect(root.querySelector('[class*="-preview-mask"]')?.className).toContain("bg-overlay-scrim/80");
    expect(get("pv-close").className).toContain("bg-paper");
    expect(get("pv-actions").className).toContain("bg-paper");
  });

  it("缺省带 antd 淡入(对照)", async () => {
    await render(<Controlled />);
    await settle(50);
    expect(get("pv").querySelector('[role="dialog"]')?.className ?? "").toMatch(/fade/);
  });

  it("减少动态 / MotionPolicy none:不带淡入类名", async () => {
    await render(
      <MotionPolicy level="none">
        <Controlled />
      </MotionPolicy>,
    );
    await settle(50);
    const dialog = get("pv").querySelector('[role="dialog"]');
    expect(dialog?.className ?? "").not.toMatch(/fade/);
  });

  it("系统减少动态:不带淡入类名", async () => {
    installReducedMotion(true);
    await render(<Controlled />);
    await settle(50);
    const dialog = get("pv").querySelector('[role="dialog"]');
    expect(dialog?.className ?? "").not.toMatch(/fade/);
    installReducedMotion(false);
  });
});

describe("ProtectedImageGallery", () => {
  it("缩略图按钮带读屏名;点击第 2 张在该张打开预览", async () => {
    await render(<ProtectedImageGallery items={DIRECT} motion="none" testId="gal" />);
    expect(get("gal-thumb-1").getAttribute("aria-label")).toBe("查看大图：第二张");
    expect(get("gal-thumb-1").querySelector("img")?.getAttribute("src")).toBe("https://example.com/2.png");
    expect(query("gal-preview")).toBeNull();
    await click(get("gal-thumb-1"));
    await settle(50);
    expect(get("gal-preview-counter").textContent).toBe("2 / 3");
    expect(get("gal-preview").querySelector("img")?.getAttribute("src")).toBe("https://example.com/2.png");
    await click(get("gal-preview-close"));
    await settle(20);
    expect(get("gal-preview").querySelector('[role="dialog"]')).toBeNull();
  });

  it("失败的缩略图不套重试按钮(按钮里不能再有按钮)", async () => {
    await render(<ProtectedImageGallery items={[{ src: "attachment:x", alt: "合同" }]} load={() => Promise.reject(new Error("401"))} cache={createDisplayUrlCache()} testId="gal" />);
    await settle(30);
    expect(get("gal-thumb-0").querySelector("button")).toBeNull();
    expect(get("gal-thumb-0").textContent).toContain("[合同]");
  });
});
