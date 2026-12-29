// @vitest-environment happy-dom
/**
 * 用户风险:在桌面浏览器里预览「手机宽度」时,浮层(挂在 body 上的 Dialog / SlideOver)仍按真实窗口排版:
 * Dialog 是桌面卡片、SlideOver 宽过手机、表格不换卡片 —— 预览与真机不一致。这里钉住:Provider 的值穿过 portal,
 * 模拟宽度 < 48rem 时 `useIsPhone` / `useOverlayCompact` 为真、Dialog 整宽 sheet、SlideOver 宽度夹到模拟宽度;
 * 没有 Provider(或 width=null)时真实视口行为不变。
 */
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { Dialog } from "./dialog";
import { SlideOver } from "./slide-over";
import { SimulatedViewportProvider, isSimulatedPhoneWidth, useSimulatedPhone, useSimulatedViewportWidth } from "./simulated-viewport";
import { useOverlayCompact } from "./use-compact-layout";
import { useIsPhone } from "./use-media-query";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

function Probe({ id }: { id: string }) {
  const overlay = useOverlayCompact();
  return (
    <span data-test-id={id} data-phone={String(useIsPhone())} data-sim={String(useSimulatedViewportWidth())} data-sim-phone={String(useSimulatedPhone())} data-compact={String(overlay.compact)} />
  );
}

function node(testId: string): HTMLElement {
  const found = document.body.querySelector<HTMLElement>(`[data-test-id='${testId}']`);
  if (!found) throw new Error(`missing ${testId}`);
  return found;
}

function classesOf(element: Element | null | undefined): string[] {
  if (!(element instanceof HTMLElement)) throw new Error("节点不存在");
  return element.className.split(/\s+/);
}

describe("SimulatedViewportProvider — hooks", () => {
  it("没有 Provider:真实视口(happy-dom 桌面宽)不是手机", async () => {
    view = await mount(<Probe id="p" />);
    const probe = node("p");
    expect(probe.dataset.phone).toBe("false");
    expect(probe.dataset.sim).toBe("null");
    expect(probe.dataset.simPhone).toBe("false");
  });

  it("390px:useIsPhone / useOverlayCompact 都按手机", async () => {
    view = await mount(<SimulatedViewportProvider width={390}><Probe id="p" /></SimulatedViewportProvider>);
    const probe = node("p");
    expect(probe.dataset.phone).toBe("true");
    expect(probe.dataset.sim).toBe("390");
    expect(probe.dataset.compact).toBe("true");
  });

  it("≥ 48rem(如 820px 平板)不算手机;width=null 取消外层的模拟;内层覆盖外层", async () => {
    view = await mount(
      <SimulatedViewportProvider width={390}>
        <SimulatedViewportProvider width={820}><Probe id="tablet" /></SimulatedViewportProvider>
        <SimulatedViewportProvider width={null}><Probe id="real" /></SimulatedViewportProvider>
      </SimulatedViewportProvider>,
    );
    expect(node("tablet").dataset.phone).toBe("false");
    expect(node("tablet").dataset.sim).toBe("820");
    expect(node("real").dataset.phone).toBe("false");
    expect(node("real").dataset.sim).toBe("null");
  });

  it("isSimulatedPhoneWidth:48rem 边界(默认根字号 16px = 768)", () => {
    expect(isSimulatedPhoneWidth(767)).toBe(true);
    expect(isSimulatedPhoneWidth(768)).toBe(false);
    expect(isSimulatedPhoneWidth(null)).toBe(false);
  });

  it("水合稳定:服务端按 16px 判定(820px 不是手机);客户端根字号 20px 时 48rem = 960px,820px 是手机", async () => {
    const html = renderToStaticMarkup(<SimulatedViewportProvider width={820}><Probe id="p" /></SimulatedViewportProvider>);
    expect(html).toContain('data-phone="false"');
    expect(html).toContain('data-sim-phone="false"');
    document.documentElement.style.fontSize = "20px";
    try {
      view = await mount(<SimulatedViewportProvider width={820}><Probe id="p" /></SimulatedViewportProvider>);
      expect(node("p").dataset.simPhone).toBe("true");
      expect(node("p").dataset.phone).toBe("true");
    } finally {
      document.documentElement.style.fontSize = "";
    }
  });

  it("非正数 / NaN 宽度视为没有模拟", async () => {
    view = await mount(<SimulatedViewportProvider width={0}><Probe id="p" /></SimulatedViewportProvider>);
    expect(node("p").dataset.sim).toBe("null");
  });
});

describe("SimulatedViewportProvider — 穿过 portal 的浮层", () => {
  it("Dialog 在模拟手机里是整宽 sheet:没有 sm: 桌面卡片类,宽度夹到模拟宽度,留白 16px;正文里的 hook 也是手机", async () => {
    view = await mount(
      <SimulatedViewportProvider width={390}>
        <Dialog open onClose={() => undefined} title="新建" labels={{ close: "关闭" }} testId="dlg" footer={<span data-test-id="foot" />}>
          <Probe id="in-dialog" />
        </Dialog>
      </SimulatedViewportProvider>,
    );
    const panel = node("dlg-panel");
    const classes = classesOf(panel);
    expect(classes).toContain("rounded-none");
    expect(classes).not.toContain("sm:rounded-[var(--radius-dialog)]");
    expect(classes).not.toContain("max-w-xl");
    expect(panel.style.maxWidth).toBe("390px");
    expect(panel.getAttribute("data-simulated-phone")).toBe("true");
    expect(classesOf(node("dlg")).some((name) => name.startsWith("sm:"))).toBe(false);
    expect(classesOf(node("dlg-close").parentElement)).toContain("px-4");
    expect(classesOf(node("foot").parentElement)).toContain("px-4");
    expect(node("in-dialog").dataset.phone).toBe("true");
    expect(node("in-dialog").dataset.compact).toBe("true");
  });

  it("Dialog 没有 Provider:桌面卡片原样(sm: 类、max-w、无 data-simulated-phone)", async () => {
    view = await mount(<Dialog open onClose={() => undefined} title="新建" labels={{ close: "关闭" }} testId="dlg"><p>正文</p></Dialog>);
    const panel = node("dlg-panel");
    expect(classesOf(panel)).toContain("sm:rounded-[var(--radius-dialog)]");
    expect(classesOf(panel)).toContain("max-w-xl");
    expect(panel.style.maxWidth).toBe("");
    expect(panel.hasAttribute("data-simulated-phone")).toBe(false);
  });

  it("SlideOver:宽度夹到模拟宽度(而不是整个窗口),贴居中模拟列的边;留白 16px;正文 hook 是手机", async () => {
    view = await mount(
      <SimulatedViewportProvider width={390}>
        <SlideOver open onClose={() => undefined} title="详情" size="lg" testId="so" footer={<span data-test-id="foot" />}>
          <Probe id="in-so" />
        </SlideOver>
      </SimulatedViewportProvider>,
    );
    const panel = node("so-panel");
    expect(panel.style.maxWidth).toBe("390px");
    expect(panel.style.getPropertyValue("--simulated-inset")).toContain("390px");
    expect(classesOf(panel)).toContain("right-[max(0px,var(--simulated-inset))]");
    expect(classesOf(panel)).not.toContain("right-0");
    expect(classesOf(panel)).toContain("w-[min(42rem,100vw)]");
    expect(classesOf(node("foot").parentElement)).toContain("px-4");
    expect(node("in-so").dataset.compact).toBe("true");
  });

  it("SlideOver side=left 用 left 边距;没有 Provider 不写 maxWidth / 边距", async () => {
    view = await mount(
      <SimulatedViewportProvider width={390}>
        <SlideOver open onClose={() => undefined} side="left" label="目录" testId="left">
          <p>x</p>
        </SlideOver>
      </SimulatedViewportProvider>,
    );
    expect(node("left-panel").style.getPropertyValue("--simulated-inset")).toContain("390px");
    expect(classesOf(node("left-panel"))).toContain("left-[max(0px,var(--simulated-inset))]");
    await view.unmount();
    view = null;
    view = await mount(<SlideOver open onClose={() => undefined} label="目录" testId="plain"><p>x</p></SlideOver>);
    const panel = node("plain-panel");
    expect(panel.style.maxWidth).toBe("");
    expect(panel.style.getPropertyValue("--simulated-inset")).toBe("");
    expect(classesOf(panel)).toContain("right-0");
  });
});
