// @vitest-environment happy-dom
/**
 * 用户风险:逐条浏览时导航条随记录名 / 计数长短变宽变窄、按钮跟着挪位,连续点「下一条」要追着按钮走;
 * 悬浮条压在模态层或吸底保存栏上、挡住表单(尤其滚到底、底栏脱离吸附停在更高处时压住「取消 / 保存」);收起后找不回来、换条记录又弹出来;键盘 ← / → 在输入框里翻了记录、在弹层里抢了方向键。
 * RecordNavigator 要保证:主组(按钮 + 计数 + 位置)在前、按钮永远最左且换记录时是同一批节点,副组(记录名 + 队列名 + 动作 + 返回)整组在后;
 * 计数 / 位置按总数位数占位(翻到 10、100 不变宽),行数由排版判定写到根节点(真实几何见陈列站 record-navigator-alignment.spec.ts);
 * 悬浮时挂在 body 下、按几何让开每个横向相交的底部障碍物;可收起停靠到右边缘,状态跨记录保持;没有上 / 下一条时按钮置灰但仍可聚焦,不拦截对应方向键;
 * 键盘只在方向键没有别的含义时响应。
 */
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, flush, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { UiLocaleProvider } from "../ui-locale";
import {
  RECORD_NAVIGATOR_COMPACT_WIDTH_CLASS,
  RECORD_NAVIGATOR_WIDTH_CLASS,
  RecordNavigator,
  RecordNavigatorPosition,
  recordNavigatorCounterReserve,
  type RecordNavigatorProps,
} from "./record-navigator";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.querySelectorAll("[data-extra]").forEach((node) => node.remove());
  window.localStorage.clear();
});

const BASE: RecordNavigatorProps = {
  counter: "47 / 412",
  position: "第 3 页第 7 个",
  label: "待办",
  caption: "某某合同",
  onPrev: () => undefined,
  onNext: () => undefined,
  onReturn: () => undefined,
  testId: "nav",
};

async function press(key: string, init: KeyboardEventInit = {}, target: EventTarget = document.body): Promise<KeyboardEvent> {
  const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init });
  await act(async () => {
    target.dispatchEvent(event);
  });
  return event;
}

function mainLine(root: HTMLElement): HTMLElement {
  return root.querySelector<HTMLElement>("[data-part='record-navigator-main']")!;
}

function secondaryGroup(root: HTMLElement): HTMLElement | null {
  return root.querySelector<HTMLElement>("[data-part='record-navigator-detail']");
}

describe("结构:主组 + 副组", () => {
  it("主组最左是按钮组,再是计数与位置;副组是记录名、队列名与返回", async () => {
    view = await mount(<RecordNavigator {...BASE} placement="inline" />);
    const root = byTestId(view.host, "nav");
    const surface = root.querySelector("[data-part='record-navigator-surface']")!;
    expect(surface.firstElementChild).toBe(mainLine(root));
    const buttons = mainLine(root).firstElementChild!;
    expect(buttons.getAttribute("data-part")).toBe("record-navigator-buttons");
    expect(Array.from(buttons.children).map((node) => node.textContent)).toEqual(["上一条", "下一条"]);
    expect(byTestId(root, "nav-counter").textContent).toBe("47 / 412");
    expect(byTestId(root, "nav-position").textContent).toBe("第 3 页第 7 个");
    const detail = secondaryGroup(root)!;
    expect(surface.children[1]).toBe(detail);
    expect(Array.from(detail.querySelectorAll("[data-test-id]")).map((node) => node.getAttribute("data-test-id"))).toEqual(["nav-caption", "nav-label", "nav-return"]);
    expect(byTestId(detail, "nav-label").textContent).toBe("待办");
    expect(byTestId(detail, "nav-return").textContent).toBe("返回列表");
    expect(root.tagName).toBe("NAV");
    expect(root.getAttribute("aria-label")).toBe("逐条浏览");
    expect(root.getAttribute("data-layout")).toBe("auto");
    // 没有布局的环境量出 0 → 一行、不收项。
    expect(root.getAttribute("data-fit")).toBe("single");
  });

  it("换记录(计数 / 位置 / 记录名变长变短)时根节点的类与内联样式不变,按钮仍是同一批节点", async () => {
    view = await mount(<RecordNavigator {...BASE} />);
    const root = byTestId(document.body, "nav");
    const classBefore = root.className;
    const styleBefore = root.getAttribute("style");
    const prevButton = byTestId(root, "nav-prev");
    const nextButton = byTestId(root, "nav-next");
    expect(classBefore).toContain(RECORD_NAVIGATOR_WIDTH_CLASS);
    await view.rerender(<RecordNavigator {...BASE} counter="48 / 412" position="第 3 页第 8 个" caption={"很长很长的记录名称".repeat(12)} />);
    expect(byTestId(document.body, "nav")).toBe(root);
    expect(root.className).toBe(classBefore);
    expect(root.getAttribute("style")).toBe(styleBefore);
    expect(byTestId(root, "nav-prev")).toBe(prevButton);
    expect(byTestId(root, "nav-next")).toBe(nextButton);
    expect(mainLine(root).firstElementChild?.contains(prevButton)).toBe(true);
    // 长记录名只在自己的定宽槽里截断,并带全文 title。
    const caption = byTestId(root, "nav-caption");
    expect(caption.className).toContain("truncate");
    expect(caption.className.split(" ")).toContain("w-48");
    expect(caption.getAttribute("title")).toBe("很长很长的记录名称".repeat(12));
  });

  it("悬浮:挂到 body 下、固定定位、层级低于模态层,工作区里不留内容;inline:原位渲染", async () => {
    view = await mount(<RecordNavigator {...BASE} />);
    const root = byTestId(document.body, "nav");
    expect(view.host.contains(root)).toBe(false);
    expect(root.parentElement).toBe(document.body);
    expect(root.getAttribute("data-placement")).toBe("fixed");
    expect(root.className).toMatch(/\bfixed\b/);
    expect(root.className).toContain("z-40");
    expect(root.className).toContain("var(--easy-float-nav,0px)");
    await view.rerender(<RecordNavigator {...BASE} placement="inline" />);
    const inline = byTestId(view.host, "nav");
    expect(inline.getAttribute("data-placement")).toBe("inline");
    expect(inline.className).not.toMatch(/\bfixed\b/);
  });

  it("没有记录名 / 队列名 / 动作 / 返回时不画副组;非字符串记录名不带 title;标准档有副组就占记录名槽", async () => {
    view = await mount(<RecordNavigator counter="1 / 3" placement="inline" testId="nav" />);
    expect(secondaryGroup(view.host)).toBeNull();
    await view.rerender(<RecordNavigator counter="1 / 3" caption={<b>节点</b>} placement="inline" testId="nav" />);
    expect(byTestId(view.host, "nav-caption").hasAttribute("title")).toBe(false);
    await view.rerender(<RecordNavigator counter="1 / 3" onReturn={() => undefined} placement="inline" testId="nav" />);
    expect(byTestId(view.host, "nav-caption").textContent).toBe("");
  });

  it("actions 槽在返回按钮之前", async () => {
    view = await mount(<RecordNavigator {...BASE} placement="inline" actions={<button data-test-id="locate">定位</button>} />);
    const order = Array.from(secondaryGroup(view.host)!.querySelectorAll("[data-test-id]")).map((node) => node.getAttribute("data-test-id"));
    expect(order).toEqual(["nav-caption", "nav-label", "locate", "nav-return"]);
  });

  it("layout=stacked:量之前就按两行渲染(服务端也对);single / auto 由排版判定写 data-fit", async () => {
    view = await mount(<RecordNavigator {...BASE} placement="inline" layout="stacked" />);
    const root = byTestId(view.host, "nav");
    expect(root.getAttribute("data-layout")).toBe("stacked");
    expect(root.getAttribute("data-fit")).toBe("stacked");
    const surface = root.querySelector<HTMLElement>("[data-part='record-navigator-surface']")!;
    expect(surface.className).toContain("group-data-[layout=stacked]/recnav:flex-wrap");
    expect(secondaryGroup(root)!.className).toContain("group-data-[layout=stacked]/recnav:basis-full");
    await view.rerender(<RecordNavigator {...BASE} placement="inline" layout="single" />);
    expect(root.getAttribute("data-fit")).toBe("single");
  });
});

describe("占位:翻到 10、100 不变宽", () => {
  it("计数按最长数字段占位(不可见、读屏忽略),实际计数单独一格叠在上面", async () => {
    view = await mount(<RecordNavigator counter="9 / 412" placement="inline" testId="nav" />);
    const cell = view.host.querySelector<HTMLElement>("[data-part='record-navigator-counter-cell']")!;
    const ghost = cell.querySelector<HTMLElement>("[data-part='record-navigator-reserve']")!;
    expect(ghost.textContent).toBe("999 / 999");
    expect(ghost.getAttribute("aria-hidden")).toBe("true");
    expect(ghost.className).toContain("invisible");
    expect(cell.className).toContain("tabular-nums");
    expect(byTestId(view.host, "nav-counter").textContent).toBe("9 / 412");
    await view.rerender(<RecordNavigator counter={<b>9</b>} counterReserve="99 / 99" placement="inline" testId="nav" />);
    expect(view.host.querySelector("[data-part='record-navigator-reserve']")?.textContent).toBe("99 / 99");
    await view.rerender(<RecordNavigator counter={<b>9</b>} placement="inline" testId="nav" />);
    expect(view.host.querySelector("[data-part='record-navigator-reserve']")).toBeNull();
  });

  it("位置:字符串每段数字至少 2 位;结构化位置取各段 reserve,占位不带测试 id、不混进实际位置", async () => {
    view = await mount(<RecordNavigator counter="1 / 9" position="第 3 页第 7 个" placement="inline" testId="nav" />);
    const ghostOf = () => view!.host.querySelector("[data-part='record-navigator-position-cell'] > [data-part='record-navigator-reserve']")!;
    expect(ghostOf().textContent).toBe("第 99 页第 99 个");
    const segments = [
      { prefix: "第", value: 3, suffix: "页", reserve: 125 },
      { prefix: "第", value: 7, suffix: "条" },
    ];
    await view.rerender(<RecordNavigator counter="1 / 9" position={<RecordNavigatorPosition segments={segments} />} placement="inline" testId="nav" />);
    expect(ghostOf().textContent).toBe("第125页·第99条");
    expect(ghostOf().querySelector("[data-test-id]")).toBeNull();
    const position = byTestId(view.host, "nav-position");
    expect(Array.from(position.querySelectorAll("[data-part='record-navigator-segment']")).map((node) => node.textContent)).toEqual(["第3页", "第7条"]);
    // 位置收进读屏文字时,计数悬停可见全文。
    expect(view.host.querySelector("[data-part='record-navigator-counter-cell']")?.getAttribute("title")).toBe("第 3 页 · 第 7 条");
    expect(view.host.querySelector("[data-part='record-navigator-position-cell']")?.className).toContain("group-data-[drop-position]/recnav:sr-only");
  });

  it("recordNavigatorCounterReserve:各段按最长位数换成 9;没有数字原样", () => {
    expect(recordNavigatorCounterReserve("47 / 412")).toBe("999 / 999");
    expect(recordNavigatorCounterReserve("1 / 1200")).toBe("9999 / 9999");
    expect(recordNavigatorCounterReserve("—")).toBe("—");
  });
});

describe("紧凑档与结构化位置", () => {
  it("compact:宽度随内容、上限更窄(悬浮与原位都是),换内容类与样式不变;缺省仍是标准档", async () => {
    view = await mount(<RecordNavigator counter="1 / 3" size="compact" testId="nav" />);
    const root = byTestId(document.body, "nav");
    expect(root.getAttribute("data-size")).toBe("compact");
    expect(root.className).toContain(RECORD_NAVIGATOR_COMPACT_WIDTH_CLASS);
    expect(root.className).not.toContain(RECORD_NAVIGATOR_WIDTH_CLASS);
    const classBefore = root.className;
    await view.rerender(<RecordNavigator counter="2 / 3" position="第 1 页 · 第 2 条" size="compact" testId="nav" />);
    expect(byTestId(document.body, "nav").className).toBe(classBefore);
    await view.rerender(<RecordNavigator counter="1 / 3" size="compact" placement="inline" testId="nav" />);
    expect(byTestId(view.host, "nav").className).toContain("max-w-[min(32rem,100%)]");
    await view.rerender(<RecordNavigator counter="1 / 3" placement="inline" testId="nav" />);
    const standard = byTestId(view.host, "nav");
    expect(standard.getAttribute("data-size")).toBe("standard");
    expect(standard.className).toContain("max-w-[min(40rem,100%)]");
    expect(standard.className.split(" ")).toContain("w-max");
  });

  it("compact:按钮仍是主组最左;没有记录名时不占记录名槽,给了记录名才画(8rem)", async () => {
    view = await mount(<RecordNavigator counter="1 / 3" size="compact" placement="inline" onPrev={() => undefined} onNext={() => undefined} onReturn={() => undefined} testId="nav" />);
    const root = byTestId(view.host, "nav");
    expect(mainLine(root).firstElementChild?.getAttribute("data-part")).toBe("record-navigator-buttons");
    expect(root.querySelector("[data-part='record-navigator-caption']")).toBeNull();
    await view.rerender(<RecordNavigator counter="1 / 3" size="compact" placement="inline" caption="某某合同" testId="nav" />);
    expect(byTestId(view.host, "nav-caption").className.split(" ")).toContain("w-32");
  });

  it("RecordNavigatorPosition:数字与词分开渲染,段间一个间隔点(读屏忽略),放在 status 里", async () => {
    const segments = [
      { prefix: "第", value: 1, suffix: "页" },
      { prefix: "第", value: 4, suffix: "条" },
    ];
    view = await mount(<RecordNavigator counter="4 / 120" position={<RecordNavigatorPosition segments={segments} />} placement="inline" testId="nav" />);
    const position = byTestId(view.host, "nav-position");
    expect(position.closest("[role='status']")).not.toBeNull();
    const parts = Array.from(position.querySelectorAll("[data-part='record-navigator-segment']"));
    expect(parts.map((node) => node.textContent)).toEqual(["第1页", "第4条"]);
    const values = parts.map((node) => node.children[1]);
    expect(values.map((node) => node.textContent)).toEqual(["1", "4"]);
    expect(values.every((node) => node.className.includes("tabular-nums") && node.className.includes("font-medium") && node.className.includes("text-ink"))).toBe(true);
    expect(parts[0].children[0].className).toContain("text-ink-soft");
    const dividers = position.querySelectorAll("[data-part='record-navigator-divider']");
    expect(dividers).toHaveLength(1);
    expect(dividers[0].textContent).toBe("·");
    expect(dividers[0].getAttribute("aria-hidden")).toBe("true");
  });

  it("RecordNavigatorPosition:没有前后词的段只渲染数字;单段不画间隔点", async () => {
    view = await mount(<RecordNavigator counter="1 / 9" position={<RecordNavigatorPosition segments={[{ value: "#4" }]} />} placement="inline" testId="nav" />);
    const position = byTestId(view.host, "nav-position");
    expect(position.textContent).toBe("#4");
    expect(position.querySelector("[data-part='record-navigator-divider']")).toBeNull();
    expect(position.querySelector("[data-part='record-navigator-segment']")?.children).toHaveLength(1);
  });
});

describe("按钮与文案", () => {
  it("点上一条 / 下一条 / 返回调用对应处理函数", async () => {
    const onPrev = vi.fn();
    const onNext = vi.fn();
    const onReturn = vi.fn();
    view = await mount(<RecordNavigator {...BASE} onPrev={onPrev} onNext={onNext} onReturn={onReturn} placement="inline" />);
    await click(byTestId(view.host, "nav-prev"));
    await click(byTestId(view.host, "nav-next"));
    await click(byTestId(view.host, "nav-return"));
    expect([onPrev.mock.calls.length, onNext.mock.calls.length, onReturn.mock.calls.length]).toEqual([1, 1, 1]);
  });

  it("没有上一条 / 下一条:按钮置灰(aria-disabled,不用原生 disabled,焦点不丢),点击不触发", async () => {
    const onNext = vi.fn();
    view = await mount(<RecordNavigator {...BASE} onPrev={undefined} onNext={onNext} nextDisabled placement="inline" />);
    const prev = byTestId(view.host, "nav-prev");
    const next = byTestId(view.host, "nav-next");
    for (const button of [prev, next]) {
      expect(button.getAttribute("aria-disabled")).toBe("true");
      expect(button.hasAttribute("disabled")).toBe(false);
    }
    await click(next);
    expect(onNext).not.toHaveBeenCalled();
  });

  it("labels 逐键覆盖;英文语言取英文默认", async () => {
    view = await mount(<RecordNavigator {...BASE} placement="inline" labels={{ back: "返回待办" }} />);
    expect(byTestId(view.host, "nav-return").textContent).toBe("返回待办");
    expect(byTestId(view.host, "nav-prev").textContent).toBe("上一条");
    await view.rerender(
      <UiLocaleProvider locale="en">
        <RecordNavigator {...BASE} placement="inline" />
      </UiLocaleProvider>,
    );
    expect(byTestId(view.host, "nav-prev").textContent).toBe("Previous");
    expect(byTestId(view.host, "nav-return").textContent).toBe("Back to list");
  });

  it("计数与位置在 status 区域里;键盘开着时按钮声明 aria-keyshortcuts", async () => {
    view = await mount(<RecordNavigator {...BASE} placement="inline" />);
    const status = view.host.querySelector("[role='status']")!;
    expect(status.contains(byTestId(view.host, "nav-counter"))).toBe(true);
    expect(byTestId(view.host, "nav-prev").getAttribute("aria-keyshortcuts")).toBe("ArrowLeft");
    expect(byTestId(view.host, "nav-next").getAttribute("aria-keyshortcuts")).toBe("ArrowRight");
    await view.rerender(<RecordNavigator {...BASE} placement="inline" keyboard={false} />);
    expect(byTestId(view.host, "nav-prev").hasAttribute("aria-keyshortcuts")).toBe(false);
  });
});

describe("键盘", () => {
  it("← / → 调上一条 / 下一条并拦下默认行为", async () => {
    const onPrev = vi.fn();
    const onNext = vi.fn();
    view = await mount(<RecordNavigator {...BASE} onPrev={onPrev} onNext={onNext} />);
    const left = await press("ArrowLeft");
    const right = await press("ArrowRight");
    expect([onPrev.mock.calls.length, onNext.mock.calls.length]).toEqual([1, 1]);
    expect([left.defaultPrevented, right.defaultPrevented]).toEqual([true, true]);
  });

  it("keyboard={false} 不监听;卸载后不再响应", async () => {
    const onNext = vi.fn();
    view = await mount(<RecordNavigator {...BASE} onNext={onNext} keyboard={false} />);
    await press("ArrowRight");
    expect(onNext).not.toHaveBeenCalled();
    await view.rerender(<RecordNavigator {...BASE} onNext={onNext} />);
    await view.unmount();
    await press("ArrowRight");
    expect(onNext).not.toHaveBeenCalled();
  });

  it("没有该方向的记录时不调用、也不拦截按键", async () => {
    const onNext = vi.fn();
    view = await mount(<RecordNavigator {...BASE} onPrev={undefined} onNext={onNext} nextDisabled />);
    const left = await press("ArrowLeft");
    const right = await press("ArrowRight");
    expect(onNext).not.toHaveBeenCalled();
    expect([left.defaultPrevented, right.defaultPrevented]).toEqual([false, false]);
  });

  it("带修饰键、焦点在输入框 / 可编辑区 / 方向键部件里时不响应", async () => {
    const onNext = vi.fn();
    view = await mount(
      <>
        <RecordNavigator {...BASE} onNext={onNext} />
        <input data-test-id="field" />
        <textarea data-test-id="area" />
        <div contentEditable suppressContentEditableWarning data-test-id="editable" />
        <div role="tablist" data-test-id="tabs">
          <button role="tab" data-test-id="tab">页签</button>
        </div>
      </>,
    );
    for (const modifier of ["ctrlKey", "metaKey", "altKey", "shiftKey"] as const) await press("ArrowRight", { [modifier]: true });
    for (const id of ["field", "area", "editable", "tab"]) await press("ArrowRight", {}, byTestId(view.host, id));
    expect(onNext).not.toHaveBeenCalled();
    await press("ArrowRight");
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it("模态层显示 / 弹层展开时不响应,关掉后恢复", async () => {
    const onNext = vi.fn();
    view = await mount(<RecordNavigator {...BASE} onNext={onNext} />);
    const modal = document.createElement("div");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("data-extra", "modal");
    document.body.appendChild(modal);
    await press("ArrowRight");
    modal.remove();
    const trigger = document.createElement("button");
    trigger.setAttribute("aria-haspopup", "menu");
    trigger.setAttribute("aria-expanded", "true");
    trigger.setAttribute("data-extra", "trigger");
    document.body.appendChild(trigger);
    await press("ArrowRight");
    expect(onNext).not.toHaveBeenCalled();
    trigger.remove();
    await press("ArrowRight");
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it("披露按钮(无弹层)展开着不影响键盘", async () => {
    const onNext = vi.fn();
    view = await mount(
      <>
        <RecordNavigator {...BASE} onNext={onNext} />
        <button type="button" aria-expanded="true">
          折叠区
        </button>
      </>,
    );
    await press("ArrowRight");
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it("输入法组字中的按键不响应", async () => {
    const onNext = vi.fn();
    view = await mount(<RecordNavigator {...BASE} onNext={onNext} />);
    await press("ArrowRight", { isComposing: true });
    expect(onNext).not.toHaveBeenCalled();
  });
});
