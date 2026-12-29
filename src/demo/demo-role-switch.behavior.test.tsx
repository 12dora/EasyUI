// @vitest-environment happy-dom
/**
 * 用户风险：切换器显示的身份与实际不符、切换后宿主没机会清缓存 / 回首页，或服务端渲染与
 * 本机存储不一致引起水合告警。
 */
import { act } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, change, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { subscribeAsyncData, type AsyncDataEvent } from "../data/async-data-cache";
import { DemoRoleSwitch, useDemoRole } from "./demo-role-switch";
import { DEMO_ROLE_SWITCH_LABEL_CATALOG } from "./demo-role-switch-labels";
import { useCrossTabDemoRole, type CrossTabDemoRoleOptions } from "./use-cross-tab-demo-role";
import { createDemoIdentity, type DemoRoleInfo } from "./identity";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Role = "sales" | "manager" | "finance";

const ROLES: readonly DemoRoleInfo<Role>[] = [
  { key: "sales", label: "业务员", description: "华东一组 · 王小明" },
  { key: "manager", label: "销售主管", description: "华东一组 · 张三" },
  { key: "finance", label: "财务" },
];

const KEY = "test.demo.switch";

function makeIdentity() {
  return createDemoIdentity({ storageKey: KEY, roles: ROLES, defaultRole: "sales" });
}

function selectOf(host: ParentNode): HTMLSelectElement {
  return byTestId(host, "demo-role-switch-select") as HTMLSelectElement;
}

let view: MountedView | null = null;

let cacheEvents: AsyncDataEvent[] = [];
let stopCache: (() => void) | null = null;

beforeEach(() => {
  cacheEvents = [];
  stopCache = subscribeAsyncData((event) => cacheEvents.push(event));
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  stopCache?.();
  window.localStorage.clear();
});

function otherTabWrites(value: string) {
  window.localStorage.setItem(KEY, value);
  return act(async () => {
    window.dispatchEvent(new StorageEvent("storage", { key: KEY, newValue: value }));
  });
}

describe("useDemoRole", () => {
  it("服务端快照固定默认身份，即使存储里是别的身份", () => {
    window.localStorage.setItem(KEY, "finance");
    const identity = makeIdentity();
    function Probe() {
      return <span>{useDemoRole(identity)}</span>;
    }
    expect(renderToString(<Probe />)).toContain("sales");
  });

  it("客户端读存储并随切换重画", async () => {
    window.localStorage.setItem(KEY, "manager");
    const identity = makeIdentity();
    function Probe() {
      return <span data-test-id="probe">{useDemoRole(identity)}</span>;
    }
    view = await mount(<Probe />);
    expect(byTestId(view.host, "probe").textContent).toBe("manager");
    await act(async () => identity.set("finance"));
    expect(byTestId(view.host, "probe").textContent).toBe("finance");
  });
});

describe("DemoRoleSwitch", () => {
  it("渲染可见标签、全部身份选项与说明提示", async () => {
    view = await mount(<DemoRoleSwitch identity={makeIdentity()} labels={{ label: "演示身份" }} />);
    const root = byTestId(view.host, "demo-role-switch");
    expect(root.getAttribute("data-part")).toBe("demo-role-switch");
    const label = root.querySelector("label");
    expect(label?.textContent).toBe("演示身份");
    expect(label?.className).toContain("text-caption");
    const select = selectOf(view.host);
    expect(label?.getAttribute("for")).toBe(select.id);
    const options = Array.from(select.options);
    expect(options.map((o) => o.textContent)).toEqual(["业务员", "销售主管", "财务"]);
    expect(options[0]?.title).toBe("华东一组 · 王小明");
    expect(select.value).toBe("sales");
    expect(select.title).toBe("华东一组 · 王小明");
  });

  it("resetOnSwitch=false:只调用 set 并回调 onSwitched,不清缓存不跳转", async () => {
    const identity = makeIdentity();
    const onSwitched = vi.fn();
    const navigate = vi.fn();
    const setSpy = vi.spyOn(identity, "set");
    view = await mount(
      <DemoRoleSwitch identity={identity} labels={{ label: "演示身份" }} onSwitched={onSwitched} resetOnSwitch={false} navigate={navigate} />,
    );
    const select = selectOf(view.host);
    select.value = "manager";
    await change(select);
    expect(setSpy).toHaveBeenCalledWith("manager");
    expect(onSwitched).toHaveBeenCalledWith("manager");
    expect(window.localStorage.getItem(KEY)).toBe("manager");
    expect(selectOf(view.host).value).toBe("manager");
    expect(navigate).not.toHaveBeenCalled();
    expect(cacheEvents).toEqual([]);
  });

  it("选回当前身份不触发切换", async () => {
    const identity = makeIdentity();
    const onSwitched = vi.fn();
    view = await mount(<DemoRoleSwitch identity={identity} labels={{ label: "演示身份" }} onSwitched={onSwitched} />);
    await change(selectOf(view.host));
    expect(onSwitched).not.toHaveBeenCalled();
  });

  it("支持自定义 testId 与 className", async () => {
    view = await mount(<DemoRoleSwitch identity={makeIdentity()} labels={{ label: "演示身份" }} testId="app-role" className="ml-2" />);
    const root = byTestId(view.host, "app-role");
    expect(root.className).toContain("ml-2");
    expect(byTestId(view.host, "app-role-select").tagName).toBe("SELECT");
  });

  it("crossTab=false:其他标签页切换身份后只重画,不重载", async () => {
    const reload = vi.fn();
    view = await mount(<DemoRoleSwitch identity={makeIdentity()} labels={{ label: "演示身份" }} crossTab={false} reload={reload} />);
    await otherTabWrites("finance");
    expect(selectOf(view.host).value).toBe("finance");
    expect(reload).not.toHaveBeenCalled();
  });
});

describe("DemoRoleSwitch 默认文案", () => {
  it("不给 labels 时默认中文", async () => {
    view = await mount(<DemoRoleSwitch identity={makeIdentity()} />);
    expect(view.host.querySelector("label")?.textContent).toBe("演示身份");
  });

  it("locale=en 取英文默认文案;labels 逐键覆盖", async () => {
    view = await mount(<DemoRoleSwitch identity={makeIdentity()} locale="en" />);
    expect(view.host.querySelector("label")?.textContent).toBe(DEMO_ROLE_SWITCH_LABEL_CATALOG.en.label);
    await view.rerender(<DemoRoleSwitch identity={makeIdentity()} locale="en" labels={{ label: "Persona" }} />);
    expect(view.host.querySelector("label")?.textContent).toBe("Persona");
    await view.rerender(<DemoRoleSwitch identity={makeIdentity()} locale="en" labels={{}} />);
    expect(view.host.querySelector("label")?.textContent).toBe(DEMO_ROLE_SWITCH_LABEL_CATALOG.en.label);
  });
});

describe("DemoRoleSwitch compact", () => {
  it("紧凑模式:根节点按内容定宽(上限 96px),标签仅读屏可见且仍关联下拉框", async () => {
    view = await mount(<DemoRoleSwitch identity={makeIdentity()} compact />);
    const root = byTestId(view.host, "demo-role-switch");
    const classes = root.className.split(/\s+/);
    expect(classes).toEqual(expect.arrayContaining(["w-auto", "max-w-24", "shrink-0"]));
    expect(classes).not.toContain("w-24");
    const select = selectOf(view.host).className.split(/\s+/);
    expect(select).toContain("w-auto");
    expect(select).not.toContain("w-full");
    const label = root.querySelector("[data-part=demo-role-switch-label]");
    expect(label?.className).toBe("sr-only");
    expect(label?.getAttribute("for")).toBe(selectOf(view.host).id);
  });

  it("默认非紧凑:标签可见、根节点不固定宽度", async () => {
    view = await mount(<DemoRoleSwitch identity={makeIdentity()} />);
    const root = byTestId(view.host, "demo-role-switch");
    expect(root.className).not.toContain("w-24");
    expect(selectOf(view.host).className.split(/\s+/)).toContain("w-full");
    expect(root.querySelector("label")?.className).not.toContain("sr-only");
  });
});

describe("DemoRoleSwitch 切换后重置(默认)", () => {
  it("依次:写入身份 → 清缓存(不重取)→ onReset → onSwitched → 跳到 /", async () => {
    const identity = makeIdentity();
    const calls: string[] = [];
    stopCache?.();
    stopCache = subscribeAsyncData((event) => calls.push(`cache:${JSON.stringify(event)}`));
    const navigate = vi.fn((href: string) => calls.push(`navigate:${href}:${identity.current()}`));
    view = await mount(
      <DemoRoleSwitch
        identity={identity}
        onReset={() => calls.push("reset")}
        onSwitched={(key) => calls.push(`switched:${key}`)}
        navigate={navigate}
      />,
    );
    const select = selectOf(view.host);
    select.value = "finance";
    await change(select);
    expect(calls).toEqual(['cache:{"kind":"clear","refetch":false}', "reset", "switched:finance", "navigate:/:finance"]);
  });

  it("homeHref 自定义跳转地址", async () => {
    const navigate = vi.fn();
    view = await mount(<DemoRoleSwitch identity={makeIdentity()} homeHref="/en/app" navigate={navigate} />);
    const select = selectOf(view.host);
    select.value = "manager";
    await change(select);
    expect(navigate).toHaveBeenCalledWith("/en/app");
  });

  it("homeHref=null 原地重载", async () => {
    const navigate = vi.fn();
    const reload = vi.fn();
    view = await mount(<DemoRoleSwitch identity={makeIdentity()} homeHref={null} navigate={navigate} reload={reload} />);
    const select = selectOf(view.host);
    select.value = "manager";
    await change(select);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(navigate).not.toHaveBeenCalled();
  });

  it("默认用 window.location.assign 跳转", async () => {
    const assign = vi.spyOn(window.location, "assign").mockImplementation(() => undefined);
    try {
      view = await mount(<DemoRoleSwitch identity={makeIdentity()} />);
      const select = selectOf(view.host);
      select.value = "manager";
      await change(select);
      expect(assign).toHaveBeenCalledWith("/");
    } finally {
      assign.mockRestore();
    }
  });
});

describe("DemoRoleSwitch 跨标签页(默认挂载)", () => {
  it("其他标签页换了身份:清缓存 → onReset → 重载", async () => {
    const reload = vi.fn();
    const onReset = vi.fn();
    view = await mount(<DemoRoleSwitch identity={makeIdentity()} onReset={onReset} reload={reload} />);
    await otherTabWrites("finance");
    expect(cacheEvents).toEqual([{ kind: "clear", refetch: false }]);
    expect(onReset).toHaveBeenCalledTimes(1);
    expect(reload).toHaveBeenCalledTimes(1);
  });
});

describe("useCrossTabDemoRole(外壳层单独挂载)", () => {
  function Shell({ identity, options }: { identity: ReturnType<typeof makeIdentity>; options: CrossTabDemoRoleOptions }) {
    useCrossTabDemoRole(identity, options);
    return null;
  }

  it("本页自己切换(CustomEvent)不重载;之后别的标签页写入同一身份也不重载", async () => {
    const identity = makeIdentity();
    const reload = vi.fn();
    view = await mount(<Shell identity={identity} options={{ reload }} />);
    await act(async () => identity.set("manager"));
    await otherTabWrites("manager");
    expect(reload).not.toHaveBeenCalled();
    await otherTabWrites("finance");
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("无关存储键不触发;整个存储被清空(key=null)且身份变了才重载", async () => {
    window.localStorage.setItem(KEY, "manager");
    const identity = makeIdentity();
    const reload = vi.fn();
    view = await mount(<Shell identity={identity} options={{ reload }} />);
    await act(async () => {
      window.dispatchEvent(new StorageEvent("storage", { key: "other.key", newValue: "x" }));
    });
    expect(reload).not.toHaveBeenCalled();
    window.localStorage.clear();
    await act(async () => {
      window.dispatchEvent(new StorageEvent("storage", { key: null }));
    });
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("enabled=false 不监听", async () => {
    const reload = vi.fn();
    view = await mount(<Shell identity={makeIdentity()} options={{ reload, enabled: false }} />);
    await otherTabWrites("finance");
    expect(reload).not.toHaveBeenCalled();
  });

  it("回调取最新值,重渲染不丢监听", async () => {
    const identity = makeIdentity();
    const first = vi.fn();
    const second = vi.fn();
    const reload = vi.fn();
    view = await mount(<Shell identity={identity} options={{ reload, onReset: first }} />);
    await view.rerender(<Shell identity={identity} options={{ reload, onReset: second }} />);
    await otherTabWrites("finance");
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
