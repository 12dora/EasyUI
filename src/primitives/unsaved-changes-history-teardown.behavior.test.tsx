// @vitest-environment happy-dom
/**
 * User risk: 脏表单卸载后守卫的清理计时落到页面(或测试环境)拆除之后,会访问不存在的 window。
 * 清理由「释放 → 清理回退 → 吞一次 popstate 的超时」三步串成;这里钉住:卸载当下监听还在,
 * 整条计时链走完才摘净,走完之后守卫可以在同一个 window 上重新装上监听。
 */
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";

import { installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { UnsavedChangesProvider, useUnsavedChanges } from "./unsaved-changes";
import { drainHistoryGuard } from "./unsaved-changes-history-test-support";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
let addSpy: MockInstance;
let removeSpy: MockInstance;

beforeEach(() => {
  installReducedMotion(true);
  window.history.replaceState({ route: "page" }, "", "/form");
  vi.spyOn(window.history, "back").mockImplementation(() => undefined);
  addSpy = vi.spyOn(window, "addEventListener");
  removeSpy = vi.spyOn(window, "removeEventListener");
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  await drainHistoryGuard();
  vi.restoreAllMocks();
});

function Dirty() {
  useUnsavedChanges(true);
  return null;
}

const popstateCalls = (spy: MockInstance) => spy.mock.calls.filter((call) => call[0] === "popstate").length;

describe("历史守卫的卸载收尾", () => {
  it("卸载当下 popstate 监听还在;计时链走完后才摘净", async () => {
    view = await mount(
      <UnsavedChangesProvider>
        <Dirty />
      </UnsavedChangesProvider>,
    );
    expect(popstateCalls(addSpy)).toBe(1);

    await view.unmount();
    view = null;
    expect(popstateCalls(removeSpy)).toBe(0);

    await drainHistoryGuard();
    expect(popstateCalls(removeSpy)).toBe(1);
  });

  it("走完之后同一个 window 上可以重新装上监听", async () => {
    const first = await mount(
      <UnsavedChangesProvider>
        <Dirty />
      </UnsavedChangesProvider>,
    );
    await first.unmount();
    await drainHistoryGuard();
    expect(popstateCalls(addSpy)).toBe(popstateCalls(removeSpy));

    view = await mount(
      <UnsavedChangesProvider>
        <Dirty />
      </UnsavedChangesProvider>,
    );
    expect(popstateCalls(addSpy)).toBe(popstateCalls(removeSpy) + 1);
  });
});
