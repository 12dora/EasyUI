// @vitest-environment happy-dom
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

// 测试专用:复用 enterprise 层的挂载工具(仅测试期依赖)。
import { mount, type MountedView } from "../enterprise/behavior-test-utils";

import { Stepper } from "./stepper";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
const restores: Array<() => void> = [];

/** happy-dom 不排版:给 HTMLElement 原型装上固定尺寸,模拟文字比列宽 / 窄。 */
function fakeSize(sizes: { scrollWidth: number; clientWidth: number; scrollHeight: number; clientHeight: number }) {
  for (const [key, value] of Object.entries(sizes)) {
    const original = Object.getOwnPropertyDescriptor(HTMLElement.prototype, key);
    Object.defineProperty(HTMLElement.prototype, key, { configurable: true, get: () => value });
    restores.push(() => {
      if (original) Object.defineProperty(HTMLElement.prototype, key, original);
      else delete (HTMLElement.prototype as unknown as Record<string, unknown>)[key];
    });
  }
}

function stepText(testId: string): HTMLElement {
  const node = document.body.querySelector<HTMLElement>(`[data-test-id='${testId}']`);
  if (!node) throw new Error(`缺少节点 ${testId}`);
  return node;
}

const tip = (testId: string) => document.body.querySelector(`[data-test-id='${testId}-tooltip']`);

afterEach(async () => {
  await view?.unmount();
  view = null;
  while (restores.length) restores.pop()?.();
  vi.restoreAllMocks();
});

const STEPS = [
  { key: "a", title: "填写信息" },
  { key: "b", title: "上传附件", description: "合同扫描件" },
  { key: "c", title: "提交审批" },
];

describe("Stepper", () => {
  it("derives done / current / upcoming from current", async () => {
    view = await mount(<Stepper steps={STEPS} current={1} testId="st" />);
    const states = [...view.host.querySelectorAll<HTMLElement>('[data-part="step"]')].map((s) => s.dataset.state);
    expect(states).toEqual(["done", "current", "upcoming"]);
    expect(view.host.querySelector('[aria-current="step"]')?.textContent).toContain("上传附件");
    expect(view.host.querySelector('[data-part="description"]')?.textContent).toBe("合同扫描件");
    // 3 步 = 2 段连接线,每段由相邻两步各出半段。
    expect(view.host.querySelectorAll('[data-part="connector"]').length).toBe(4);
  });

  it("已完成是中性标记:不用 evergreen;已完成之后的连接线只是略深的 hairline", async () => {
    view = await mount(<Stepper steps={STEPS} current={2} />);
    const done = view.host.querySelector<HTMLElement>('[data-state="done"] [data-part="marker"]');
    expect(done?.className).not.toContain("evergreen");
    expect(done?.className).toContain("text-ink-soft");
    expect(done?.querySelector("svg")).not.toBeNull();
    expect(view.host.querySelector<HTMLElement>('[data-state="current"] [data-part="marker"]')?.className).toContain("bg-action");
    const connectors = [...view.host.querySelectorAll<HTMLElement>('[data-part="connector"]')];
    expect(connectors.some((c) => c.className.includes("evergreen"))).toBe(false);
    expect(connectors.map((c) => c.dataset.done ?? "")).toEqual(["true", "true", "true", "true"]);
    expect(view.host.innerHTML).not.toContain("evergreen");
  });

});

describe("Stepper 横向布局", () => {
  it("横向:每步等宽,连接线是标记的兄弟且等分(flex-1),首尾外侧为等宽占位", async () => {
    const steps = [STEPS[0]!, { key: "b", title: "一个很长很长的步骤标题", description: "很长的说明文字不影响连接线" }, STEPS[2]!];
    view = await mount(<Stepper steps={steps} current={1} />);
    const items = [...view.host.querySelectorAll<HTMLElement>('[data-part="step"]')];
    for (const li of items) {
      expect(li.className).toContain("flex-1");
      expect(li.className).toContain("min-w-0");
      const rail = li.querySelector<HTMLElement>('[data-part="rail"]')!;
      const parts = [...rail.children].map((c) => (c as HTMLElement).dataset.part);
      expect(parts[1]).toBe("marker");
      expect(parts).toHaveLength(3);
      for (const half of [rail.children[0]!, rail.children[2]!]) expect(half.className).toContain("flex-1");
      // 文字在轨道之外,不参与连接线几何。
      expect(rail.querySelector('[data-part="text"]')).toBeNull();
    }
    const edge = (li: HTMLElement, i: number) => (li.querySelector('[data-part="rail"]')!.children[i] as HTMLElement).dataset.part;
    expect(edge(items[0]!, 0)).toBe("rail-pad");
    expect(edge(items[2]!, 2)).toBe("rail-pad");
    expect(edge(items[1]!, 0)).toBe("connector");
  });

});

describe("Stepper 横向文字省略", () => {
  it("横向:标题 / 说明单行省略;没被截断时不可聚焦、无原生 title", async () => {
    fakeSize({ scrollWidth: 60, clientWidth: 100, scrollHeight: 20, clientHeight: 20 });
    view = await mount(<Stepper steps={STEPS} current={1} testId="st" />);
    const title = stepText("st-step-b-title");
    expect(title.className.split(/\s+/)).toContain("truncate");
    expect(title.parentElement?.getAttribute("data-part")).toBe("title");
    expect(title.hasAttribute("tabindex")).toBe(false);
    expect(title.hasAttribute("title")).toBe(false);
    const desc = view.host.querySelector<HTMLElement>('[data-part="description"]')!;
    expect(desc.className.split(/\s+/)).toContain("truncate");
    expect(desc.hasAttribute("tabindex")).toBe(false);
    expect(view.host.querySelectorAll("[tabindex]")).toHaveLength(0);
    // 读屏状态后缀在截断文本之外。
    expect(title.textContent).toBe("上传附件");
    expect(title.parentElement?.querySelector(".sr-only")?.textContent).toBe("(当前步骤)");
  });

  it("横向被截断:共用长前缀的两步,键盘聚焦 / 触屏点按各自显示全文浮层", async () => {
    fakeSize({ scrollWidth: 300, clientWidth: 70, scrollHeight: 20, clientHeight: 20 });
    const steps = [
      { key: "a", title: "华东区域重点客户发货申请", description: "华东区域重点客户内勤一组" },
      { key: "b", title: "华东区域重点客户发货单审核", description: "华东区域重点客户内勤二组" },
    ];
    view = await mount(<Stepper steps={steps} current={1} testId="st" />);
    const a = stepText("st-step-a-title");
    const b = stepText("st-step-b-title");
    expect(a.getAttribute("tabindex")).toBe("0");
    expect(b.getAttribute("tabindex")).toBe("0");
    await act(async () => a.focus());
    expect(tip("st-step-a-title")?.getAttribute("role")).toBe("tooltip");
    expect(tip("st-step-a-title")?.textContent).toBe("华东区域重点客户发货申请");
    await act(async () => b.focus());
    expect(tip("st-step-a-title")).toBeNull();
    expect(tip("st-step-b-title")?.textContent).toBe("华东区域重点客户发货单审核");
    await act(async () => b.blur());
    expect(tip("st-step-b-title")).toBeNull();
    // 说明同样可聚焦看全文。
    const desc = stepText("st-step-b-description");
    expect(desc.getAttribute("data-part")).toBe("description");
    await act(async () => desc.focus());
    expect(tip("st-step-b-description")?.textContent).toBe("华东区域重点客户内勤二组");
    await act(async () => desc.blur());
    // 触屏:点按打开。
    await act(async () => {
      a.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerType: "touch" }));
      a.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(tip("st-step-a-title")?.textContent).toBe("华东区域重点客户发货申请");
    // 轨道几何不变。
    expect(view.host.querySelectorAll('[data-part="rail"] > [data-part="connector"]').length).toBe(2);
  });

  it("横向被截断:节点(ReactNode)标题同样有全文浮层,状态后缀不进浮层", async () => {
    fakeSize({ scrollWidth: 300, clientWidth: 70, scrollHeight: 20, clientHeight: 20 });
    const steps = [
      { key: "a", title: <span>ERP <b>销售订单</b>录入与审核</span> },
      { key: "b", title: "发货" },
    ];
    view = await mount(<Stepper steps={steps} current={0} testId="st" />);
    const a = stepText("st-step-a-title");
    expect(a.getAttribute("tabindex")).toBe("0");
    await act(async () => a.focus());
    expect(tip("st-step-a-title")?.textContent).toBe("ERP 销售订单录入与审核");
    expect(tip("st-step-a-title")?.querySelector("b")?.textContent).toBe("销售订单");
    expect(view.host.querySelector('[data-test-id="st-step-a"]')?.textContent).toContain("(当前步骤)");
  });

});

describe("Stepper 单步与纵向", () => {
  it("横向只有一步:靠起始边对齐,不居中,无轨道占位", async () => {
    view = await mount(<Stepper steps={[STEPS[0]!]} current={0} />);
    const li = view.host.querySelector<HTMLElement>('[data-part="step"]')!;
    expect(li.className).toContain("items-start");
    expect(li.className).not.toContain("items-center");
    expect(li.firstElementChild?.getAttribute("data-part")).toBe("marker");
    expect(li.querySelector('[data-part="rail"]')).toBeNull();
    expect(li.querySelector('[data-part="rail-pad"]')).toBeNull();
    const text = li.querySelector<HTMLElement>('[data-part="text"]')!;
    expect(text.className).not.toContain("text-center");
    expect(li.querySelector<HTMLElement>('[data-part="title"] > span')?.className).toContain("truncate");
  });

  it("纵向:同样的中性已完成样式,每步之间一条连接线", async () => {
    view = await mount(<Stepper steps={STEPS} current={1} orientation="vertical" />);
    expect(view.host.querySelectorAll('[data-part="connector"]').length).toBe(2);
    expect(view.host.querySelector('[data-part="rail"]')).toBeNull();
    expect(view.host.innerHTML).not.toContain("evergreen");
  });

});

describe("Stepper 纵向 / 出错 / 文案", () => {
  it("honours explicit error state and vertical orientation", async () => {
    view = await mount(<Stepper steps={[STEPS[0]!, { ...STEPS[1]!, state: "error" }]} current={1} orientation="vertical" testId="st" />);
    expect(view.host.querySelector('[data-test-id="st"]')?.getAttribute("data-orientation")).toBe("vertical");
    const err = view.host.querySelector('[data-state="error"]');
    expect(err?.textContent).toContain("出错");
    expect(err?.getAttribute("aria-current")).toBe("step");
  });

  it("numbers upcoming markers", async () => {
    view = await mount(<Stepper steps={STEPS} current={0} />);
    const markers = [...view.host.querySelectorAll('[data-part="marker"]')].map((m) => m.textContent);
    expect(markers).toEqual(["1", "2", "3"]);
  });

  it("labels 逐键覆盖,locale 切英文目录;每步带 ${testId}-step-<key>", async () => {
    view = await mount(<Stepper steps={STEPS} current={1} labels={{ current: "进行中" }} testId="st" />);
    expect(view.host.querySelector('[data-test-id="st-step-b"]')?.textContent).toContain("进行中");
    expect(view.host.querySelector('[data-test-id="st-step-a"]')?.textContent).toContain("已完成");
    await view.rerender(<Stepper steps={STEPS} current={1} locale="en" testId="st" />);
    expect(view.host.querySelector('[data-test-id="st-step-a"]')?.textContent).toContain("Completed");
    expect(view.host.querySelector('[data-test-id="st-step-c"]')?.getAttribute("data-state")).toBe("upcoming");
  });
});

describe("Stepper size", () => {
  const marker = (host: HTMLElement) => host.querySelector<HTMLElement>('[data-part="marker"]')!;

  it("缺省 md:24px 标记 + text-body 标题", async () => {
    view = await mount(<Stepper steps={STEPS} current={1} />);
    expect(view.host.querySelector('[data-part="stepper"]')?.getAttribute("data-size")).toBe("md");
    expect(marker(view.host).className).toContain("size-6");
    expect(view.host.querySelector('[data-part="title"]')?.className).toContain("text-body");
  });

  it("sm 横向:20px 标记、12px 勾 / 数字、标题 text-label 常规字重(当前步加粗)、说明 text-caption", async () => {
    view = await mount(<Stepper steps={STEPS} current={1} size="sm" testId="st" />);
    expect(view.host.querySelector('[data-part="stepper"]')?.getAttribute("data-size")).toBe("sm");
    const markers = [...view.host.querySelectorAll<HTMLElement>('[data-part="marker"]')];
    for (const m of markers) {
      expect(m.className).toContain("size-5");
      expect(m.className).not.toContain("size-6");
    }
    expect(markers[0]!.className).toContain("[&_svg]:size-3");
    expect(markers[0]!.querySelector("svg")).not.toBeNull();
    const titles = [...view.host.querySelectorAll<HTMLElement>('[data-part="title"]')];
    for (const t of titles) {
      expect(t.className).toContain("text-label");
      expect(t.className).not.toContain("text-body");
    }
    expect(titles[0]!.className).toContain("font-normal");
    expect(titles[1]!.className).toContain("font-medium");
    expect(titles[2]!.className).toContain("font-normal");
    expect(view.host.querySelector('[data-part="description"]')?.className).toContain("text-caption");
    // 连接线仍是标记的兄弟、等分:竖向居中由 rail 的 items-center 保证。
    expect(view.host.querySelector('[data-part="rail"]')?.className).toContain("items-center");
    expect(view.host.querySelectorAll('[data-part="rail"] > [data-part="connector"]').length).toBe(4);
  });

  it("sm 纵向:小标记 + 同样的字号,竖线落在标记中心(ml-2.5)", async () => {
    view = await mount(<Stepper steps={STEPS} current={1} size="sm" orientation="vertical" />);
    expect(marker(view.host).className).toContain("size-5");
    expect(view.host.querySelector('[data-part="title"]')?.className).toContain("text-label");
    expect(view.host.querySelector('[data-part="connector"]')?.className).toContain("ml-2.5");
  });

  it("md 纵向竖线仍是 ml-3", async () => {
    view = await mount(<Stepper steps={STEPS} current={1} orientation="vertical" />);
    expect(view.host.querySelector('[data-part="connector"]')?.className).toContain("ml-3");
  });
});
