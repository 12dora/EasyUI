// @vitest-environment happy-dom
/**
 * User risk: 台账等列表按「本月 / 上月 / 近 12 个月」筛选时手工点两次日历,还容易差一天;快捷区间必须按
 * 应用时钟(Asia/Shanghai)算,点了之后经正常 onChange 写进 Form / URL,当前区间对应的按钮要标为按下。
 * 不给 `quickRanges` 的 FieldRangePicker 与原来完全一样。
 */
import { Form, type FormInstance } from "antd";
import enUS from "antd/locale/en_US";
import dayjs, { type Dayjs } from "dayjs";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AppClockProvider } from "../clock";
import { createAppClock } from "../clock-core";
import { FILTER_DATE_RANGE_PRESETS } from "../date-presets";
import { byTestId, click, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { UiLocaleProvider } from "../ui-locale";
import { FieldDatePicker, FieldRangePicker } from "./field-adapter-date";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const CLOCK = createAppClock({ fixedDate: "2026-10-17" });
let view: MountedView | null = null;

beforeEach(() => installReducedMotion());

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

async function render(node: ReactNode) {
  view = await mount(<AppClockProvider clock={CLOCK}>{node}</AppClockProvider>);
  return view.host;
}

function days(dates: unknown): string[] {
  return (dates as Dayjs[]).map((d) => d.format("YYYY-MM-DD"));
}

function pressed(host: HTMLElement, id: string): string | null {
  return byTestId(host, `span-preset-${id}`).getAttribute("aria-pressed");
}

describe("FieldRangePicker quickRanges inline", () => {
  it("按钮排在选择器之后,点击经 onChange 写入 [Dayjs, Dayjs] 并标为按下", async () => {
    const onChange = vi.fn();
    const host = await render(
      <FieldRangePicker testId="span" quickRanges={FILTER_DATE_RANGE_PRESETS} quickRangesPlacement="inline" onChange={onChange} />,
    );
    const row = host.querySelector("[data-part='range-quick']")!;
    expect(Array.from(row.querySelectorAll("button"), (b) => b.textContent)).toEqual(["本月", "上月", "本季度", "本年", "上年", "近 12 个月"]);
    expect(pressed(host, "lastMonth")).toBe("false");

    await click(byTestId(host, "span-preset-last12Months"));
    expect(days(onChange.mock.calls[0]![0])).toEqual(["2025-11-01", "2026-10-17"]);
    expect(onChange.mock.calls[0]![1]).toEqual(["2025-11-01", "2026-10-17"]);
    // 非受控:选择器显示新区间,对应按钮按下。
    expect((byTestId(host, "span-start") as HTMLInputElement).value).toBe("2025-11-01");
    expect(pressed(host, "last12Months")).toBe("true");
    expect(pressed(host, "thisMonth")).toBe("false");
  });

  it("受控值等于某个预设时该按钮按下;日期文本按宿主 format", async () => {
    const onChange = vi.fn();
    const host = await render(
      <FieldRangePicker
        testId="span"
        quickRanges={["thisMonth", "lastMonth"]}
        quickRangesPlacement="inline"
        format="YYYY/MM/DD"
        value={[dayjs("2026-10-01"), dayjs("2026-10-31")]}
        onChange={onChange}
      />,
    );
    expect(pressed(host, "thisMonth")).toBe("true");
    expect(pressed(host, "lastMonth")).toBe("false");
    await click(byTestId(host, "span-preset-lastMonth"));
    expect(onChange.mock.calls[0]![1]).toEqual(["2026/09/01", "2026/09/30"]);
    // 受控:值由宿主决定,没回写前仍是本月。
    expect(pressed(host, "thisMonth")).toBe("true");
  });

  it("在 antd Form 里点快捷按钮写入表单值", async () => {
    const holder: { form?: FormInstance } = {};
    function Harness() {
      const [instance] = Form.useForm();
      holder.form = instance;
      return (
        <Form form={instance}>
          <Form.Item name="span" noStyle>
            <FieldRangePicker testId="span" quickRanges={["lastQuarter"]} quickRangesPlacement="inline" />
          </Form.Item>
        </Form>
      );
    }
    const host = await render(<Harness />);
    await click(byTestId(host, "span-preset-lastQuarter"));
    expect(days(holder.form!.getFieldValue("span"))).toEqual(["2026-07-01", "2026-09-30"]);
    expect(pressed(host, "lastQuarter")).toBe("true");
  });

  it("labels 逐键覆盖,空串隐藏;locale=en 用英文文案", async () => {
    let host = await render(
      <FieldRangePicker
        testId="span"
        quickRanges={["thisMonth", "lastYear", "thisYear"]}
        quickRangesPlacement="inline"
        labels={{ presets: { thisMonth: "当月", thisYear: "" } }}
      />,
    );
    expect(Array.from(host.querySelectorAll("button"), (b) => b.textContent)).toEqual(["当月", "上年"]);
    await view!.unmount();
    host = await render(<FieldRangePicker testId="span" quickRanges={["lastYear", "last12Months"]} quickRangesPlacement="inline" locale="en" />);
    expect(Array.from(host.querySelectorAll("button"), (b) => b.textContent)).toEqual(["Last year", "Last 12 months"]);
  });

  it("没给 locale 时跟随 UiLocaleProvider", async () => {
    const host = await render(
      <UiLocaleProvider locale="en">
        <FieldRangePicker testId="span" quickRanges={["lastQuarter"]} quickRangesPlacement="inline" />
      </UiLocaleProvider>,
    );
    expect(byTestId(host, "span-preset-lastQuarter").textContent).toBe("Last quarter");
  });
});

describe("FieldRangePicker quickRanges panel", () => {
  function presetLabels(): string[] {
    return Array.from(document.body.querySelectorAll(".ant-picker-presets li"), (li) => li.textContent ?? "");
  }

  it("缺省放进面板预设栏,宿主 presets 排在后面,不渲染行内按钮", async () => {
    const custom: [Dayjs, Dayjs] = [dayjs("2026-01-01"), dayjs("2026-06-30")];
    const host = await render(
      <FieldRangePicker open testId="span" quickRanges={["thisMonth", "lastYear"]} presets={[{ label: "上半年", value: custom }]} />,
    );
    expect(presetLabels()).toEqual(["本月", "上年", "上半年"]);
    expect(host.querySelector("[data-part='range-quick']")).toBeNull();
  });

  it("antd 面板语言对象照常生效,预设文案随它的语言", async () => {
    await render(<FieldRangePicker open testId="span" quickRanges={["last12Months"]} locale={enUS.DatePicker!} />);
    expect(presetLabels()).toEqual(["Last 12 months"]);
  });

  it("不给 quickRanges:没有预设栏,也没有外层容器", async () => {
    const host = await render(<FieldRangePicker open testId="span" />);
    expect(document.body.querySelector(".ant-picker-presets")).toBeNull();
    expect(host.querySelector("[data-part='range-quick']")).toBeNull();
    expect(byTestId(host, "span-start").tagName).toBe("INPUT");
  });
});

describe("FieldRangePicker quickRanges 约束", () => {
  it("选择器 disabled(含任一端)时行内按钮一并禁用,点击不写值", async () => {
    const onChange = vi.fn();
    const host = await render(
      <FieldRangePicker testId="span" disabled={[false, true]} quickRanges={["thisMonth"]} quickRangesPlacement="inline" onChange={onChange} />,
    );
    const button = byTestId(host, "span-preset-thisMonth") as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    await click(button);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("超出 minDate / maxDate 或被 disabledDate 禁用的预设不显示(面板同样)", async () => {
    const host = await render(
      <FieldRangePicker
        testId="span"
        quickRanges={["lastYear", "lastMonth", "thisMonth", "last12Months"]}
        quickRangesPlacement="inline"
        minDate={dayjs("2026-01-01")}
        maxDate={dayjs("2026-10-17")}
      />,
    );
    expect(Array.from(host.querySelectorAll("button"), (b) => b.textContent)).toEqual(["上月"]);
    await view!.unmount();
    await render(
      <FieldRangePicker open testId="span" quickRanges={["lastMonth", "thisMonth"]} disabledDate={(d) => d.isAfter(dayjs("2026-10-17"), "day")} />,
    );
    expect(Array.from(document.body.querySelectorAll(".ant-picker-presets li"), (li) => li.textContent)).toEqual(["上月"]);
  });

  it("showTime 时结束端取当天 23:59:59(行内与面板)", async () => {
    const onChange = vi.fn();
    const host = await render(
      <FieldRangePicker testId="span" showTime quickRanges={["lastMonth"]} quickRangesPlacement="inline" onChange={onChange} />,
    );
    await click(byTestId(host, "span-preset-lastMonth"));
    const [start, end] = onChange.mock.calls[0]![0] as Dayjs[];
    expect(start!.format("YYYY-MM-DD HH:mm:ss")).toBe("2026-09-01 00:00:00");
    expect(end!.format("YYYY-MM-DD HH:mm:ss")).toBe("2026-09-30 23:59:59");
    // 按下态仍按日比较。
    expect(pressed(host, "lastMonth")).toBe("true");
  });

  it("区间相同的两个预设只标第一个为按下(年末的本年与近 12 个月)", async () => {
    view = await mount(
      <AppClockProvider clock={createAppClock({ fixedDate: "2026-12-31" })}>
        <FieldRangePicker
          testId="span"
          quickRanges={["thisYear", "last12Months"]}
          quickRangesPlacement="inline"
          value={[dayjs("2026-01-01"), dayjs("2026-12-31")]}
        />
      </AppClockProvider>,
    );
    expect(pressed(view.host, "thisYear")).toBe("true");
    expect(pressed(view.host, "last12Months")).toBe("false");
  });

  it("没给 testId 时按钮有缺省锚点,按钮组有读屏名", async () => {
    const host = await render(<FieldRangePicker quickRanges={["thisMonth"]} quickRangesPlacement="inline" />);
    expect(byTestId(host, "range-quick-preset-thisMonth").tagName).toBe("BUTTON");
    const group = host.querySelector("[role='group']")!;
    expect(group.getAttribute("aria-label")).toBe("快捷区间");
  });

  it("FieldDatePicker.RangePicker 同样支持快捷区间", async () => {
    const host = await render(<FieldDatePicker.RangePicker testId="span2" quickRanges={["lastMonth"]} quickRangesPlacement="inline" />);
    expect(byTestId(host, "span2-preset-lastMonth").textContent).toBe("上月");
    expect(byTestId(host, "span2-start").tagName).toBe("INPUT");
  });
});
