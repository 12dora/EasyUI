// @vitest-environment happy-dom
/**
 * User risk: 宿主的角色 / 人员筛选另起一行(周期条单独占一行);宿主要的缺省周期(如近 7 天)被固定的 30 天顶掉,
 * 或缺省值也写进地址栏、分享链接带上多余参数;换缺省天数后其他页签的 30 天缺省也跟着变。
 */
import { describe, expect, it } from "vitest";

import { AppClockProvider } from "../clock";
import { CompactLayoutProvider } from "../primitives/use-compact-layout";
import { click, mount, settle } from "../enterprise/behavior-test-utils";
import { CLOCK, RANGE_30, RANGE_7, RANGE_90, byId, installSurfaceHooks, q, rangeOption } from "./enterprise-usage.test-support";
import { parseUrlState } from "../url/url-state";
import { UsagePeriodHeader, useUsagePeriod } from "./index";
import { usageUrlState } from "./usage-model";
import type { UsageRangeDays } from "./usage-model";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

installSurfaceHooks();

function HostTab({ defaultDays, withFilters = false }: { defaultDays?: UsageRangeDays; withFilters?: boolean }) {
  const { days, setDays, range } = useUsagePeriod(defaultDays === undefined ? undefined : { defaultDays });
  return (
    <>
      <UsagePeriodHeader
        title="运营数据"
        asOf={null}
        days={days}
        onDays={setDays}
        locale="zh-CN"
        filters={
          withFilters ? (
            <>
              <select key="role" data-test-id="host-role" aria-label="角色">
                <option>全部角色</option>
              </select>
              <select key="person" data-test-id="host-person" aria-label="人员">
                <option>全部人员</option>
              </select>
            </>
          ) : null
        }
      />
      <output data-test-id="host-range">{`${range.from}..${range.to}`}</output>
    </>
  );
}

const hostTab = (props: { defaultDays?: UsageRangeDays; withFilters?: boolean } = {}) => (
  // 每个缺省一个 key:页签切换是换一个组件实例(`defaultDays` 挂载后固定)。
  <AppClockProvider key={props.defaultDays ?? "30"} clock={CLOCK}>
    <HostTab {...props} />
  </AppClockProvider>
);

const rangeText = (): string => byId("host-range")?.textContent ?? "";
const span = (range: { from: string; to: string }): string => `${range.from}..${range.to}`;

describe("UsagePeriodHeader · filters 插槽", () => {
  it("宿主筛选与周期条在同一个 FilterBar 里,且排在周期控件之前", async () => {
    const view = await mount(hostTab({ withFilters: true }));
    try {
      await settle(30);
      const bar = byId("enterprise-usage-filters");
      expect(bar).not.toBeNull();
      const role = byId("host-role");
      const person = byId("host-person");
      const range = byId("enterprise-usage-range");
      expect(bar?.contains(role)).toBe(true);
      expect(bar?.contains(person)).toBe(true);
      expect(bar?.contains(range)).toBe(true);
      // 范围在前、周期在后:DOM 顺序 role → person → 周期条
      const before = (a: HTMLElement | null, b: HTMLElement | null) => Boolean(a && b && a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
      expect(before(role, person)).toBe(true);
      expect(before(person, range)).toBe(true);
      // 只有这一个筛选条,不另起第二行
      expect(document.body.querySelectorAll("[data-part='filter-bar']")).toHaveLength(1);
    } finally {
      await view.unmount();
    }
  });

  it("不传 filters:周期条照旧,没有多余的格子", async () => {
    const view = await mount(hostTab());
    try {
      await settle(30);
      expect(byId("enterprise-usage-range")).not.toBeNull();
      expect(q("[data-test-id='host-role']")).toBeNull();
    } finally {
      await view.unmount();
    }
  });
});

describe("useUsagePeriod · defaultDays", () => {
  it("不传:缺省仍是 30 天,不写地址栏", async () => {
    const view = await mount(hostTab());
    try {
      await settle(30);
      expect(rangeText()).toBe(span(RANGE_30));
      expect(rangeOption(30).getAttribute("aria-pressed")).toBe("true");
      expect(window.location.search).toBe("");
    } finally {
      await view.unmount();
    }
  });

  it("defaultDays=7:地址栏没有 ?days= 就是近 7 天且不写参数;选 30 天写 ?days=30,选回 7 天去掉参数", async () => {
    const view = await mount(hostTab({ defaultDays: "7" }));
    try {
      await settle(30);
      expect(rangeText()).toBe(span(RANGE_7));
      expect(rangeOption(7).getAttribute("aria-pressed")).toBe("true");
      expect(window.location.search).toBe("");

      await click(rangeOption(30));
      await settle(30);
      expect(window.location.search).toBe("?days=30");
      expect(rangeText()).toBe(span(RANGE_30));

      await click(rangeOption(7));
      await settle(30);
      expect(window.location.search).toBe("");
      expect(rangeText()).toBe(span(RANGE_7));

      await click(rangeOption(90));
      await settle(30);
      expect(window.location.search).toBe("?days=90");
      expect(rangeText()).toBe(span(RANGE_90));
    } finally {
      await view.unmount();
    }
  });

  it("defaultDays=7 时地址栏带 ?days=30 打开:按 30 天,不被缺省顶掉", async () => {
    window.history.replaceState(null, "", "/?days=30");
    const view = await mount(hostTab({ defaultDays: "7" }));
    try {
      await settle(30);
      expect(rangeText()).toBe(span(RANGE_30));
      expect(rangeOption(30).getAttribute("aria-pressed")).toBe("true");
    } finally {
      await view.unmount();
    }
  });
});

describe("useUsagePeriod · 页签切换(各页签缺省不同)", () => {
  it("缺省 7 的页签与缺省 30 的页签:无参数时各显示自己的缺省;明确选过的值跨页签保留", async () => {
    const view = await mount(hostTab({ defaultDays: "7" }));
    try {
      await settle(30);
      expect(rangeText()).toBe(span(RANGE_7));
      // 切到缺省 30 的页签:URL 没有参数,显示 30 天
      await view.rerender(hostTab());
      await settle(30);
      expect(rangeText()).toBe(span(RANGE_30));
      expect(window.location.search).toBe("");
      // 在 30 天页签选 7:写 ?days=7(它的缺省是 30),回到 7 天页签仍是 7
      await click(rangeOption(7));
      await settle(30);
      expect(window.location.search).toBe("?days=7");
      await view.rerender(hostTab({ defaultDays: "7" }));
      await settle(30);
      expect(rangeText()).toBe(span(RANGE_7));
      // 7 天页签选 90 写 ?days=90,30 天页签读到 90
      await click(rangeOption(90));
      await settle(30);
      await view.rerender(hostTab());
      await settle(30);
      expect(rangeText()).toBe(span(RANGE_90));
      // 选回 30:该页签缺省,去掉参数;7 天页签读不到参数,回到自己的 7 天
      await click(rangeOption(30));
      await settle(30);
      expect(window.location.search).toBe("");
      await view.rerender(hostTab({ defaultDays: "7" }));
      await settle(30);
      expect(rangeText()).toBe(span(RANGE_7));
    } finally {
      await view.unmount();
    }
  });

  it("defaultDays 不是预设(JS 宿主 / 字符串转型):退回 30 天,不抛错", async () => {
    const view = await mount(hostTab({ defaultDays: "14" as UsageRangeDays }));
    try {
      await settle(30);
      expect(rangeText()).toBe(span(RANGE_30));
    } finally {
      await view.unmount();
    }
  });
});

describe("UsagePeriodHeader · 紧凑版式", () => {
  it("传了 filters:周期控件排在宿主筛选之前(筛选条紧凑时只露第一格,周期不被收进「筛选」)", async () => {
    const view = await mount(<CompactLayoutProvider compact>{hostTab({ withFilters: true })}</CompactLayoutProvider>);
    try {
      await settle(30);
      const range = byId("enterprise-usage-range");
      const role = byId("host-role");
      expect(range).not.toBeNull();
      // 紧凑版式把第一格以外的格子收起:周期条是第一格,在 DOM 里;宿主筛选不在可见区
      expect(role === null || Boolean(range!.compareDocumentPosition(role) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);
    } finally {
      await view.unmount();
    }
  });
});

describe("usageUrlState · 每档缺省", () => {
  it("同一档返回同一个对象(schema 引用稳定);缺省值按各自档解析", () => {
    const seven = usageUrlState("7");
    expect(usageUrlState("7")).toBe(seven);
    expect(usageUrlState()).toBe(usageUrlState("30"));
    expect(parseUrlState("", seven).days).toBe("7");
    expect(parseUrlState("", usageUrlState()).days).toBe("30");
    expect(parseUrlState("?days=90", seven).days).toBe("90");
    expect(parseUrlState("?days=365", seven).days).toBe("7");
  });
});
