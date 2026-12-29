// @vitest-environment happy-dom
/**
 * 用户风险:有未保存改动时点侧栏,宿主弹「要离开吗」——
 * 如果被拦下的点击仍记了导航意图,选中标记 / 进度条先跳到目标;用户选「留下」后标记停在没去的页面上,
 * 8 秒后卡住兜底(`stuckFallback: "fullLoad"`)还会整页跳到用户刚拒绝的地址。
 * 规则只有一条:拦截先 `preventDefault()`(Provider 在 window 捕获阶段做,先于链接与外壳的 `onNavigate`),
 * 确认后由 Provider 记意图 + 经路由跳转。这里宿主什么都不包:缺省 `renderLink`(NavIntentLink)+ 库自己的
 * `UnsavedChangesProvider`(`linkGuard` 缺省开),验两条路径。
 */
import { act, useState, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { UnsavedChangesProvider, useUnsavedChanges } from "../primitives/unsaved-changes";
import type { LeaveConfirmRequest } from "../primitives/unsaved-changes-dialog";
import { NAV_INTENT_TIMEOUT_MS, useNavIntent } from "./nav-intent";
import { NavIntentProvider } from "./nav-intent-context";
import type { NavModel } from "./nav-model";
import { Sidebar } from "./Sidebar";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ORDERS = "/app/orders";
const CUSTOMERS = "/app/customers";

function modelFor(path: string): NavModel {
  return {
    groups: [
      {
        key: "main",
        nodes: [
          { kind: "link", link: { key: "orders", label: "订单", href: ORDERS, active: path === ORDERS, testId: "nav-orders" } },
          { kind: "link", link: { key: "customers", label: "客户", href: CUSTOMERS, active: path === CUSTOMERS, testId: "nav-customers" } },
        ],
      },
    ],
  };
}

/** 一直脏着的表单。 */
function DirtyForm() {
  useUnsavedChanges(true);
  return null;
}

/** 确认界面:两个按钮直接结算(不依赖对话框动画)。 */
function renderConfirm(request: LeaveConfirmRequest): ReactNode {
  if (!request.open) return null;
  return (
    <div>
      <button type="button" data-test-id="stay" onClick={request.stay}>
        留下
      </button>
      <button type="button" data-test-id="leave" onClick={request.leave}>
        离开
      </button>
    </div>
  );
}

interface Spies {
  intents: string[];
  pushes: string[];
  assign: (href: string) => void;
}

/** 宿主:useNavIntent 驱动选中,侧栏用缺省链接 —— 不自己包任何拦截,站内链接由 UnsavedChangesProvider 守。 */
function NavShell({ spies }: { spies: Spies }) {
  const [pathname] = useState(ORDERS);
  const nav = useNavIntent(pathname, { assign: spies.assign });
  const record = (href: string) => {
    spies.intents.push(href);
    nav.onIntent(href);
  };
  return (
    <NavIntentProvider onIntent={record}>
      <UnsavedChangesProvider historyGuard={false} navigate={(href) => spies.pushes.push(href)} renderConfirm={renderConfirm}>
        <DirtyForm />
        <Sidebar
          model={modelFor(nav.path)}
          openPanelId={null}
          onOpenPanel={() => undefined}
          onBack={() => undefined}
          labels={{ navLabel: "主导航", backToMain: "返回" }}
          testId="sidebar"
        />
      </UnsavedChangesProvider>
    </NavIntentProvider>
  );
}

function stubWideViewport(): void {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }),
  });
}

let view: MountedView | null = null;

beforeEach(() => {
  stubWideViewport();
  vi.useFakeTimers();
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.useRealTimers();
  window.localStorage.clear();
});

async function mountGuarded(): Promise<{ spies: Spies; host: HTMLElement }> {
  const spies: Spies = { intents: [], pushes: [], assign: vi.fn() };
  view = await mount(<NavShell spies={spies} />);
  return { spies, host: view.host };
}

async function plainClick(element: HTMLElement): Promise<void> {
  await act(async () => {
    element.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 }));
  });
}

function marker(host: HTMLElement, testId: string): string | null {
  return byTestId(host, testId).getAttribute("aria-current");
}

describe("未保存守卫 × 导航意图", () => {
  it("拦下的点击 → 留下:不记意图、选中标记不动、卡住兜底不整页跳转", async () => {
    const { spies, host } = await mountGuarded();
    await plainClick(byTestId(host, "nav-customers"));
    // 确认框开着时标记仍在原页。
    expect(byTestId(document.body, "stay")).toBeTruthy();
    expect(spies.intents).toEqual([]);
    expect(marker(host, "nav-orders")).toBe("page");
    expect(marker(host, "nav-customers")).toBeNull();

    await plainClick(byTestId(document.body, "stay"));
    await act(async () => vi.advanceTimersByTime(NAV_INTENT_TIMEOUT_MS * 2));
    expect(spies.intents).toEqual([]);
    expect(spies.pushes).toEqual([]);
    expect(spies.assign).not.toHaveBeenCalled();
    expect(marker(host, "nav-orders")).toBe("page");
    expect(marker(host, "nav-customers")).toBeNull();
  });

  it("拦下的点击 → 离开:意图只记一次(确认后宿主记),标记挪到目标,路由跳转一次", async () => {
    const { spies, host } = await mountGuarded();
    await plainClick(byTestId(host, "nav-customers"));
    expect(spies.intents).toEqual([]);

    await plainClick(byTestId(document.body, "leave"));
    expect(spies.intents).toEqual([CUSTOMERS]);
    // 守卫交给 navigate 的是被点链接解析后的绝对地址。
    expect(spies.pushes).toEqual([new URL(CUSTOMERS, window.location.href).href]);
    expect(marker(host, "nav-customers")).toBe("page");
    expect(marker(host, "nav-orders")).toBeNull();
  });
});
