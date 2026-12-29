// @vitest-environment happy-dom
/**
 * User risk: 刷新 / 分享链接丢了统计周期,或缺省 30 天也往地址栏写参数;连点两个周期时先发的慢请求后到,
 * 把新周期的数据盖回旧周期;宿主每次渲染内联新建适配器对象,整页闪回骨架并重发请求;
 * 只有一种终端还画一张只有一块的饼图。
 */
import { describe, expect, it, vi } from "vitest";

import { AppClockProvider } from "../clock";
import { createAppClock } from "../clock-core";
import { click, mount, settle } from "../enterprise/behavior-test-utils";
import {
  CLOCK,
  RANGE_30,
  RANGE_7,
  RANGE_90,
  byId,
  customOption,
  deferredOverview,
  fakeAdapter,
  granularityOption,
  installSurfaceHooks,
  must,
  mountSurface,
  overviewOf,
  q,
  rangeOption,
  surface,
} from "./enterprise-usage.test-support";
import type { UsageRangeQuery } from "./types";
import { UsagePeriodHeader, useUsagePeriod } from "./index";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

installSurfaceHooks();

/** 宿主自渲染的其他页签:页头 + 周期条取自公开的 `UsagePeriodHeader` / `useUsagePeriod`;`custom` 时一并接上自定义周期。 */
function HostTab({ custom = false }: { custom?: boolean }) {
  const { days, setDays, period, setPeriod, range } = useUsagePeriod();
  return (
    <>
      <UsagePeriodHeader
        title="运营数据"
        headerTabs={<nav data-test-id="host-tabs">使用情况 / 人员参与</nav>}
        asOf="2026-12-02T08:00:00+08:00"
        days={days}
        onDays={setDays}
        period={custom ? period : undefined}
        onPeriod={custom ? setPeriod : undefined}
        locale="zh-CN"
      />
      <output data-test-id="host-range">{`${range.from}..${range.to}`}</output>
    </>
  );
}

const hostTab = (custom = false) => (
  <AppClockProvider clock={CLOCK}>
    <HostTab custom={custom} />
  </AppClockProvider>
);

const versusText = (): string => byId("enterprise-usage-kpi-page-views")?.textContent ?? "";

describe("EnterpriseUsageSurface · 统计周期与地址栏", () => {
  it("缺省 30 天不写地址栏;选近 7 天写 ?days=7,切回 30 天再去掉", async () => {
    await mountSurface(fakeAdapter());
    expect(window.location.search).toBe("");
    await click(rangeOption(7));
    await settle(30);
    expect(new URLSearchParams(window.location.search).get("days")).toBe("7");
    await click(rangeOption(30));
    await settle(30);
    expect(window.location.search).toBe("");
  });

  it("地址栏带 ?days=7 打开:直接按近 7 天请求", async () => {
    window.history.replaceState(null, "", "/?days=7");
    const adapter = fakeAdapter();
    await mountSurface(adapter);
    expect(adapter.overview).toHaveBeenCalledTimes(1);
    expect(adapter.overview).toHaveBeenCalledWith(RANGE_7, expect.any(AbortSignal));
    expect(versusText()).toContain("较前 7 天");
  });
});

describe("EnterpriseUsageSurface · 换周期的竞态", () => {
  it("新周期在途时留着旧数据;先发的旧请求被中止,后到也不覆盖新周期", async () => {
    const { calls, overview } = deferredOverview();
    await mountSurface({ overview, person: vi.fn() });
    calls[0]?.resolve();
    await settle(30);
    expect(versusText()).toContain("较前 30 天");

    await click(rangeOption(7));
    await settle(30);
    // 旧数据仍在画面上(没有闪回骨架)。
    expect(byId("enterprise-usage-kpis")).not.toBeNull();
    expect(versusText()).toContain("较前 30 天");

    await click(rangeOption(90));
    await settle(30);
    const [, seven, ninety] = calls;
    expect(seven?.q).toEqual(RANGE_7);
    expect(ninety?.q).toEqual(RANGE_90);
    expect(seven?.signal?.aborted).toBe(true);

    ninety?.resolve();
    await settle(30);
    expect(versusText()).toContain("较前 90 天");
    seven?.resolve();
    await settle(30);
    expect(versusText()).toContain("较前 90 天");
    expect(versusText()).not.toContain("较前 7 天");
  });
});

describe("EnterpriseUsageSurface · 适配器身份", () => {
  it("父组件重渲染换了一个内联适配器对象:不重发总览、不闪回骨架;之后的请求走新适配器", async () => {
    const initial = vi.fn((q: UsageRangeQuery) => Promise.resolve(overviewOf(q)));
    const person = vi.fn();
    const view = await mountSurface({ overview: initial, person });
    expect(byId("enterprise-usage-kpis")).not.toBeNull();

    // 新适配器的请求都挂起:若误把新对象当成新资源重取,画面会停在骨架上。
    const next = deferredOverview();
    await view.rerender(surface({ overview: next.overview, person }));
    await settle(30);
    expect(initial).toHaveBeenCalledTimes(1);
    expect(next.overview).not.toHaveBeenCalled();
    expect(byId("enterprise-usage-kpis")).not.toBeNull();
    expect(versusText()).toContain("较前 30 天");

    await click(rangeOption(7));
    await settle(30);
    expect(initial).toHaveBeenCalledTimes(1);
    expect(next.calls.map((call) => call.q)).toEqual([RANGE_7]);
    next.calls[0]?.resolve();
    await settle(30);
    expect(versusText()).toContain("较前 7 天");
  });
});

describe("EnterpriseUsageSurface · 终端", () => {
  it("只有一种终端:不画终端卡,使用时段独占一行", async () => {
    await mountSurface(fakeAdapter({ clients: [{ client: "browser", people: 2, pageViews: 35, visibleSeconds: 6000 }] }));
    expect(byId("enterprise-usage-clients")).toBeNull();
    expect(byId("enterprise-usage-heatmap-card")).not.toBeNull();
  });

  it("两种终端:终端卡与使用时段并排", async () => {
    await mountSurface(fakeAdapter());
    expect(byId("enterprise-usage-clients")).not.toBeNull();
    expect(byId("enterprise-usage-heatmap-card")).not.toBeNull();
  });
});


describe("UsagePeriodHeader + useUsagePeriod · 宿主页签", () => {
  it("画出与本面相同的页头(标题、页签行、周期条);选近 7 天写 ?days=7,区间为截至报表时区今天的 7 天", async () => {
    const view = await mount(hostTab());
    try {
      await settle(30);
      expect(document.body.querySelectorAll("h1")).toHaveLength(1);
      expect(q("h1")?.textContent).toBe("运营数据");
      expect(q("[data-part='page-header-tabs'] [data-test-id='host-tabs']")).not.toBeNull();
      expect(byId("enterprise-usage-filters")).not.toBeNull();
      expect(byId("enterprise-usage-as-of")).not.toBeNull();
      expect(byId("host-range")?.textContent).toBe(`${RANGE_30.from}..${RANGE_30.to}`);
      expect(window.location.search).toBe("");

      await click(rangeOption(7));
      await settle(30);
      expect(new URLSearchParams(window.location.search).get("days")).toBe("7");
      expect(byId("host-range")?.textContent).toBe(`${RANGE_7.from}..${RANGE_7.to}`);
    } finally {
      await view.unmount();
    }
  });

  it("与本面共用同一份地址栏状态:宿主页签选 90 天后切到本面,总览按 90 天请求", async () => {
    const view = await mount(hostTab());
    try {
      await settle(30);
      await click(rangeOption(90));
      await settle(30);
      expect(window.location.search).toBe("?days=90");

      const adapter = fakeAdapter();
      await view.rerender(surface(adapter));
      await settle(30);
      expect(adapter.overview).toHaveBeenCalledTimes(1);
      expect(adapter.overview).toHaveBeenCalledWith(RANGE_90, expect.any(AbortSignal));
      expect(versusText()).toContain("较前 90 天");
    } finally {
      await view.unmount();
    }
  });
});

const periodPicker = () => byId("enterprise-usage-period");
const queryOf = (): URLSearchParams => new URLSearchParams(window.location.search);

describe("EnterpriseUsageSurface · 自定义周期", () => {
  it("点「自定义」:以当前周期的起止日写 ?period=,出现选择器;请求区间不变", async () => {
    const adapter = fakeAdapter();
    await mountSurface(adapter);
    expect(periodPicker()).toBeNull();
    await click(customOption());
    await settle(30);
    expect(queryOf().get("period")).toBe(`${RANGE_30.from}~${RANGE_30.to}`);
    expect(periodPicker()).not.toBeNull();
    expect(customOption().getAttribute("aria-pressed")).toBe("true");
    expect(adapter.overview).toHaveBeenCalledTimes(1);
  });

  it("选择器换粒度:月写 ?period=2026-12,总览按该月截至今天的区间请求;预设点击清掉 period", async () => {
    const adapter = fakeAdapter();
    await mountSurface(adapter);
    await click(customOption());
    await settle(30);
    await click(granularityOption("月"));
    await settle(30);
    expect(queryOf().get("period")).toBe("2026-12");
    expect(adapter.overview).toHaveBeenLastCalledWith({ from: "2026-12-01", to: "2026-12-01" }, expect.any(AbortSignal));

    await click(rangeOption(7));
    await settle(30);
    expect(queryOf().get("period")).toBeNull();
    expect(queryOf().get("days")).toBe("7");
    expect(periodPicker()).toBeNull();
    expect(adapter.overview).toHaveBeenLastCalledWith(RANGE_7, expect.any(AbortSignal));
  });

  it("地址栏带 ?period= 打开:按该区间请求,停在「自定义」,较前 N 天按区间天数;优先于 ?days=", async () => {
    window.history.replaceState(null, "", "/?days=7&period=2026-10-01~2026-10-31");
    const adapter = fakeAdapter();
    await mountSurface(adapter);
    expect(adapter.overview).toHaveBeenCalledTimes(1);
    expect(adapter.overview).toHaveBeenCalledWith({ from: "2026-10-01", to: "2026-10-31" }, expect.any(AbortSignal));
    expect(customOption().getAttribute("aria-pressed")).toBe("true");
    expect(versusText()).toContain("较前 31 天");
  });

  it("人员明细也按自定义区间请求", async () => {
    window.history.replaceState(null, "", "/?period=2026-10-01~2026-10-31");
    const adapter = fakeAdapter();
    await mountSurface(adapter);
    await click(must(byId("enterprise-usage-people-table-open-u-wang"), "person button"));
    await settle(30);
    expect(adapter.person).toHaveBeenCalledWith("u-wang", { from: "2026-10-01", to: "2026-10-31" }, expect.any(AbortSignal));
  });

  it("读不出来的 ?period=(脏链接)或年 / 季粒度:忽略,按 ?days= 请求", async () => {
    for (const token of ["garbage", "2026-13", "2026", "2026-Q3", "2026-10-31~2026-10-01"]) {
      window.history.replaceState(null, "", `/?days=7&period=${token}`);
      const adapter = fakeAdapter();
      const view = await mountSurface(adapter);
      expect(adapter.overview).toHaveBeenCalledWith(RANGE_7, expect.any(AbortSignal));
      expect(periodPicker()).toBeNull();
      await view.unmount();
    }
  });

  it("晚于今天的周期:首日在今天之后忽略;末日在今天之后收到今天;超过 366 天保留末日", async () => {
    const cases: [string, UsageRangeQuery][] = [
      ["2027-01-01~2027-01-31", RANGE_30],
      ["2026-11-20~2026-12-31", { from: "2026-11-20", to: "2026-12-01" }],
      ["2025-01-01~2026-12-01", { from: "2025-12-01", to: "2026-12-01" }],
    ];
    for (const [token, expected] of cases) {
      window.history.replaceState(null, "", `/?period=${token}`);
      const adapter = fakeAdapter();
      const view = await mountSurface(adapter);
      expect(adapter.overview).toHaveBeenCalledWith(expected, expect.any(AbortSignal));
      await view.unmount();
    }
  });
});

describe("UsagePeriodHeader + useUsagePeriod · 自定义周期", () => {
  it("宿主接上 period / onPeriod:点「自定义」写 ?period=,hook 的 range 等于该周期;点预设清掉", async () => {
    const view = await mount(hostTab(true));
    try {
      await settle(30);
      await click(customOption());
      await settle(30);
      expect(queryOf().get("period")).toBe(`${RANGE_30.from}~${RANGE_30.to}`);
      await click(granularityOption("月"));
      await settle(30);
      expect(queryOf().get("period")).toBe("2026-12");
      expect(byId("host-range")?.textContent).toBe("2026-12-01..2026-12-01");

      await click(rangeOption(90));
      await settle(30);
      expect(window.location.search).toBe("?days=90");
      expect(byId("host-range")?.textContent).toBe(`${RANGE_90.from}..${RANGE_90.to}`);
    } finally {
      await view.unmount();
    }
  });

  it("宿主没传 onPeriod:没有「自定义」,仍是三个预设;地址栏里的 ?period= 不影响,停在 ?days= 的预设", async () => {
    window.history.replaceState(null, "", "/?days=7&period=2026-10");
    const view = await mount(hostTab(false));
    try {
      await settle(30);
      expect(q("[data-test-id='enterprise-usage-range'] [data-range='custom']")).toBeNull();
      expect(document.body.querySelectorAll("[data-test-id='enterprise-usage-range'] button")).toHaveLength(3);
      expect(rangeOption(7).getAttribute("aria-pressed")).toBe("true");
      expect(periodPicker()).toBeNull();
    } finally {
      await view.unmount();
    }
  });

  it("只给 period、没给 onPeriod:页头不显示「自定义」也不把它当选中,预设仍按 days 选中", async () => {
    const view = await mount(
      <AppClockProvider clock={CLOCK}>
        <UsagePeriodHeader title="运营数据" asOf={null} days="7" onDays={() => undefined} period={{ granularity: "month", from: "2026-10-01", to: "2026-10-31" }} locale="zh-CN" />
      </AppClockProvider>,
    );
    try {
      await settle(30);
      expect(rangeOption(7).getAttribute("aria-pressed")).toBe("true");
      expect(periodPicker()).toBeNull();
    } finally {
      await view.unmount();
    }
  });
});

describe("EnterpriseUsageSurface · 自定义周期的今天与写入收敛", () => {
  it("宿主时钟时区在报表时区之西(跨零点):换成「月」以报表时区的今天为锚点,得到 12 月而不是 11 月", async () => {
    const clock = createAppClock({ timeZone: "UTC", now: () => new Date("2026-11-30T17:00:00Z") });
    await mountSurface(fakeAdapter(), { clock });
    await click(customOption());
    await settle(30);
    expect(queryOf().get("period")).toBe("2026-11-02~2026-12-01");
    await click(granularityOption("月"));
    await settle(30);
    expect(queryOf().get("period")).toBe("2026-12");
  });

  it("没过完的当月换回「区间」:末日收到今天再写地址栏", async () => {
    const adapter = fakeAdapter();
    await mountSurface(adapter);
    await click(customOption());
    await settle(30);
    await click(granularityOption("月"));
    await settle(30);
    await click(granularityOption("区间"));
    await settle(30);
    expect(queryOf().get("period")).toBe("2026-12-01~2026-12-01");
    expect(adapter.overview).toHaveBeenLastCalledWith({ from: "2026-12-01", to: "2026-12-01" }, expect.any(AbortSignal));
  });
});
