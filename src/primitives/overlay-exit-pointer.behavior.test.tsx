// @vitest-environment happy-dom
/**
 * 用户风险:关掉对话框 / 抽屉后马上点触发按钮,点击被还在退场的遮罩吃掉(约 300 ms 内点不动);
 * 退场途中重新打开时,旧的退场没取消 —— 浮层先淡出再被卸载,或打开后又消失。
 * 退场期间整层 pointer-events-none;重新打开取消退场,浮层保持挂载并回到打开态。
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { DURATION } from "../motion";
import { Dialog } from "./dialog";
import { SlideOver } from "./slide-over";
import { useExitPresence } from "./use-overlay-motion";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
beforeEach(() => installReducedMotion(false));
afterEach(async () => {
  await view?.unmount();
  view = null;
  installReducedMotion(false);
});

const dialogRoot = () => document.body.querySelector<HTMLElement>("[data-dialog-phase]");
const sheetRoot = () => document.body.querySelector<HTMLElement>("[data-test-id='so']");

function dialog(open: boolean) {
  return <Dialog open={open} onClose={() => undefined} title="合同" labels={{ close: "关闭" }}>正文</Dialog>;
}

function sheet(open: boolean) {
  return <SlideOver open={open} onClose={() => undefined} label="目录" labels={{ close: "收起" }} testId="so">内容</SlideOver>;
}

describe("Dialog 退场期间不挡点击", () => {
  it("打开时可点;退场中整层 pointer-events-none(遮罩与面板继承),仍保持挂载做动画", async () => {
    view = await mount(dialog(true));
    expect(dialogRoot()?.classList.contains("pointer-events-none")).toBe(false);
    await view.rerender(dialog(false));
    expect(dialogRoot()?.getAttribute("data-dialog-phase")).toBe("exit");
    expect(dialogRoot()?.classList.contains("pointer-events-none")).toBe(true);
  });

  it("退场中面板 inert 且不再自称模态:带 pointer-events-auto 的后代也挡不住触发按钮、Tab 不进面板", async () => {
    view = await mount(<Dialog open onClose={() => undefined} title="合同" labels={{ close: "关闭" }}><button type="button" className="pointer-events-auto" data-test-id="inner">内部</button></Dialog>);
    const panel = () => document.body.querySelector<HTMLElement>("[role='dialog']")!;
    expect(panel().getAttribute("aria-modal")).toBe("true");
    expect(panel().hasAttribute("inert")).toBe(false);
    await view.rerender(<Dialog open={false} onClose={() => undefined} title="合同" labels={{ close: "关闭" }}><button type="button" className="pointer-events-auto" data-test-id="inner">内部</button></Dialog>);
    expect(panel().hasAttribute("inert")).toBe(true);
    expect(panel().hasAttribute("aria-modal")).toBe(false);
    expect(panel().querySelector("[data-test-id='inner']")?.closest("[inert]")).toBe(panel());
  });

  it("退场途中重新打开:取消退场,不卸载,回到打开态且可点", async () => {
    view = await mount(dialog(true));
    await view.rerender(dialog(false));
    await view.rerender(dialog(true));
    expect(dialogRoot()?.getAttribute("data-dialog-phase")).toBe("enter");
    expect(dialogRoot()?.classList.contains("pointer-events-none")).toBe(false);
    const reopened = document.body.querySelector<HTMLElement>("[role='dialog']");
    expect(reopened?.hasAttribute("inert")).toBe(false);
    expect(reopened?.getAttribute("aria-modal")).toBe("true");
    await settle(Math.round(DURATION.dialog * 1000) + 60);
    expect(dialogRoot()).not.toBeNull();
    expect(dialogRoot()?.getAttribute("data-dialog-phase")).toBe("enter");
  });

  it("无动效:关闭即卸载(无 pointer-events 过渡态)", async () => {
    installReducedMotion(true);
    view = await mount(dialog(true));
    await view.rerender(dialog(false));
    expect(dialogRoot()).toBeNull();
  });
});

describe("SlideOver 退场期间不挡点击", () => {
  it("退场中根层 pointer-events-none(遮罩与面板一并让出点击)", async () => {
    view = await mount(sheet(true));
    expect(sheetRoot()?.classList.contains("pointer-events-none")).toBe(false);
    await view.rerender(sheet(false));
    expect(sheetRoot()?.getAttribute("data-state")).toBe("closing");
    expect(sheetRoot()?.classList.contains("pointer-events-none")).toBe(true);
  });

  it("退场途中重新打开:取消退场,不卸载,回到 open 且面板不再 inert", async () => {
    view = await mount(sheet(true));
    await view.rerender(sheet(false));
    await view.rerender(sheet(true));
    expect(sheetRoot()?.getAttribute("data-state")).toBe("open");
    expect(sheetRoot()?.classList.contains("pointer-events-none")).toBe(false);
    expect(document.body.querySelector("[data-test-id='so-panel']")?.hasAttribute("inert")).toBe(false);
    await settle(Math.round(DURATION.base * 1000) + 60);
    expect(sheetRoot()?.getAttribute("data-state")).toBe("open");
  });
});

function Probe({ open, exitMs }: { open: boolean; exitMs: number | null }) {
  const presence = useExitPresence(open, exitMs);
  return <span data-test-id="probe" data-present={String(presence.present)} data-exiting={String(presence.exiting)} />;
}

describe("useExitPresence 重新打开", () => {
  it("退场计时未到点时 open 翻回 true:exiting 立即为 false,旧计时不会把它卸掉", async () => {
    view = await mount(<Probe open exitMs={50} />);
    await view.rerender(<Probe open={false} exitMs={50} />);
    const probe = () => view!.host.querySelector<HTMLElement>("[data-test-id='probe']")!;
    expect(probe().dataset.exiting).toBe("true");
    await view.rerender(<Probe open exitMs={50} />);
    expect(probe().dataset.exiting).toBe("false");
    await settle(120);
    expect(probe().dataset.present).toBe("true");
  });

  it("再次关闭重新计时并最终卸载", async () => {
    view = await mount(<Probe open exitMs={50} />);
    await view.rerender(<Probe open={false} exitMs={50} />);
    await view.rerender(<Probe open exitMs={50} />);
    await view.rerender(<Probe open={false} exitMs={50} />);
    const probe = () => view!.host.querySelector<HTMLElement>("[data-test-id='probe']")!;
    expect(probe().dataset.exiting).toBe("true");
    await settle(120);
    expect(probe().dataset.present).toBe("false");
  });
});
