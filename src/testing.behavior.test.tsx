// @vitest-environment happy-dom
/**
 * 用户风险:宿主测试改从 `@easy-enterprise/ui/testing` 取工具后,别名与原函数不一致、假时钟不受控、
 * 权限测试上下文默认拒绝,或演示身份复位不彻底,都会让宿主测试互相串味或假通过。
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { useAppClock } from "./clock";
import { createDemoIdentity } from "./demo/identity";
import { byTestId, mount, type MountedView } from "./enterprise/behavior-test-utils";
import { useHasPermission } from "./permission/permission";
import {
  asyncDataGeneration,
  clearAsyncDataCache,
  clearDataCache,
  createFakeClock,
  FakeClockProvider,
  hasAsyncData,
  PermissionTestProvider,
  resetDemoIdentity,
  subscribeAsyncData,
  subscribeDataCache,
  writeAsyncData,
  type AsyncDataEvent,
} from "./testing";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
  window.localStorage.clear();
});

describe("数据缓存", () => {
  it("别名指向原函数", () => {
    expect(clearDataCache).toBe(clearAsyncDataCache);
    expect(subscribeDataCache).toBe(subscribeAsyncData);
  });

  it("clearDataCache 清掉条目、递增各键代号并通知订阅者", () => {
    const events: AsyncDataEvent[] = [];
    const stop = subscribeDataCache((event) => events.push(event));
    writeAsyncData("/orders", [1], asyncDataGeneration("/orders"));
    expect(hasAsyncData("/orders")).toBe(true);
    const before = asyncDataGeneration("/orders");

    clearDataCache({ refetch: false });

    expect(hasAsyncData("/orders")).toBe(false);
    expect(asyncDataGeneration("/orders")).toBeGreaterThan(before);
    expect(events).toEqual([{ kind: "clear", refetch: false }]);
    stop();
  });
});

describe("createFakeClock", () => {
  it("只在 advance / set 时变化", () => {
    const clock = createFakeClock({ at: "2026-10-16T10:32:00+08:00" });
    const start = clock.now().getTime();
    expect(clock.now().getTime()).toBe(start);
    expect(clock.today()).toBe("2026-10-16");
    clock.advance(14 * 60 * 60 * 1000);
    expect(clock.today()).toBe("2026-10-17");
    clock.set("2026-01-01T00:00:00+08:00");
    expect(clock.today()).toBe("2026-01-01");
    expect(clock.timeZone).toBe("Asia/Shanghai");
  });

  it("与 anchor 叠加:锚点 + advance 的总量", () => {
    const clock = createFakeClock({ anchor: "2026-10-16T10:32:00+08:00", at: 0 });
    clock.advance(60_000);
    expect(clock.now().toISOString()).toBe("2026-10-16T02:33:00.000Z");
  });

  it("与 fixedDate 叠加:日历日钉住", () => {
    const clock = createFakeClock({ fixedDate: "2026-10-16", at: "2026-12-01T09:00:00+08:00" });
    expect(clock.today()).toBe("2026-10-16");
    expect(clock.fixedDate).toBe("2026-10-16");
  });

  it("无偏移的串按 timeZone 解析,不受机器本地时区影响", () => {
    expect(createFakeClock({ at: "2026-10-16T10:32:00" }).now().toISOString()).toBe("2026-10-16T02:32:00.000Z");
    const utc = createFakeClock({ at: "2026-10-16 10:32:00", timeZone: "UTC" });
    expect(utc.now().toISOString()).toBe("2026-10-16T10:32:00.000Z");
    utc.set("2026-10-17");
    expect(utc.now().toISOString()).toBe("2026-10-17T00:00:00.000Z");
  });

  it("起点无法解析时抛 RangeError", () => {
    expect(() => createFakeClock({ at: "not a time" })).toThrow(RangeError);
    const clock = createFakeClock({ at: 0 });
    expect(() => clock.set("nope")).toThrow(RangeError);
  });
});

function ClockProbe() {
  return <span data-test-id="clock">{useAppClock().today()}</span>;
}

describe("FakeClockProvider", () => {
  it("按选项建假时钟供子树使用", async () => {
    view = await mount(
      <FakeClockProvider at="2026-10-16T10:32:00+08:00">
        <ClockProbe />
      </FakeClockProvider>,
    );
    expect(byTestId(view.host, "clock").textContent).toBe("2026-10-16");
  });

  it("直接给 clock 时用它", async () => {
    const clock = createFakeClock({ at: "2026-03-08T12:00:00+08:00" });
    view = await mount(
      <FakeClockProvider clock={clock} fixedDate="2020-01-01">
        <ClockProbe />
      </FakeClockProvider>,
    );
    expect(byTestId(view.host, "clock").textContent).toBe("2026-03-08");
  });

  it("给了 now 时按真实时间来源建时钟(可配合 vi.setSystemTime)", async () => {
    const now = vi.fn(() => new Date("2026-05-20T08:00:00+08:00"));
    view = await mount(
      <FakeClockProvider now={now}>
        <ClockProbe />
      </FakeClockProvider>,
    );
    expect(byTestId(view.host, "clock").textContent).toBe("2026-05-20");
    expect(now).toHaveBeenCalled();
  });
});

function PermissionProbe({ code }: { code: string }) {
  return <span data-test-id={`perm-${code}`}>{String(useHasPermission(code))}</span>;
}

describe("PermissionTestProvider", () => {
  it("默认全部允许", async () => {
    view = await mount(
      <PermissionTestProvider>
        <PermissionProbe code="order.edit" />
      </PermissionTestProvider>,
    );
    expect(byTestId(view.host, "perm-order.edit").textContent).toBe("true");
  });

  it("granted 只放行列出的权限码", async () => {
    view = await mount(
      <PermissionTestProvider granted={["order.view"]}>
        <PermissionProbe code="order.view" />
        <PermissionProbe code="order.edit" />
      </PermissionTestProvider>,
    );
    expect(byTestId(view.host, "perm-order.view").textContent).toBe("true");
    expect(byTestId(view.host, "perm-order.edit").textContent).toBe("false");
  });

  it("granted 内容变化时重新判定,顺序不同视为相同", async () => {
    view = await mount(
      <PermissionTestProvider granted={["order.view"]}>
        <PermissionProbe code="order.edit" />
      </PermissionTestProvider>,
    );
    expect(byTestId(view.host, "perm-order.edit").textContent).toBe("false");
    await view.rerender(
      <PermissionTestProvider granted={["order.edit", "order.view"]}>
        <PermissionProbe code="order.edit" />
      </PermissionTestProvider>,
    );
    expect(byTestId(view.host, "perm-order.edit").textContent).toBe("true");
    await view.rerender(
      <PermissionTestProvider granted={[]}>
        <PermissionProbe code="order.edit" />
      </PermissionTestProvider>,
    );
    expect(byTestId(view.host, "perm-order.edit").textContent).toBe("false");
  });

  it("has 优先于 granted,且变化时跟随", async () => {
    const deny = () => false;
    view = await mount(
      <PermissionTestProvider has={deny} granted={["order.edit"]}>
        <PermissionProbe code="order.edit" />
      </PermissionTestProvider>,
    );
    expect(byTestId(view.host, "perm-order.edit").textContent).toBe("false");
    await view.rerender(
      <PermissionTestProvider has={() => true}>
        <PermissionProbe code="order.edit" />
      </PermissionTestProvider>,
    );
    expect(byTestId(view.host, "perm-order.edit").textContent).toBe("true");
  });
});

describe("resetDemoIdentity", () => {
  it("清存储并回到默认身份", () => {
    const identity = createDemoIdentity({
      storageKey: "test.testing.role",
      defaultRole: "sales",
      roles: [
        { key: "sales", label: "业务员" },
        { key: "finance", label: "财务" },
      ],
    });
    identity.set("finance");
    expect(identity.current()).toBe("finance");

    resetDemoIdentity(identity);

    expect(identity.current()).toBe("sales");
    expect(window.localStorage.getItem("test.testing.role")).toBeNull();
  });
});
