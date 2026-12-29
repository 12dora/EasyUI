// @vitest-environment happy-dom
/**
 * 用户风险:分段切换当作页签用时,读屏需要 tablist/tab 语义并与面板 id 配对,键盘要能用方向键切换;
 * 不当页签用的老宿主则必须保持原来的 group + aria-pressed 标记不变。
 */
import { act, useState, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { SegmentedToggle, type SegmentedToggleOption } from "./segmented-toggle";
import { TabSwitch, TabSwitchPanel } from "./tab-switch";
import { tabPanelId, tabTriggerId } from "./tabs";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

async function render(node: ReactNode): Promise<HTMLDivElement> {
  view = await mount(node);
  return view.host;
}

type Key = "day" | "week" | "month";
const OPTIONS: SegmentedToggleOption<Key>[] = [
  { value: "day", label: "日" },
  { value: "week", label: "周" },
  { value: "month", label: "月" },
];

function buttons(host: ParentNode): HTMLButtonElement[] {
  return Array.from(host.querySelectorAll("button"));
}

function nth(host: ParentNode, index: number): HTMLButtonElement {
  const button = buttons(host)[index];
  if (!button) throw new Error(`Missing button #${index}`);
  return button;
}

async function press(element: Element, key: string): Promise<void> {
  await act(async () => {
    element.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
  });
}

describe("SegmentedToggle 缺省(group)", () => {
  it("选中项 = 浅底轨道上的白色滑块 + 墨色加粗字,不铺 action 实色", async () => {
    const host = await render(<SegmentedToggle value="week" options={OPTIONS} onChange={() => undefined} aria-label="统计周期" testId="seg" />);
    const active = nth(host, 1).className.split(/\s+/);
    expect(active).toEqual(expect.arrayContaining(["text-ink", "font-semibold", "relative", "z-[1]"]));
    expect(active.some((cls) => cls.includes("action"))).toBe(false);
    // 白底与投影平时在唯一的滑块上(选项叠在它上面);happy-dom 不排版、滑块量不到位置,
    // 这时由选中项自己画(与服务端渲染、水合前同一条路径),滑块就位后的交接见 segmented-toggle.thumb.behavior.test。
    const thumb = byTestId(host, "seg-indicator").className.split(/\s+/);
    expect(thumb).toEqual(expect.arrayContaining(["bg-paper", "rounded-[calc(var(--radius-control)-2px)]", "pointer-events-none", "absolute"]));
    expect(thumb.some((cls) => cls.startsWith("shadow-"))).toBe(true);
    expect(thumb.some((cls) => cls.includes("action"))).toBe(false);
    expect(byTestId(host, "seg-indicator").style.opacity).toBe("0");
    expect(active).toContain("bg-paper");
    expect(active.some((cls) => cls.startsWith("shadow-"))).toBe(true);
    expect(nth(host, 0).className).not.toContain("bg-paper ");
    expect(nth(host, 1).closest("[data-part='segmented-track']")?.className).toContain("bg-paper-subtle");
  });

  it("保持 role=group + aria-pressed,无 tab 属性", async () => {
    const onChange = vi.fn();
    const host = await render(<SegmentedToggle value="week" options={OPTIONS} onChange={onChange} aria-label="统计周期" testId="seg" />);
    const group = byTestId(host, "seg");
    expect(group.getAttribute("role")).toBe("group");
    expect(group.getAttribute("aria-label")).toBe("统计周期");
    const day = nth(host, 0);
    expect(nth(host, 1).getAttribute("aria-pressed")).toBe("true");
    expect(day.getAttribute("aria-pressed")).toBe("false");
    for (const button of buttons(host)) {
      expect(button.hasAttribute("role")).toBe(false);
      expect(button.hasAttribute("id")).toBe(false);
      expect(button.hasAttribute("tabindex")).toBe(false);
    }
    await click(day);
    expect(onChange).toHaveBeenCalledWith("day");
  });
});

function Controlled({ initial = "day" as Key, options = OPTIONS }: { initial?: Key; options?: SegmentedToggleOption<Key>[] }) {
  const [value, setValue] = useState<Key>(initial);
  return (
    <>
      <SegmentedToggle idBase="period" value={value} options={options} onChange={setValue} aria-label="统计周期" testId="seg" />
      <TabSwitch idBase="period" activeKey={value} order={["day", "week", "month"]}>
        <TabSwitchPanel tab="day" testId="panel-day">日数据</TabSwitchPanel>
        <TabSwitchPanel tab="week" testId="panel-week">周数据</TabSwitchPanel>
        <TabSwitchPanel tab="month" testId="panel-month">月数据</TabSwitchPanel>
      </TabSwitch>
    </>
  );
}

describe("SegmentedToggle idBase(tablist)", () => {
  it("渲染 tablist/tab,id 与 aria-controls 与面板配对", async () => {
    const host = await render(<Controlled initial="week" />);
    const list = byTestId(host, "seg");
    expect(list.getAttribute("role")).toBe("tablist");
    const day = nth(host, 0);
    const week = nth(host, 1);
    expect(week.getAttribute("role")).toBe("tab");
    expect(week.id).toBe(tabTriggerId("period", "week"));
    expect(week.getAttribute("aria-selected")).toBe("true");
    expect(week.getAttribute("aria-controls")).toBe(tabPanelId("period", "week"));
    expect(week.hasAttribute("aria-pressed")).toBe(false);
    expect(week.tabIndex).toBe(0);
    expect(day.getAttribute("aria-selected")).toBe("false");
    expect(day.tabIndex).toBe(-1);
    const panel = byTestId(host, "panel-week");
    expect(panel.id).toBe(week.getAttribute("aria-controls"));
    expect(panel.getAttribute("aria-labelledby")).toBe(week.id);
  });

  it("方向键 / Home / End 切换并移动焦点(循环)", async () => {
    const host = await render(<Controlled />);
    const list = byTestId(host, "seg");
    const selected = () => buttons(host).find((button) => button.getAttribute("aria-selected") === "true");
    await press(list, "ArrowRight");
    expect(selected()?.textContent).toBe("周");
    expect(document.activeElement).toBe(selected());
    await press(list, "End");
    expect(selected()?.textContent).toBe("月");
    await press(list, "ArrowRight");
    expect(selected()?.textContent).toBe("日");
    await press(list, "ArrowLeft");
    expect(selected()?.textContent).toBe("月");
    await press(list, "Home");
    expect(selected()?.textContent).toBe("日");
    expect(document.activeElement).toBe(selected());
  });

  it("键盘跳过禁用项", async () => {
    const options: SegmentedToggleOption<Key>[] = [OPTIONS[0] as SegmentedToggleOption<Key>, { value: "week", label: "周", disabled: true }, OPTIONS[2] as SegmentedToggleOption<Key>];
    const host = await render(<Controlled options={options} />);
    await press(byTestId(host, "seg"), "ArrowRight");
    expect(buttons(host).find((button) => button.getAttribute("aria-selected") === "true")?.textContent).toBe("月");
  });

  it("value 不在选项中时第一个选项保留 tab stop", async () => {
    const host = await render(<SegmentedToggle idBase="x" value={"year" as Key} options={OPTIONS} onChange={() => undefined} aria-label="周期" />);
    expect(buttons(host).map((button) => button.tabIndex)).toEqual([0, -1, -1]);
  });

  it("当前值禁用或越界时 tab stop 落到第一个可用项", async () => {
    const options: SegmentedToggleOption<Key>[] = [{ value: "day", label: "日", disabled: true }, { value: "week", label: "周" }, { value: "month", label: "月" }];
    const host = await render(<SegmentedToggle idBase="y" value={"year" as Key} options={options} onChange={() => undefined} aria-label="周期" />);
    expect(buttons(host).map((button) => button.tabIndex)).toEqual([-1, 0, -1]);
  });
});

describe("SegmentedToggle 尺寸 / testId / 计数", () => {
  it("缺省 sm(轨道 h-6),size 切换轨道高度与字号;圆角走 --radius-control", async () => {
    const host = await render(
      <>
        <SegmentedToggle value="day" options={OPTIONS} onChange={() => undefined} aria-label="默认" testId="sm" />
        <SegmentedToggle value="day" options={OPTIONS} onChange={() => undefined} aria-label="中" testId="md" size="md" />
      </>,
    );
    const track = (id: string) => byTestId(host, id).querySelector("[data-part='segmented-track']");
    expect(byTestId(host, "sm").dataset.size).toBe("sm");
    expect(track("sm")?.getAttribute("class")).toContain("h-6");
    expect(track("sm")?.getAttribute("class")).toContain("rounded-[var(--radius-control)]");
    expect(track("md")?.getAttribute("class")).toContain("h-8");
    expect(byTestId(host, "md").querySelector("button")?.getAttribute("class")).toContain("text-body");
  });

  it("testId 落在根节点;className 追加到根节点", async () => {
    const host = await render(
      <SegmentedToggle value="day" options={OPTIONS} onChange={() => undefined} aria-label="周期" testId="new" className="ml-auto" />,
    );
    const root = byTestId(host, "new");
    expect(root.getAttribute("class")).toContain("ml-auto");
  });

  it("count 渲染为等宽数字,不进 aria-pressed 判定", async () => {
    const options: SegmentedToggleOption<Key>[] = [{ value: "day", label: "日", count: 12 }, { value: "week", label: "周" }];
    const host = await render(<SegmentedToggle value="day" options={options} onChange={() => undefined} aria-label="周期" testId="seg" />);
    const count = byTestId(host, "seg").querySelector("[data-part='segmented-count']");
    expect(count?.textContent).toBe("12");
    expect(count?.getAttribute("class")).toContain("tabular-nums");
    expect(nth(host, 0).getAttribute("aria-pressed")).toBe("true");
    expect(nth(host, 1).querySelector("[data-part='segmented-count']")).toBeNull();
  });

  it("disabled 整组禁用:每个选项禁用,点击与方向键都不改值", async () => {
    const onChange = vi.fn();
    const host = await render(<SegmentedToggle value="day" options={OPTIONS} onChange={onChange} aria-label="周期" testId="seg" idBase="p" disabled />);
    expect(byTestId(host, "seg").getAttribute("aria-disabled")).toBe("true");
    expect(buttons(host).every((button) => button.disabled)).toBe(true);
    await click(nth(host, 1));
    await act(async () => {
      byTestId(host, "seg").dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    });
    expect(onChange).not.toHaveBeenCalled();
  });

  it("block 撑满一行、选项等分;缺省按内容宽度", async () => {
    const host = await render(
      <>
        <SegmentedToggle value="day" options={OPTIONS} onChange={() => undefined} aria-label="周期" testId="inline" />
        <SegmentedToggle value="day" options={OPTIONS} onChange={() => undefined} aria-label="周期" testId="block" block id="period" />
      </>,
    );
    expect(byTestId(host, "inline").className).toContain("inline-flex");
    expect(byTestId(host, "inline").hasAttribute("data-block")).toBe(false);
    const block = byTestId(host, "block");
    expect(block.id).toBe("period");
    expect(block.getAttribute("data-block")).toBe("true");
    expect(block.className).toContain("w-full");
    // 按内容定宽:根节点正好包住轨道(w-max),最多与父容器同宽;撑满时不带 w-max。
    expect(classesOf(byTestId(host, "inline"))).toEqual(expect.arrayContaining(["w-max", "max-w-full"]));
    expect(classesOf(block)).not.toContain("w-max");
    // 根节点不带留白:盒子与内容边缘对齐。
    expect(block.className).not.toMatch(/(^| )-m-|(^| )p-px/);
    // 轨道占满根节点(flex-auto),选项行在轨道里。
    expect(classesOf(block.querySelector("[data-part='segmented-track']"))).toEqual(expect.arrayContaining(["flex-auto", "min-w-0"]));
    expect(buttons(block).every((button) => button.className.includes("flex-1"))).toBe(true);
  });
});

const classesOf = (element: Element | null | undefined): string[] => (element?.getAttribute("class") ?? "").split(/\s+/);

function hover(target: Element, type: "pointerover" | "pointerout", pointerType = "mouse"): void {
  // React 的 onPointerEnter / onPointerLeave 由冒泡的 pointerover / pointerout 合成。
  target.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType, relatedTarget: null }));
}

describe.each([
  ["group", undefined],
  ["tablist", "seg"],
] as const)("SegmentedToggle onTabIntent · %s", (_mode, idBase) => {
  const options: SegmentedToggleOption<Key>[] = [...OPTIONS.slice(0, 2), { value: "month", label: "月", disabled: true }];

  it("移入未选中项回调一次;触摸点按随后的聚焦不重复;选中 / 禁用项不回调;换项算新接触", async () => {
    const onTabIntent = vi.fn();
    const host = await render(<SegmentedToggle aria-label="周期" value="day" options={options} onChange={() => {}} idBase={idBase} onTabIntent={onTabIntent} />);
    await act(async () => {
      hover(nth(host, 0), "pointerover");
      hover(nth(host, 2), "pointerover");
    });
    expect(onTabIntent).not.toHaveBeenCalled();
    await act(async () => {
      hover(nth(host, 1), "pointerover", "touch");
      hover(nth(host, 1), "pointerout", "touch");
      nth(host, 1).dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    });
    expect(onTabIntent.mock.calls).toEqual([["week"]]);
    await act(async () => {
      hover(nth(host, 0), "pointerover");
      hover(nth(host, 1), "pointerover");
    });
    expect(onTabIntent.mock.calls).toEqual([["week"], ["week"]]);
  });
});

describe("SegmentedToggle 校验态", () => {
  it("aria-describedby / aria-invalid 落到根节点(group 与 tablist),轨道同带 aria-invalid 与红色描边类", async () => {
    for (const idBase of [undefined, "seg-invalid"]) {
      const host = await render(
        <SegmentedToggle value="day" options={OPTIONS} onChange={() => {}} aria-label="周期" testId="seg" idBase={idBase} aria-describedby="seg-error" aria-invalid />,
      );
      const root = byTestId(host, "seg");
      expect(root.getAttribute("role")).toBe(idBase ? "tablist" : "group");
      expect(root.getAttribute("aria-describedby")).toBe("seg-error");
      expect(root.getAttribute("aria-invalid")).toBe("true");
      const track = root.querySelector("[data-part='segmented-track']");
      expect(track?.getAttribute("aria-invalid")).toBe("true");
      expect(track?.className).toContain("aria-[invalid=true]:border-[rgb(var(--signal))]");
      await view?.unmount();
      view = null;
    }
  });

  it("不给时不写这些属性(表单外用法不变)", async () => {
    const host = await render(<SegmentedToggle value="day" options={OPTIONS} onChange={() => {}} aria-label="周期" testId="seg" />);
    const root = byTestId(host, "seg");
    for (const name of ["aria-describedby", "aria-invalid"]) expect(root.hasAttribute(name)).toBe(false);
    expect(root.querySelector("[data-part='segmented-track']")?.hasAttribute("aria-invalid")).toBe(false);
  });
});
