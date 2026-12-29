// @vitest-environment happy-dom
/**
 * User risk: 手机上点系统「返回」把填了一半的表单直接退掉。后退守卫的价值在三件事上:
 * 脏时拦得住、选「留下」后原地不动且仍受保护、编辑 / 保存循环与路由 replaceState 之后
 * 历史里不留多余记录(多压一条历史会让用户的返回键多按一次)。
 */
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi, type Mock, type MockInstance } from "vitest";

import { click, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { UnsavedChangesProvider, useUnsavedChanges } from "./unsaved-changes";
import { HISTORY_GUARD_LEAVE_TIMEOUT_MS, HISTORY_GUARD_RELEASE_MS } from "./unsaved-changes-history";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const MARK = "__easyLeaveGuard";
let view: MountedView | null = null;
let routerListener: Mock;
let pushSpy: MockInstance;
let backSpy: MockInstance;
let forwardSpy: MockInstance;
// happy-dom 不会真的遍历历史:这里留住原生 push / replace,供下面的内存历史栈使用。
const realPush = window.history.pushState.bind(window.history);
const realReplace = window.history.replaceState.bind(window.history);

async function sleep(ms: number): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
}

const flushRelease = () => sleep(HISTORY_GUARD_RELEASE_MS + 60);

beforeEach(() => {
  installReducedMotion(true);
  window.history.replaceState({ route: "page" }, "", "/form");
  // 模拟宿主路由:挂在 bubble 阶段,守卫截下的 popstate 它收不到。
  routerListener = vi.fn();
  window.addEventListener("popstate", routerListener);
  pushSpy = vi.spyOn(window.history, "pushState");
  backSpy = vi.spyOn(window.history, "back").mockImplementation(() => undefined);
  forwardSpy = vi.spyOn(window.history, "forward").mockImplementation(() => undefined);
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  await flushRelease();
  // 清理回退被 mock 掉,真实浏览器里会随之而来的那次 popstate 在这里补上,别让「吞一次」的标记漏进下一条用例。
  window.dispatchEvent(new PopStateEvent("popstate", { state: null }));
  window.removeEventListener("popstate", routerListener);
  vi.restoreAllMocks();
});

function Dirty({ dirty }: { dirty: boolean }) {
  useUnsavedChanges(dirty);
  return null;
}

function tree(dirty: boolean, historyGuard?: boolean): ReactNode {
  return (
    <UnsavedChangesProvider historyGuard={historyGuard} testId="unsaved-changes">
      <Dirty dirty={dirty} />
    </UnsavedChangesProvider>
  );
}

async function popstate(state: unknown = null): Promise<void> {
  await act(async () => {
    window.dispatchEvent(new PopStateEvent("popstate", { state }));
  });
}

function button(testId: string): HTMLElement {
  const element = document.body.querySelector(`[data-test-id='${testId}']`);
  if (!(element instanceof HTMLElement)) throw new Error(`Missing ${testId}`);
  return element;
}

const dialogCount = () => document.body.querySelectorAll("[role='dialog']").length;

describe("historyGuard 拦截", () => {
  it("干净时不压栈、不拦 popstate", async () => {
    view = await mount(tree(false));
    expect(pushSpy).not.toHaveBeenCalled();
    await popstate();
    expect(dialogCount()).toBe(0);
    expect(routerListener).toHaveBeenCalledTimes(1);
  });

  it("脏时压一条同址守卫记录,宿主 state 字段保留", async () => {
    view = await mount(tree(true));
    expect(pushSpy).toHaveBeenCalledTimes(1);
    expect(window.location.pathname).toBe("/form");
    expect(window.history.state).toEqual({ route: "page", [MARK]: true });
  });

  it("popstate 弹出确认框且不传给路由;留下后地址不变并补回守卫记录", async () => {
    view = await mount(tree(true));
    await popstate();
    expect(dialogCount()).toBe(1);
    expect(routerListener).not.toHaveBeenCalled();

    await click(button("unsaved-changes-stay"));

    // 留下 = 前进回守卫记录,不重压;前进带来的 popstate 路由收不到。
    expect(window.location.pathname).toBe("/form");
    expect(pushSpy).toHaveBeenCalledTimes(1);
    expect(forwardSpy).toHaveBeenCalledTimes(1);
    expect(backSpy).not.toHaveBeenCalled();
    await popstate({ route: "page", [MARK]: true });
    expect(routerListener).not.toHaveBeenCalled();
  });

  it("留下后前进回来的记录即使 state 被 router 换掉(记号丢失),后退照样被拦", async () => {
    view = await mount(tree(true));
    window.history.replaceState({ route: "fresh" }, "", "/form");
    await popstate();
    await click(button("unsaved-changes-stay"));
    await popstate({ route: "fresh" });
    expect(routerListener).not.toHaveBeenCalled();

    await popstate({ route: "page" });
    expect(dialogCount()).toBe(1);
  });

  it("前进没有发生(守卫记录被截断):超时后按此刻的地址压一条新守卫记录", async () => {
    view = await mount(tree(true));
    await popstate();
    await click(button("unsaved-changes-stay"));
    await sleep(HISTORY_GUARD_LEAVE_TIMEOUT_MS + 80);
    expect(pushSpy).toHaveBeenCalledTimes(2);
    expect(window.history.state).toEqual({ route: "page", [MARK]: true });
  });

  it("选「放弃改动」:仍在同一地址就多退一步,随后那次 popstate 放行给路由", async () => {
    view = await mount(tree(true));
    await popstate();
    await click(button("unsaved-changes-leave"));
    expect(backSpy).toHaveBeenCalledTimes(1);
    expect(routerListener).not.toHaveBeenCalled();

    await popstate();
    expect(routerListener).toHaveBeenCalledTimes(1);
    expect(dialogCount()).toBe(0);
  });

  it("选「放弃改动」时浏览器已落在别处:不再 back,把 popstate 补发给路由", async () => {
    view = await mount(tree(true));
    window.history.pushState({}, "", "/elsewhere");
    await popstate();
    await click(button("unsaved-changes-leave"));
    expect(backSpy).not.toHaveBeenCalled();
    expect(routerListener).toHaveBeenCalledTimes(1);
  });

  it("落回自己的守卫记录(带记号、地址没变)不拦", async () => {
    view = await mount(tree(true));
    await popstate({ route: "page", [MARK]: true });
    expect(dialogCount()).toBe(0);
    expect(routerListener).toHaveBeenCalledTimes(1);
  });

  it("页内 #锚点 前进 / 后退(只有 hash 不同)放行", async () => {
    view = await mount(tree(true));
    window.history.pushState({}, "", "/form#section");
    window.dispatchEvent(new HashChangeEvent("hashchange"));
    window.history.replaceState({}, "", "/form");
    await popstate({});
    expect(dialogCount()).toBe(0);
    expect(routerListener).toHaveBeenCalledTimes(1);
  });

  it("historyGuard={false}:不压栈、不监听", async () => {
    view = await mount(tree(true, false));
    expect(pushSpy).not.toHaveBeenCalled();
    await popstate();
    expect(dialogCount()).toBe(0);
    expect(routerListener).toHaveBeenCalledTimes(1);
  });

  it("卸载后摘掉监听", async () => {
    view = await mount(tree(true));
    await view.unmount();
    view = null;
    await flushRelease();
    // 第一次是清理回退自己带来的 popstate(被吞),之后监听已摘除:路由照常收到。
    window.dispatchEvent(new PopStateEvent("popstate", { state: null }));
    expect(routerListener).not.toHaveBeenCalled();
    window.dispatchEvent(new PopStateEvent("popstate", { state: null }));
    expect(dialogCount()).toBe(0);
    expect(routerListener).toHaveBeenCalledTimes(1);
  });
});

describe("historyGuard 边界", () => {
  it("确认进行中再连按后退:只有一个等待者,留下后只补一条记录", async () => {
    view = await mount(tree(true));
    await popstate();
    await popstate();
    expect(dialogCount()).toBe(1);
    expect(routerListener).not.toHaveBeenCalled();

    await click(button("unsaved-changes-stay"));
    expect(pushSpy).toHaveBeenCalledTimes(1);
    expect(forwardSpy).toHaveBeenCalledTimes(1);
  });

  it("「离开」时后退没发生(已是第一条记录):前进回守卫记录,守卫重新上膛", async () => {
    view = await mount(tree(true));
    await popstate();
    await click(button("unsaved-changes-leave"));
    await sleep(HISTORY_GUARD_LEAVE_TIMEOUT_MS + 80);
    expect(forwardSpy).toHaveBeenCalledTimes(1);
    await popstate({ route: "page", [MARK]: true });
    expect(routerListener).not.toHaveBeenCalled();

    await popstate();
    expect(dialogCount()).toBe(1);
    expect(routerListener).not.toHaveBeenCalled();
  });

  it("嵌套 Provider:共用一条守卫记录,一次后退只先问一个", async () => {
    view = await mount(
      <UnsavedChangesProvider testId="unsaved-changes">
        <Dirty dirty />
        <UnsavedChangesProvider testId="unsaved-changes">
          <Dirty dirty />
        </UnsavedChangesProvider>
      </UnsavedChangesProvider>,
    );
    expect(pushSpy).toHaveBeenCalledTimes(1);
    await popstate();
    expect(dialogCount()).toBe(1);
    await click(button("unsaved-changes-stay"));
    expect(dialogCount()).toBe(0);
    expect(pushSpy).toHaveBeenCalledTimes(1);
    expect(forwardSpy).toHaveBeenCalledTimes(1);
  });
});

describe("historyGuard 清理", () => {
  it("变干净:仍站在守卫记录上就回退一步,并吞掉那次 popstate", async () => {
    view = await mount(tree(true));
    await view.rerender(tree(false));
    await flushRelease();
    expect(backSpy).toHaveBeenCalledTimes(1);

    await popstate();
    expect(routerListener).not.toHaveBeenCalled();
    expect(dialogCount()).toBe(0);
  });

  it("router 把 history.state 整个 replace 掉(记号丢失)后,清理仍只回退一步", async () => {
    view = await mount(tree(true));
    window.history.replaceState({}, "", window.location.href);
    await view.rerender(tree(false));
    await flushRelease();
    expect(backSpy).toHaveBeenCalledTimes(1);
  });

  it("记号被清掉后后退照样被拦", async () => {
    view = await mount(tree(true));
    window.history.replaceState({}, "", window.location.href);
    await popstate({ route: "page" });
    expect(dialogCount()).toBe(1);
  });

  it("编辑 / 保存循环:每次压一条就回退一条,历史净增为零", async () => {
    view = await mount(tree(false));
    for (let i = 0; i < 3; i += 1) {
      await view.rerender(tree(true));
      await view.rerender(tree(false));
      await flushRelease();
    }
    expect(pushSpy).toHaveBeenCalledTimes(3);
    expect(backSpy).toHaveBeenCalledTimes(3);
  });

  it("变干净后立刻又变脏:复用同一条守卫记录,不压也不退", async () => {
    view = await mount(tree(true));
    await view.rerender(tree(false));
    await view.rerender(tree(true));
    await flushRelease();
    expect(pushSpy).toHaveBeenCalledTimes(1);
    expect(backSpy).not.toHaveBeenCalled();
  });

  it("路由已跳到别的地址:不回退(不撤销那次跳转),守卫记录留在原处", async () => {
    view = await mount(tree(true));
    window.history.pushState({}, "", "/next-page");
    await view.rerender(tree(false));
    await flushRelease();
    expect(backSpy).not.toHaveBeenCalled();
  });
});

describe("historyGuard 脏表单期间 router.replace 换了地址", () => {
  type Entry = { url: string; state: unknown };
  let stack: Entry[];
  let index: number;

  const snapshot = (): Entry => ({ url: window.location.href, state: window.history.state });

  /** 内存历史栈:back / forward 真的移动位置、还原那条记录的地址与 state,并异步补发 popstate。 */
  function installStack(): void {
    realReplace({ route: "before" }, "", "/before");
    stack = [snapshot()];
    realPush({ route: "page" }, "", "/new");
    stack.push(snapshot());
    index = 1;
    pushSpy.mockImplementation((state, _title, url) => {
      realPush(state, "", url as string);
      stack.splice(index + 1);
      stack.push(snapshot());
      index += 1;
    });
    vi.spyOn(window.history, "replaceState").mockImplementation((state, _title, url) => {
      realReplace(state, "", url as string);
      stack[index] = snapshot();
    });
    const traverse = (delta: number) => {
      const next = index + delta;
      if (next < 0 || next >= stack.length) return;
      index = next;
      realReplace(stack[index].state, "", stack[index].url);
      const state = stack[index].state;
      setTimeout(() => window.dispatchEvent(new PopStateEvent("popstate", { state })), 0);
    };
    backSpy.mockImplementation(() => traverse(-1));
    forwardSpy.mockImplementation(() => traverse(1));
  }

  async function userBack(): Promise<void> {
    await act(async () => {
      window.history.back();
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
  }

  beforeEach(installStack);

  it("留下:前进回守卫记录,地址栏与页面一致(/new → /123/edit),历史不增,再后退仍被拦", async () => {
    view = await mount(tree(true));
    expect(stack).toHaveLength(3);
    window.history.replaceState({ route: "edit" }, "", "/123/edit");

    await userBack();
    expect(dialogCount()).toBe(1);
    expect(window.location.pathname).toBe("/new");
    await click(button("unsaved-changes-stay"));
    await sleep(20);

    expect(window.location.pathname).toBe("/123/edit");
    expect(stack).toHaveLength(3);
    expect(pushSpy).toHaveBeenCalledTimes(1);
    expect(routerListener).not.toHaveBeenCalled();

    await userBack();
    expect(dialogCount()).toBe(1);
  });

  it("留下:?tab=1 → ?tab=2 之后停在 ?tab=2,不会把旧查询串写回当前页", async () => {
    window.history.replaceState({ route: "page" }, "", "/form?tab=1");
    view = await mount(tree(true));
    window.history.replaceState({ route: "page" }, "", "/form?tab=2");
    await userBack();
    await click(button("unsaved-changes-stay"));
    await sleep(20);
    expect(window.location.search).toBe("?tab=2");
    expect(pushSpy).toHaveBeenCalledTimes(1);
  });

  it("离开:换过地址后仍多退一步,那次 popstate 放行给路由", async () => {
    view = await mount(tree(true));
    window.history.replaceState({ route: "edit" }, "", "/123/edit");
    await userBack();
    await click(button("unsaved-changes-leave"));
    await sleep(20);
    expect(window.location.pathname).toBe("/before");
    expect(routerListener).toHaveBeenCalledTimes(1);
  });

  it("变干净:换过地址(记号也丢了)的守卫记录照样认得,只回退一步并吞掉 popstate", async () => {
    view = await mount(tree(true));
    window.history.replaceState({ route: "edit" }, "", "/123/edit");
    await view.rerender(tree(false));
    await flushRelease();
    await sleep(20);
    expect(backSpy).toHaveBeenCalledTimes(1);
    expect(window.location.pathname).toBe("/new");
    expect(routerListener).not.toHaveBeenCalled();
  });
});

describe("historyGuard 与「保存并离开」", () => {
  /** 页面登记自己的「保存并离开」。 */
  function SavingDirty({ dirty, onSave }: { dirty: boolean; onSave: () => Promise<boolean> }) {
    useUnsavedChanges(dirty, { save: onSave });
    return null;
  }

  function SaveTree({ dirty, onSave }: { dirty: boolean; onSave: () => Promise<boolean> }) {
    return (
      <UnsavedChangesProvider testId="unsaved-changes">
        <SavingDirty dirty={dirty} onSave={onSave} />
      </UnsavedChangesProvider>
    );
  }

  it("后退 → 保存成功(页面随之变干净)→ 补完那次后退,popstate 放行给路由", async () => {
    let markClean: () => Promise<void> = async () => undefined;
    const onSave = async () => {
      await markClean();
      return true;
    };
    view = await mount(<SaveTree dirty onSave={onSave} />);
    const mounted = view;
    markClean = () => mounted.rerender(<SaveTree dirty={false} onSave={onSave} />);
    await popstate();
    await click(button("unsaved-changes-save"));
    await sleep(0);
    expect(backSpy).toHaveBeenCalledTimes(1);
    expect(forwardSpy).not.toHaveBeenCalled();

    await popstate();
    expect(routerListener).toHaveBeenCalledTimes(1);
    await flushRelease();
    expect(backSpy).toHaveBeenCalledTimes(1);
  });

  it("后退 → 保存失败:前进回守卫记录,仍受保护", async () => {
    view = await mount(<SaveTree dirty onSave={async () => false} />);
    await popstate();
    await click(button("unsaved-changes-save"));
    await sleep(0);
    expect(forwardSpy).toHaveBeenCalledTimes(1);
    expect(backSpy).not.toHaveBeenCalled();
  });
});
