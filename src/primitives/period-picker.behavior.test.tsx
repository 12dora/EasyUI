// @vitest-environment happy-dom
/**
 * 用户风险:统计周期筛选。切粒度后选中的期间跳到 1 月或未来、能选到还没开始的月份、周的文字与实际周不符,
 * 或在筛选行里尺寸和旁边控件不一致;只给一个粒度时还多一个没用的切换。
 */
import { ConfigProvider } from "antd";
import enUS from "antd/locale/en_US";
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AppClockProvider } from "../clock";
import { createAppClock } from "../clock-core";
import { byTestId, click, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { ContentSizedScope } from "./content-sized";
import { FilterBar } from "./filter-bar";
import { PeriodPicker, type PeriodPickerProps } from "./period-picker";
import { periodOf } from "./period-picker-model";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

const CLOCK = createAppClock({ fixedDate: "2026-11-02" });

async function render(props: Partial<PeriodPickerProps>, wrap: (node: React.ReactNode) => React.ReactNode = (node) => node) {
  const onChange = vi.fn();
  view = await mount(<AppClockProvider clock={CLOCK}>{wrap(<PeriodPicker value={null} onChange={onChange} testId="period" {...props} />)}</AppClockProvider>);
  return { host: view.host, onChange };
}

function option(host: HTMLElement, label: string): HTMLButtonElement {
  const button = Array.from(byTestId(host, "period-granularity").querySelectorAll("button")).find((b) => b.textContent === label);
  if (!button) throw new Error(`Missing granularity ${label}`);
  return button;
}

/** rc-trigger 在 mousedown 判定,rc-picker 在 click 选中:发完整指针序列。 */
async function press(element: Element) {
  await act(async () => {
    for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"]) {
      element.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true }));
    }
  });
  await settle(50);
}

async function openPanel(host: HTMLElement): Promise<HTMLElement> {
  const input = byTestId(host, "period").querySelector("input")!;
  await act(async () => input.focus());
  await press(input);
  const panel = document.body.querySelector<HTMLElement>(".ant-picker-dropdown");
  if (!panel) throw new Error("period panel did not open");
  return panel;
}

/** 面板格按 title(`2026-11`)找,不依赖 antd 面板语言。 */
function cell(panel: HTMLElement, title: string): HTMLElement {
  const found = panel.querySelector<HTMLElement>(`td.ant-picker-cell-in-view[title='${title}']`);
  if (!found) throw new Error(`Missing cell ${title}`);
  return found;
}

describe("PeriodPicker", () => {
  it("缺省年 / 季 / 月 / 周四档切换,当前档跟着值走;只给一个粒度时不显示切换", async () => {
    const { host } = await render({ value: periodOf("quarter", "2026-08-01") });
    expect(Array.from(byTestId(host, "period-granularity").querySelectorAll("button")).map((b) => b.textContent)).toEqual(["年", "季", "月", "周"]);
    expect(option(host, "季").getAttribute("aria-pressed")).toBe("true");
    expect(byTestId(host, "period").dataset.granularity).toBe("quarter");
    await view?.unmount();
    const single = await render({ granularities: ["month"] });
    expect(single.host.querySelector("[data-test-id='period-granularity']")).toBeNull();
    expect(single.host.querySelectorAll(".ant-picker")).toHaveLength(1);
  });

  it("有值时换粒度沿用最近的一天(今年 → 当月);未选时只换模式不回传", async () => {
    const { host, onChange } = await render({ value: periodOf("year", "2026-01-01") });
    await click(option(host, "月"));
    expect(onChange).toHaveBeenLastCalledWith(periodOf("month", "2026-11-02"));
    await view?.unmount();
    const empty = await render({});
    await click(option(empty.host, "周"));
    expect(empty.onChange).not.toHaveBeenCalled();
    expect(byTestId(empty.host, "period").dataset.granularity).toBe("week");
  });

  it("月面板点选回传整月区间;首日晚于 max 的月份不可选", async () => {
    const { host, onChange } = await render({ value: periodOf("month", "2026-10-01"), granularities: ["month"], max: "2026-11-02" });
    const panel = await openPanel(host);
    expect(cell(panel, "2026-11").className).not.toContain("ant-picker-cell-disabled");
    expect(cell(panel, "2026-12").className).toContain("ant-picker-cell-disabled");
    await press(cell(panel, "2026-09"));
    expect(onChange).toHaveBeenCalledWith({ granularity: "month", from: "2026-09-01", to: "2026-09-30" });
  });

  it("周显示 ISO 周文字;区间档是两端日期框", async () => {
    const { host } = await render({ value: periodOf("week", "2026-10-15"), granularities: ["week", "range"] });
    expect(byTestId(host, "period").querySelector("input")!.value).toBe("2026 第42周 · 10/12–10/18");
    await view?.unmount();
    const range = await render({ value: { granularity: "range", from: "2026-10-01", to: "2026-10-20" }, granularities: ["week", "range"] });
    const inputs = Array.from(byTestId(range.host, "period").querySelectorAll("input")).map((input) => input.value);
    expect(inputs).toEqual(["2026-10-01", "2026-10-20"]);
  });

  it("外部给的值被清空(× / 筛选胶囊)后停在原粒度,不跳回第一档", async () => {
    const { host, onChange } = await render({ value: periodOf("month", "2026-10-01") });
    await view!.rerender(
      <AppClockProvider clock={CLOCK}>
        <PeriodPicker value={null} onChange={onChange} testId="period" />
      </AppClockProvider>,
    );
    expect(byTestId(host, "period").dataset.granularity).toBe("month");
    expect(option(host, "月").getAttribute("aria-pressed")).toBe("true");
  });

  it("周 / 季的面板也按 max 禁用:首日晚于 max 的周、季不可选,当周 / 当季可选", async () => {
    const week = await render({ value: periodOf("week", "2026-11-02"), granularities: ["week"], max: "2026-11-02" });
    const weekPanel = await openPanel(week.host);
    expect(cell(weekPanel, "2026-11-08").className).not.toContain("ant-picker-cell-disabled");
    expect(cell(weekPanel, "2026-11-09").className).toContain("ant-picker-cell-disabled");
    await view?.unmount();
    document.body.innerHTML = "";
    const quarter = await render({ value: periodOf("quarter", "2026-07-01"), granularities: ["quarter"], max: "2026-08-15" });
    const quarterPanel = await openPanel(quarter.host);
    expect(cell(quarterPanel, "2026-Q3").className).not.toContain("ant-picker-cell-disabled");
    expect(cell(quarterPanel, "2026-Q4").className).toContain("ant-picker-cell-disabled");
  });

  it("周框宽度固定(选值前后一致,筛选行不重排);日期框可命名、可给占位", async () => {
    const { host, onChange } = await render({ granularities: ["week"], "aria-label": "入职期间", placeholder: "选择周" });
    const picker = () => byTestId(host, "period").querySelector<HTMLElement>(".ant-picker")!;
    const before = picker().style.width;
    expect(before).not.toBe("");
    const input = byTestId(host, "period").querySelector("input")!;
    expect(input.getAttribute("aria-label")).toBe("入职期间");
    expect(input.getAttribute("placeholder")).toBe("选择周");
    await view!.rerender(
      <AppClockProvider clock={CLOCK}>
        <PeriodPicker value={periodOf("week", "2026-01-01")} onChange={onChange} granularities={["week"]} aria-label="入职期间" placeholder="选择周" testId="period" />
      </AppClockProvider>,
    );
    expect(picker().style.width).toBe(before);
  });

  it("年 / 季 / 月框同样按内容定宽:最宽样本与占位取宽者,选值前后不变", async () => {
    const width = () => byTestId(view!.host, "period").querySelector<HTMLElement>(".ant-picker")!.style;
    // 没有 ConfigProvider 语言:antd 英文占位「Select quarter」(14ch)宽于「2026-Q4」(7ch);缺省 md 档。
    // 不在按内容定宽的控件区里(表单、堆叠布局):年 / 季 / 月不定宽,宽度归容器。
    await render({ granularities: ["quarter"] });
    expect(width().width).toBe("");
    const scoped = (node: React.ReactNode) => <ContentSizedScope value>{node}</ContentSizedScope>;
    await render({ granularities: ["quarter"] }, scoped);
    expect(width().width).toBe("calc(14ch + 3.25rem)");
    expect(width().maxWidth).toBe("100%");
    await view!.rerender(
      <AppClockProvider clock={CLOCK}>
        {scoped(<PeriodPicker value={periodOf("quarter", "2026-07-01")} onChange={() => {}} granularities={["quarter"]} testId="period" />)}
      </AppClockProvider>,
    );
    expect(width().width).toBe("calc(14ch + 3.25rem)");
    // 宿主占位短于样本:按「2026-12」;筛选栏里 sm 档。
    await view!.rerender(
      <AppClockProvider clock={CLOCK}>
        <FilterBar>
          <PeriodPicker value={null} onChange={() => {}} granularities={["month"]} placeholder="月份" testId="period" />
        </FilterBar>
      </AppClockProvider>,
    );
    expect(width().width).toBe("calc(7ch + 3rem)");
    await view!.rerender(
      <AppClockProvider clock={CLOCK}>
        <FilterBar>
          <PeriodPicker value={periodOf("month", "2026-01-01")} onChange={() => {}} granularities={["month"]} placeholder="月份" testId="period" />
        </FilterBar>
      </AppClockProvider>,
    );
    expect(width().width).toBe("calc(7ch + 3rem)");
  });

  it("英文文案;放进 FilterBar 跟随 sm 尺寸", async () => {
    const { host } = await render({ locale: "en-US" }, (node) => <FilterBar>{node}</FilterBar>);
    expect(Array.from(byTestId(host, "period-granularity").querySelectorAll("button")).map((b) => b.textContent)).toEqual(["Year", "Quarter", "Month", "Week"]);
    expect(byTestId(host, "period-granularity").dataset.size).toBe("sm");
    expect(byTestId(host, "period").querySelector(".ant-picker")?.className).toContain("ant-picker-small");
  });
});

describe("PeriodPicker · ISO 周", () => {
  it("en_US 语言下周档仍是周一起:点周日回传该 ISO 周的闭区间,整行高亮周一到周日", async () => {
    const { host, onChange } = await render(
      { value: periodOf("week", "2026-10-15"), granularities: ["week"] },
      (node) => <ConfigProvider locale={enUS}>{node}</ConfigProvider>,
    );
    const panel = await openPanel(host);
    expect(panel.querySelector("thead th:not(:first-child)")?.textContent).toBe("Mo");
    const selectedRow = panel.querySelector("tr.ant-picker-week-panel-row-selected")!;
    // 首格是周序号(ISO 第 42 周),其后是周一到周日。
    const cells = Array.from(selectedRow.querySelectorAll("td.ant-picker-cell")).map((td) => td.textContent?.trim());
    expect(cells).toEqual(["42", "12", "13", "14", "15", "16", "17", "18"]);
    await press(cell(panel, "2026-10-18"));
    expect(onChange).toHaveBeenCalledWith(periodOf("week", "2026-10-18"));
  });
});
