// @vitest-environment happy-dom
/**
 * 用户风险:二维码读屏朗读出密钥、过期后无法刷新;面包屑当前页仍是链接、手机端挤爆一行;
 * 轮播在「减少动态」下仍自动翻页,或悬停 / 聚焦时继续跑。
 */
import { act, createRef, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

const phone = vi.hoisted(() => ({ value: false }));
vi.mock("../primitives/use-media-query", async (original) => ({ ...(await original<object>()), useIsPhone: () => phone.value }));


import { byTestId, click, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { Breadcrumb, breadcrumbSlots } from "./breadcrumb";
import { Carousel } from "./carousel";
import { MotionPolicy } from "../motion-policy";
import { EasyRouterProvider } from "../router/router";
import { QrCode, type QrCodeHandle } from "./qr-code";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
  installReducedMotion(false);
  phone.value = false;
});

const CRUMBS = [
  { key: "a", title: "首页", href: "/a" },
  { key: "b", title: "组织", href: "/b" },
  { key: "c", title: "部门", href: "/c" },
  { key: "d", title: "小组", href: "/d" },
  { key: "e", title: "张三" },
];

describe("QrCode", () => {
  it("用途作为无障碍名称,不暴露编码内容,默认 svg", async () => {
    view = await mount(<QrCode value="otpauth://totp/x?secret=SECRET" aria-label="扫码绑定" testId="qr" />);
    const root = byTestId(view.host, "qr");
    expect(root.getAttribute("role")).toBe("img");
    expect(root.getAttribute("aria-label")).toBe("扫码绑定");
    expect(root.outerHTML).not.toContain("SECRET");
    expect(root.querySelector("svg")).not.toBeNull();
  });

  it("过期显示库内文案与刷新按钮", async () => {
    const onRefresh = vi.fn();
    view = await mount(<QrCode value="x" status="expired" onRefresh={onRefresh} locale="en" testId="qr" />);
    expect(byTestId(view.host, "qr-status").textContent).toContain("QR code expired");
    expect(byTestId(view.host, "qr").getAttribute("role")).toBe("group");
    await click(byTestId(view.host, "qr-refresh"));
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });
});

describe("QrCode download", () => {
  it("canvas:导出码本身的 PNG,并返回 data URL", async () => {
    const handle = createRef<QrCodeHandle>();
    view = await mount(<QrCode ref={handle} value="x" type="canvas" status="expired" testId="qr" />);
    const canvas = byTestId(view.host, "qr").querySelector("canvas")!;
    canvas.toDataURL = () => "data:image/png;base64,QR";
    const clicked = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    expect(await handle.current!.download("invite")).toBe("data:image/png;base64,QR");
    expect(clicked).toHaveBeenCalledTimes(1);
    expect((clicked.mock.contexts[0] as HTMLAnchorElement).download).toBe("invite.png");
    clicked.mockRestore();
  });

  it("svg:码的 svg 序列化后画到同尺寸 canvas,导出 PNG(浅底)", async () => {
    const handle = createRef<QrCodeHandle>();
    view = await mount(<QrCode ref={handle} value="x" size={120} testId="qr" />);
    let loadedSrc = "";
    class FakeImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(value: string) {
        loadedSrc = value;
        queueMicrotask(() => this.onload?.());
      }
    }
    vi.stubGlobal("Image", FakeImage);
    const drawImage = vi.fn();
    const fillRect = vi.fn();
    const context = { fillStyle: "", fillRect, drawImage };
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(context as unknown as CanvasRenderingContext2D);
    const toDataURL = vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue("data:image/png;base64,SVG");
    const clicked = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    expect(await handle.current!.download("invite.png")).toBe("data:image/png;base64,SVG");
    expect(decodeURIComponent(loadedSrc)).toMatch(/^data:image\/svg\+xml;charset=utf-8,<svg[\s\S]*<path/);
    expect(fillRect).toHaveBeenCalledWith(0, 0, 120, 120);
    expect(drawImage).toHaveBeenCalledWith(expect.any(FakeImage), 0, 0, 120, 120);
    expect(toDataURL).toHaveBeenCalledWith("image/png");
    expect((clicked.mock.contexts[0] as HTMLAnchorElement).download).toBe("invite.png");
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
});

describe("Breadcrumb", () => {
  it("nav 名称取目录,当前页不是链接,其余项走路由链接", async () => {
    view = await mount(<Breadcrumb items={CRUMBS} testId="bc" />);
    const root = byTestId(view.host, "bc");
    expect(root.tagName).toBe("NAV");
    expect(root.getAttribute("aria-label")).toBe("面包屑");
    expect(byTestId(view.host, "bc-item-e").getAttribute("aria-current")).toBe("page");
    expect(byTestId(view.host, "bc-item-e").tagName).not.toBe("A");
    expect(byTestId(view.host, "bc-item-b").getAttribute("href")).toBe("/b");
  });

  it("手机端渲染:中间层级收进 ⋯ 菜单,菜单项同样走宿主注入的 Link", async () => {
    phone.value = true;
    const Link = ({ href, children, testId, role }: { href: string; children?: ReactNode; testId?: string; role?: string }) => <a href={href} role={role} data-host-link="" data-test-id={testId}>{children}</a>;
    view = await mount(<EasyRouterProvider router={{ Link, navigate: () => undefined }}><Breadcrumb items={CRUMBS} testId="bc" /></EasyRouterProvider>);
    expect(view.host.querySelector("[data-test-id='bc-item-b']")).toBeNull();
    expect(byTestId(view.host, "bc-item-a").hasAttribute("data-host-link")).toBe(true);
    await click(byTestId(view.host, "bc-more"));
    await settle(20);
    const menuLinks = [...document.querySelectorAll("[role='menuitem']")];
    expect(menuLinks.map((node) => node.getAttribute("href"))).toEqual(["/b", "/c"]);
    expect(menuLinks.every((node) => node.hasAttribute("data-host-link"))).toBe(true);
  });

  it("手机端折叠中间层级:首层 + ⋯ + 末两层", () => {
    const slots = breadcrumbSlots(CRUMBS, true);
    expect(slots.map((slot) => (slot.kind === "more" ? `more:${slot.hidden.length}` : slot.item.key))).toEqual(["a", "more:2", "d", "e"]);
    expect(breadcrumbSlots(CRUMBS.slice(0, 4), true).some((slot) => slot.kind === "more")).toBe(false);
  });
});

const SLIDES = [{ key: "1", content: "一" }, { key: "2", content: "二" }, { key: "3", content: "三" }];

describe("Carousel", () => {
  it("翻页按钮、位置文案与圆点 testId", async () => {
    view = await mount(<Carousel slides={SLIDES} testId="ca" />);
    expect(byTestId(view.host, "ca-prev").textContent).toBe("上一张");
    expect(byTestId(view.host, "ca-position").textContent).toBe("第 1 / 3 张");
    expect(byTestId(view.host, "ca-dot-2").getAttribute("aria-label")).toBe("第 3 / 3 张");
    expect(byTestId(view.host, "ca-dot-0").getAttribute("aria-current")).toBe("true");
    expect(byTestId(view.host, "ca-dot-1").hasAttribute("aria-current")).toBe(false);
  });

  it("不克隆幻灯片,非当前张 inert", async () => {
    const slides = SLIDES.map((slide) => ({ ...slide, content: <button type="button" data-test-id={`cta-${slide.key}`}>{slide.key}</button> }));
    view = await mount(<Carousel slides={slides} testId="ca" />);
    expect(view.host.querySelectorAll("[data-test-id='cta-1']")).toHaveLength(1);
    expect(byTestId(view.host, "ca-slide-0").hasAttribute("inert")).toBe(false);
    expect(byTestId(view.host, "ca-slide-1").hasAttribute("inert")).toBe(true);
  });

  it("MotionPolicy none 与 motion=none 都关闭自动播放,且不出暂停按钮", async () => {
    view = await mount(<MotionPolicy level="none"><Carousel slides={SLIDES} autoplay testId="ca" /></MotionPolicy>);
    expect(byTestId(view.host, "ca").getAttribute("data-autoplay")).toBe("off");
    expect(view.host.querySelector("[data-test-id='ca-pause']")).toBeNull();
    await view.unmount();
    view = await mount(<Carousel slides={SLIDES} autoplay motion="none" testId="ca" />);
    expect(byTestId(view.host, "ca").getAttribute("data-autoplay")).toBe("off");
  });

  it("暂停按钮切换自动播放;播放中位置文案不播报", async () => {
    view = await mount(<Carousel slides={SLIDES} autoplay testId="ca" />);
    expect(byTestId(view.host, "ca-position").getAttribute("aria-live")).toBe("off");
    await click(byTestId(view.host, "ca-pause"));
    expect(byTestId(view.host, "ca").getAttribute("data-autoplay")).toBe("off");
    expect(byTestId(view.host, "ca-pause").textContent).toBe("播放");
    expect(byTestId(view.host, "ca-position").getAttribute("aria-live")).toBe("polite");
  });

  it("焦点进入时暂停", async () => {
    view = await mount(<Carousel slides={SLIDES} autoplay testId="ca" />);
    await act(async () => { byTestId(view!.host, "ca-next").focus(); });
    expect(byTestId(view.host, "ca").getAttribute("data-autoplay")).toBe("off");
  });

  it("减少动态下强制关闭自动播放", async () => {
    installReducedMotion(true);
    view = await mount(<Carousel slides={SLIDES} autoplay testId="ca" />);
    expect(byTestId(view.host, "ca").getAttribute("data-autoplay")).toBe("off");
  });

  it("悬停与聚焦时暂停", async () => {
    view = await mount(<Carousel slides={SLIDES} autoplay testId="ca" />);
    const root = byTestId(view.host, "ca");
    expect(root.getAttribute("data-autoplay")).toBe("on");
    await act(async () => { root.dispatchEvent(new MouseEvent("mouseover", { bubbles: true, relatedTarget: document.body })); });
    await settle(0);
    expect(root.getAttribute("data-autoplay")).toBe("off");
  });
});
