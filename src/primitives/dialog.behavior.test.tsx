// @vitest-environment happy-dom
/**
 * 用户风险:手机上 Dialog 已经是贴边的整屏 sheet,卡片时代的 24px 左右留白会再吃掉 48px 宽度 ——
 * 360px 的屏上表单标签与输入框被挤到换行甚至溢出;页脚里「取消 + 长标签提交」不换行就直接被推出可视区。
 * 这两条都是纯 class 契约,回归时没有任何报错信号,所以在这里逐条钉住,同时钉住 sm+/桌面的原值没动。
 */
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ActionRow } from "./action-row";
import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { UiLocaleProvider } from "../ui-locale";
import { Dialog } from "./dialog";
import { useCompactLayout } from "./use-compact-layout";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

function classesOf(node: Element | null | undefined): string[] {
  if (!(node instanceof HTMLElement)) throw new Error("节点不存在");
  return node.className.split(/\s+/);
}

function panel(): HTMLElement {
  const node = document.body.querySelector("[role='dialog']");
  if (!(node instanceof HTMLElement)) throw new Error("对话框未打开");
  return node;
}

afterEach(async () => {
  await view?.unmount();
  view = null;
});

describe("Dialog — 手机密度", () => {
  it("正文、标题行、页脚在 < md 都收到 16px 留白,sm+ 的值不变", async () => {
    view = await mount(
      <Dialog open onClose={() => undefined} title="新建考试" labels={{ close: "关闭" }} testId="dlg" footer={<span data-test-id="foot" />}>
        <p data-test-id="body-text">正文</p>
      </Dialog>,
    );
    const frame = panel();

    const header = classesOf(frame.querySelector("[data-test-id='dlg-close']")?.parentElement);
    expect(header).toContain("max-md:px-4");
    expect(header).toContain("max-md:pt-4");
    // 底部本来就是 pb-4,不必再写一条手机侧覆盖(写了也是同值,纯噪声)。
    expect(header).not.toContain("max-md:pb-4");
    expect(header).toContain("px-[var(--ui-dialog-px,24px)]");
    expect(header).toContain("pt-5");
    expect(header).toContain("pb-4");

    const inner = frame.querySelector("[data-test-id='body-text']")?.parentElement;
    const scroller = inner?.parentElement;
    const body = classesOf(inner);
    // 滚动节点不带内边距(sticky 子节点静止时与兄弟对齐),内边距在内层包裹上;保留滚动条槽宽防止内容展开时横向抖动。
    expect(classesOf(scroller)).toContain("overflow-y-auto");
    expect((scroller as HTMLElement | null)?.style.scrollbarGutter).toBe("stable");
    expect(classesOf(scroller)).not.toContain("easy-workspace");
    expect(body).toContain("easy-workspace");
    expect(classesOf(scroller).filter((name) => /^(max-md:)?p[xy]?-/.test(name))).toEqual([]);
    expect(body).toContain("max-md:px-4");
    expect(body).toContain("max-md:py-4");
    // 正文留白随「行距」:紧凑 px 20 / py 16,宽松 24 / 20(theme.css);标题行、页脚左右同一变量,左缘对齐。
    expect(body).toContain("px-[var(--ui-dialog-px,24px)]");
    expect(body).toContain("py-[var(--ui-dialog-py,20px)]");
    expect(body).not.toContain("overflow-y-auto");

    const footer = classesOf(frame.querySelector("[data-test-id='foot']")?.parentElement);
    expect(footer).toContain("max-md:px-4");
    expect(footer).toContain("px-[var(--ui-dialog-px,24px)]");
    // 页脚上下留白与正文同一变量(随「行距」),手机收到 16px、底部让出安全区。
    expect(footer).toContain("py-[var(--ui-dialog-py,20px)]");
    expect(footer).toContain("max-md:pt-4");
    expect(footer).toContain("max-md:pb-[max(1rem,env(safe-area-inset-bottom))]");
    expect(footer).not.toContain("py-4");
    // 页脚也是工作区容器:ActionRow 的 ws-sm:flex-nowrap 才有容器可查(否则查到外层 main 的宽度)。
    expect(footer).toContain("easy-workspace");
  });

  it("整屏 sheet / sm+ 居中卡片的既有断点原样保留", async () => {
    view = await mount(
      <Dialog open onClose={() => undefined} title="新建考试" labels={{ close: "关闭" }}>
        <p>正文</p>
      </Dialog>,
    );
    const classes = classesOf(panel());
    expect(classes).toContain("rounded-none");
    expect(classes).toContain("sm:rounded-[var(--radius-dialog)]");
    expect(classes).toContain("max-h-[100dvh]");
    expect(classes).toContain("sm:max-h-[90dvh]");
  });

  it("面板用浮层阴影,标题用区块标题字号(16px,低于页面 h1 的 22px)", async () => {
    view = await mount(
      <Dialog open onClose={() => undefined} title="新建考试" labels={{ close: "关闭" }}>
        <p>正文</p>
      </Dialog>,
    );
    expect(classesOf(panel())).toContain("shadow-overlay");
    const title = panel().querySelector("h3");
    expect(classesOf(title)).toContain("text-section-title");
    expect(classesOf(title)).not.toContain("text-page-title");
  });
});

describe("ActionRow", () => {
  it("工作区窄时允许换行,工作区 ≥ ws-sm 仍是单行", async () => {
    view = await mount(
      <ActionRow>
        <button type="button" data-test-id="submit">
          保存并发布到全部班级
        </button>
      </ActionRow>,
    );
    const row = classesOf(view.host.firstElementChild);
    expect(row).toContain("flex-wrap");
    // 宽工作区:必须用 ws-sm:flex-nowrap 收回单行,否则对齐会跟着内容抖。
    expect(row).toContain("ws-sm:flex-nowrap");
    expect(row).not.toContain("max-md:flex-wrap");
    expect(row).toContain("items-center");
    expect(row).toContain("gap-2");
    expect(row).toContain("justify-end");
  });

  it("align=\"between\" 的布局类不受影响", async () => {
    view = await mount(
      <ActionRow align="between" left={<span data-test-id="left" />}>
        <button type="button" />
      </ActionRow>,
    );
    const row = classesOf(view.host.firstElementChild);
    expect(row).toContain("justify-between");
    expect(row).toContain("ws-sm:flex-nowrap");
  });
});

describe("Dialog — dismissible", () => {
  async function pressEscape() {
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
  }

  it("缺省可关闭:有 ×,Esc 与点遮罩都调用 onClose", async () => {
    const onClose = vi.fn();
    view = await mount(<Dialog open onClose={onClose} title="说明" testId="dlg">正文</Dialog>);
    expect(document.body.querySelector("[data-test-id='dlg-close']")).not.toBeNull();
    await pressEscape();
    await act(async () => document.body.querySelector<HTMLElement>("[data-test-id='dlg-overlay']")?.click());
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("dismissible={false}:不渲染 ×,Esc 与点遮罩都不关闭,遮罩不是按钮", async () => {
    const onClose = vi.fn();
    view = await mount(
      <Dialog open onClose={onClose} title="须知" dismissible={false} testId="dlg" footer={<button type="button">我知道了</button>}>
        正文
      </Dialog>,
    );
    expect(document.body.querySelector("[data-test-id='dlg-close']")).toBeNull();
    const overlay = document.body.querySelector<HTMLElement>("[data-test-id='dlg-overlay']");
    expect(overlay?.tagName).toBe("DIV");
    expect(overlay?.getAttribute("aria-hidden")).toBe("true");
    await pressEscape();
    await act(async () => overlay?.click());
    expect(onClose).not.toHaveBeenCalled();
    expect(panel()).toBeTruthy();
  });
});

describe("Dialog — 文案与 busy", () => {
  function closeButton(): HTMLButtonElement {
    const node = document.body.querySelector<HTMLButtonElement>("[data-test-id='dlg-close']");
    if (!node) throw new Error("关闭按钮不存在");
    return node;
  }

  it("缺省中文;locale 优先于 Provider;labels 逐键覆盖(关闭按钮与遮罩同名)", async () => {
    view = await mount(<Dialog open onClose={() => undefined} title="说明" testId="dlg">正文</Dialog>);
    expect(closeButton().getAttribute("aria-label")).toBe("关闭");
    await view.rerender(
      <UiLocaleProvider locale="zh-CN">
        <Dialog open onClose={() => undefined} title="Notice" locale="en" testId="dlg">
          Body
        </Dialog>
      </UiLocaleProvider>,
    );
    expect(closeButton().getAttribute("aria-label")).toBe("Close");
    await view.rerender(<Dialog open onClose={() => undefined} title="说明" labels={{ close: "收起" }} testId="dlg">正文</Dialog>);
    expect(closeButton().getAttribute("aria-label")).toBe("收起");
    expect(document.body.querySelector("[data-test-id='dlg-overlay']")?.getAttribute("aria-label")).toBe("收起");
  });

  it("busy:Esc 被接住但不关,遮罩与 × 禁用;busy 结束后 Esc 照常关闭", async () => {
    const onClose = vi.fn();
    view = await mount(<Dialog open onClose={onClose} title="提交" busy testId="dlg">正文</Dialog>);
    const event = new KeyboardEvent("keydown", { key: "Escape", cancelable: true });
    await act(async () => {
      document.dispatchEvent(event);
    });
    expect(event.defaultPrevented).toBe(true);
    expect(onClose).not.toHaveBeenCalled();
    // aria-disabled 而非原生 disabled:焦点留在 ×,点击被忽略
    const close = closeButton();
    expect(close.disabled).toBe(false);
    expect(close.getAttribute("aria-disabled")).toBe("true");
    close.focus();
    await act(async () => close.click());
    expect(onClose).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(close);
    await view.rerender(<Dialog open onClose={onClose} title="提交" testId="dlg">正文</Dialog>);
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

/** 桩出 dialog-body 的外宽 / 内容宽与按 box 选项触发的 ResizeObserver,模拟真实浏览器的 border-box / content-box 订阅语义。 */
function stubDialogBodyMetrics(initial: { panelWidth: number; gutter: number }) {
  const state = { ...initial };
  const offsetDesc = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetWidth");
  const clientDesc = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientWidth");
  const rectSpy = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect");
  const OriginalRO = globalThis.ResizeObserver;
  const widthFor = (box: ResizeObserverBoxOptions) => (box === "border-box" ? state.panelWidth : state.panelWidth - state.gutter);
  const observers = new Set<{ callback: ResizeObserverCallback; targets: Map<Element, { box: ResizeObserverBoxOptions; lastWidth: number }> }>();
  class FakeResizeObserver implements ResizeObserver {
    readonly targets = new Map<Element, { box: ResizeObserverBoxOptions; lastWidth: number }>();
    readonly callback: ResizeObserverCallback;
    constructor(callback: ResizeObserverCallback) {
      this.callback = callback;
      observers.add(this);
    }
    observe(target: Element, options?: ResizeObserverOptions) {
      const box: ResizeObserverBoxOptions = options?.box ?? "content-box";
      this.targets.set(target, { box, lastWidth: widthFor(box) });
    }
    unobserve(target: Element) {
      this.targets.delete(target);
    }
    disconnect() {
      this.targets.clear();
      observers.delete(this);
    }
  }
  Object.defineProperty(HTMLElement.prototype, "offsetWidth", {
    configurable: true,
    get(this: HTMLElement) {
      return this.getAttribute("data-part") === "dialog-body" ? state.panelWidth : 0;
    },
  });
  Object.defineProperty(HTMLElement.prototype, "clientWidth", {
    configurable: true,
    get(this: HTMLElement) {
      return this.getAttribute("data-part") === "dialog-body" ? state.panelWidth - state.gutter : 0;
    },
  });
  rectSpy.mockImplementation(function (this: HTMLElement) {
    const width = this.getAttribute("data-part") === "dialog-body" ? state.panelWidth : 0;
    return { width, height: 300, x: 0, y: 0, top: 0, left: 0, right: width, bottom: 300, toJSON: () => ({}) } as DOMRect;
  });
  globalThis.ResizeObserver = FakeResizeObserver;
  return {
    state,
    observedBoxes(target: HTMLElement): ResizeObserverBoxOptions[] {
      const boxes: ResizeObserverBoxOptions[] = [];
      for (const observer of observers) {
        const sub = observer.targets.get(target);
        if (sub) boxes.push(sub.box);
      }
      return boxes;
    },
    notify(target: HTMLElement) {
      const contentWidth = state.panelWidth - state.gutter;
      const entry = {
        target,
        contentRect: { width: contentWidth, height: 300 } as DOMRectReadOnly,
        borderBoxSize: [{ inlineSize: state.panelWidth, blockSize: 300 }],
        contentBoxSize: [{ inlineSize: contentWidth, blockSize: 300 }],
        devicePixelContentBoxSize: [{ inlineSize: contentWidth, blockSize: 300 }],
      } as unknown as ResizeObserverEntry;
      for (const observer of observers) {
        const sub = observer.targets.get(target);
        if (!sub) continue;
        const nextWidth = widthFor(sub.box);
        if (nextWidth === sub.lastWidth) continue;
        sub.lastWidth = nextWidth;
        observer.callback([entry], observer as unknown as ResizeObserver);
      }
    },
    restore() {
      globalThis.ResizeObserver = OriginalRO;
      rectSpy.mockRestore();
      if (offsetDesc) Object.defineProperty(HTMLElement.prototype, "offsetWidth", offsetDesc);
      if (clientDesc) Object.defineProperty(HTMLElement.prototype, "clientWidth", clientDesc);
    },
  };
}

function CompactProbe() {
  const compact = useCompactLayout();
  return <span data-test-id="compact-state">{String(compact)}</span>;
}

describe("Dialog — 经典滚动条槽宽补偿与页脚对齐", () => {
  it("非覆盖式滚动条(offsetWidth - clientWidth = 15)写入 --ui-body-gutter 并扣减正文末端内边距;展开内容前后宽度不变", async () => {
    const metrics = stubDialogBodyMetrics({ panelWidth: 576, gutter: 15 });
    try {
      const renderDialog = (expanded: boolean) => (
        <Dialog open onClose={() => undefined} title="详情" testId="dlg" footer={<button type="button">确定</button>}>
          <div data-test-id="content">{expanded ? "展开后长内容" : "短内容"}</div>
        </Dialog>
      );
      view = await mount(renderDialog(false));
      const scroller = panel().querySelector<HTMLElement>("[data-part='dialog-body']")!;
      const inner = panel().querySelector<HTMLElement>("[data-part='dialog-body-inner']")!;
      expect(scroller.style.scrollbarGutter).toBe("stable");
      expect(scroller.style.getPropertyValue("--ui-body-gutter")).toBe("15px");
      expect(classesOf(inner)).toEqual(
        expect.arrayContaining([
          "pe-[max(0px,calc(var(--ui-dialog-px,24px)-var(--ui-body-gutter,0px)))]",
          "max-md:pe-[max(0px,calc(1rem-var(--ui-body-gutter,0px)))]",
        ]),
      );
      // 展开正文后槽宽与补偿值保持不变(不抖动);切窄面板同样按 15px 补偿。
      await view.rerender(renderDialog(true));
      expect(scroller.style.getPropertyValue("--ui-body-gutter")).toBe("15px");
      metrics.state.panelWidth = 360;
      await view.unmount();
      view = await mount(renderDialog(false));
      expect(panel().querySelector<HTMLElement>("[data-part='dialog-body']")?.style.getPropertyValue("--ui-body-gutter")).toBe("15px");
    } finally {
      metrics.restore();
    }
  });

  it("面板等宽时槽宽 10 → 0 → 10 随滚动节点内容宽度重算,紧凑阈值仍按外宽判断", async () => {
    const metrics = stubDialogBodyMetrics({ panelWidth: 480, gutter: 10 });
    try {
      view = await mount(
        <Dialog open onClose={() => undefined} title="详情" testId="dlg" size="sm">
          <CompactProbe />
        </Dialog>,
      );
      const scroller = panel().querySelector<HTMLElement>("[data-part='dialog-body']")!;
      const compactProbe = () => panel().querySelector<HTMLElement>("[data-test-id='compact-state']")?.textContent;
      // 外宽 480(= 30rem)不紧凑,即便 clientWidth = 470 < 480;槽宽 10px 写入变量。
      expect(scroller.style.getPropertyValue("--ui-body-gutter")).toBe("10px");
      expect(compactProbe()).toBe("false");

      // 等宽下切换为覆盖式 / scrollbar-width: none(槽宽 10 → 0):变量清掉,紧凑判定仍按外宽为 false。
      metrics.state.gutter = 0;
      await act(async () => metrics.notify(scroller));
      expect(scroller.style.getPropertyValue("--ui-body-gutter")).toBe("");
      expect(compactProbe()).toBe("false");

      // 等宽下切回经典滚动条(槽宽 0 → 10):变量恢复为 10px,紧凑判定仍为 false。
      metrics.state.gutter = 10;
      await act(async () => metrics.notify(scroller));
      expect(scroller.style.getPropertyValue("--ui-body-gutter")).toBe("10px");
      expect(compactProbe()).toBe("false");

      // 外宽缩到 446(< 30rem)且槽宽再切 10 → 0 → 10:紧凑为 true,变量随槽宽同步更新。
      metrics.state.panelWidth = 446;
      await act(async () => metrics.notify(scroller));
      expect(compactProbe()).toBe("true");
      expect(scroller.style.getPropertyValue("--ui-body-gutter")).toBe("10px");

      metrics.state.gutter = 0;
      await act(async () => metrics.notify(scroller));
      expect(scroller.style.getPropertyValue("--ui-body-gutter")).toBe("");
      expect(compactProbe()).toBe("true");

      metrics.state.gutter = 10;
      await act(async () => metrics.notify(scroller));
      expect(scroller.style.getPropertyValue("--ui-body-gutter")).toBe("10px");
      expect(compactProbe()).toBe("true");
    } finally {
      metrics.restore();
    }
  });

  it("内容宽不变、外宽与槽宽同帧等量变化(485/475 ↔ 475/475)双向切换时,槽宽与紧凑状态同时重算", async () => {
    const metrics = stubDialogBodyMetrics({ panelWidth: 485, gutter: 10 });
    try {
      view = await mount(
        <Dialog open onClose={() => undefined} title="详情" testId="dlg" size="lg">
          <CompactProbe />
        </Dialog>,
      );
      const scroller = panel().querySelector<HTMLElement>("[data-part='dialog-body']")!;
      const compactProbe = () => panel().querySelector<HTMLElement>("[data-test-id='compact-state']")?.textContent;
      expect(metrics.observedBoxes(scroller).sort()).toEqual(["border-box", "content-box"]);
      expect(scroller.style.getPropertyValue("--ui-body-gutter")).toBe("10px");
      expect(compactProbe()).toBe("false");

      // 同帧外宽 485 → 475 且取消滚动条槽(10 → 0):内容宽保持 475,仅 border-box 观察器触发。
      metrics.state.panelWidth = 475;
      metrics.state.gutter = 0;
      await act(async () => metrics.notify(scroller));
      expect(scroller.style.getPropertyValue("--ui-body-gutter")).toBe("");
      expect(compactProbe()).toBe("true");

      // 反向切回 485/475(槽宽 0 → 10):内容宽仍为 475,仅 border-box 观察器触发。
      metrics.state.panelWidth = 485;
      metrics.state.gutter = 10;
      await act(async () => metrics.notify(scroller));
      expect(scroller.style.getPropertyValue("--ui-body-gutter")).toBe("10px");
      expect(compactProbe()).toBe("false");
    } finally {
      metrics.restore();
    }
  });
});
