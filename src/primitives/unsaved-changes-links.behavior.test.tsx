// @vitest-environment happy-dom
/**
 * User risk: 编辑器里改了半天,点一下页面里的「返回列表」、面包屑或侧栏链接,草稿就没了 —— 以前只有宿主
 * 自己在文档上拦链接才问,漏一处就丢一次。Provider 现在自己守住站内链接:
 * 该拦的(普通点击、同源、换页)先问,「留下」原地不动、导航意图不记;「离开」经宿主路由跳转、意图只记一次;
 * 「保存并离开」保存成功才走。不该拦的(Ctrl / ⌘ / 中键 / 新窗口 / 下载 / 页内锚点 / 外站)一个都不碰。
 */
import { act, useState, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";

import { byTestId, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { EasyRouterProvider, type NavigateOptions } from "../router/router";
import { NavIntentProvider } from "../shell/nav-intent-context";
import { NavIntentLink } from "../shell/nav-intent-link";
import { UnsavedChangesProvider, useLeaveConfirmation, useUnsavedChanges, type UnsavedChangesProviderProps } from "./unsaved-changes";
import type { LeaveTask } from "./unsaved-changes-dialog";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
let navigate: Mock<(href: string, options?: NavigateOptions) => void>;
let intents: string[];
/** 冒泡到 window 末尾时这次点击是否已被拦下;顺手 preventDefault,happy-dom 不真的跳页。 */
let lastPrevented: boolean | null;

function recordDefault(event: MouseEvent): void {
  lastPrevented = event.defaultPrevented;
  event.preventDefault();
}

beforeEach(() => {
  installReducedMotion(true);
  window.history.replaceState(null, "", "/app/orders/7/edit");
  navigate = vi.fn();
  intents = [];
  lastPrevented = null;
  window.addEventListener("click", recordDefault);
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  window.removeEventListener("click", recordDefault);
  vi.restoreAllMocks();
});

interface PageProps {
  dirty?: boolean;
  save?: LeaveTask;
  discard?: boolean;
}

/** 编辑页:登记脏来源(可带自己的保存),页内有若干链接。 */
function EditorPage({ dirty = true, save, discard }: PageProps) {
  useUnsavedChanges(dirty, { save, discard });
  return (
    <div>
      <a href="/app/orders" data-test-id="back">
        返回列表
      </a>
      <a href="/app/orders/7/edit?tab=items" data-test-id="tab">
        明细
      </a>
      <a href="#notes" data-test-id="anchor">
        备注
      </a>
      <a href="/app/orders" target="_blank" data-test-id="blank">
        新窗口
      </a>
      <a href="/files/7.pdf" download data-test-id="download">
        下载
      </a>
      <a href="https://other.example.com/x" data-test-id="external">
        外站
      </a>
      <a href="/app/customers?from=7#top" data-test-id="customers">
        <span data-test-id="customers-label">客户</span>
      </a>
    </div>
  );
}

function tree(page: ReactNode, props: Partial<UnsavedChangesProviderProps> = {}): ReactNode {
  return (
    <NavIntentProvider onIntent={(href) => intents.push(href)}>
      <UnsavedChangesProvider locale="zh-CN" historyGuard={false} navigate={navigate} testId="guard" {...props}>
        {page}
      </UnsavedChangesProvider>
    </NavIntentProvider>
  );
}

async function linkClick(element: Element, init: MouseEventInit = {}): Promise<void> {
  await act(async () => {
    element.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0, ...init }));
  });
}

async function press(testId: string): Promise<void> {
  await linkClick(byTestId(document.body, testId));
}

/** 守卫重新跳转的目标(第一个参数,被点链接解析后的绝对地址);`options` 另由专门的用例断言。 */
const abs = (path: string) => new URL(path, window.location.href).href;
const navigatedTo = () => navigate.mock.calls.map((call) => call[0]);

const dialogOpen = () => document.body.querySelector("[role='dialog']") !== null;

describe("站内链接:留下 / 离开", () => {
  it("脏时普通点击被拦下并弹确认;留下:不跳转、不记意图", async () => {
    view = await mount(tree(<EditorPage />));
    await press("back");
    expect(lastPrevented).toBe(true);
    expect(dialogOpen()).toBe(true);

    await press("guard-stay");
    expect(navigate).not.toHaveBeenCalled();
    expect(intents).toEqual([]);
  });

  it("离开:经 navigate 跳到站内相对地址(带查询串与锚点),意图只记一次", async () => {
    view = await mount(tree(<EditorPage />));
    // 点在链接里的子元素上也认得出链接。
    await press("customers-label");
    await press("guard-leave");
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigatedTo()).toEqual([abs("/app/customers?from=7#top")]);
    expect(intents).toEqual(["/app/customers?from=7#top"]);
  });

  it("导航链接(NavIntentLink):被拦下的点击不记意图,确认离开后由守卫记一次", async () => {
    view = await mount(
      tree(
        <>
          <EditorPage />
          <NavIntentLink href="/app/customers" testId="nav-customers">
            客户
          </NavIntentLink>
        </>,
      ),
    );
    await press("nav-customers");
    expect(intents).toEqual([]);
    await press("guard-leave");
    expect(intents).toEqual(["/app/customers"]);
    expect(navigatedTo()).toEqual([abs("/app/customers")]);
  });

  it("没给 navigate:走 EasyRouterProvider 的路由", async () => {
    const routerNavigate = vi.fn();
    view = await mount(
      <EasyRouterProvider router={{ navigate: routerNavigate }}>
        {tree(<EditorPage />, { navigate: undefined })}
      </EasyRouterProvider>,
    );
    await press("back");
    await press("guard-leave");
    expect(routerNavigate).toHaveBeenCalledTimes(1);
    expect(routerNavigate.mock.calls[0][0]).toBe(abs("/app/orders"));
  });
});

describe("站内链接:保存并离开", () => {
  it("保存成功才跳转", async () => {
    let finish!: (ok: boolean) => void;
    const save = vi.fn(() => new Promise<boolean>((resolve) => (finish = resolve)));
    view = await mount(tree(<EditorPage save={save} />));
    await press("back");
    await press("guard-save");
    expect(save).toHaveBeenCalledTimes(1);
    expect(navigate).not.toHaveBeenCalled();
    await act(async () => finish(true));
    expect(navigatedTo()).toEqual([abs("/app/orders")]);
    expect(intents).toEqual(["/app/orders"]);
  });

  it("保存失败:留在本页,不跳转", async () => {
    view = await mount(tree(<EditorPage save={async () => false} />));
    await press("back");
    await press("guard-save");
    await act(async () => undefined);
    expect(navigate).not.toHaveBeenCalled();
    expect(intents).toEqual([]);
  });

  it("保存途中页面变干净(来源注销):仍按确认跳转", async () => {
    function SavingPage() {
      const [dirty, setDirty] = useState(true);
      return (
        <EditorPage
          dirty={dirty}
          save={async () => {
            setDirty(false);
            return true;
          }}
        />
      );
    }
    view = await mount(tree(<SavingPage />));
    await press("back");
    await press("guard-save");
    await act(async () => undefined);
    expect(navigatedTo()).toEqual([abs("/app/orders")]);
  });

  it("discard: false:确认框没有「放弃」", async () => {
    view = await mount(tree(<EditorPage save={() => true} discard={false} />));
    await press("back");
    expect(document.body.querySelector("[data-test-id='guard-leave']")).toBeNull();
    expect(document.body.querySelector("[data-test-id='guard-save']")).not.toBeNull();
  });
});

describe("不该拦的点击一律放行", () => {
  const passes: Array<[string, string, MouseEventInit]> = [
    ["Ctrl 点击(新标签页)", "back", { ctrlKey: true }],
    ["⌘ 点击", "back", { metaKey: true }],
    ["Shift 点击(新窗口)", "back", { shiftKey: true }],
    ["中键", "back", { button: 1 }],
    ["target=_blank", "blank", {}],
    ["download", "download", {}],
    ["页内锚点", "anchor", {}],
    ["外站(交给 beforeunload)", "external", {}],
  ];

  for (const [name, testId, init] of passes) {
    it(name, async () => {
      view = await mount(tree(<EditorPage />));
      await linkClick(byTestId(view.host, testId), init);
      expect(lastPrevented).toBe(false);
      expect(dialogOpen()).toBe(false);
    });
  }

  it("干净时不拦", async () => {
    view = await mount(tree(<EditorPage dirty={false} />));
    await press("back");
    expect(lastPrevented).toBe(false);
    expect(dialogOpen()).toBe(false);
  });

  it("linkGuard 函数:`?tab=` 切页签不算离开", async () => {
    const sameDocument = (target: URL) => target.pathname !== window.location.pathname;
    view = await mount(tree(<EditorPage />, { linkGuard: sameDocument }));
    await press("tab");
    expect(lastPrevented).toBe(false);
    await press("back");
    expect(lastPrevented).toBe(true);
    expect(dialogOpen()).toBe(true);
  });

  it("linkGuard={false}:不拦链接", async () => {
    view = await mount(tree(<EditorPage />, { linkGuard: false }));
    await press("back");
    expect(lastPrevented).toBe(false);
    expect(dialogOpen()).toBe(false);
  });
});

describe("代码跳转(切换语言)走 confirmLeave", () => {
  function LocaleSwitch({ onSwitch }: { onSwitch: (locale: string) => void }) {
    const { confirmLeave } = useLeaveConfirmation();
    return (
      <button
        type="button"
        data-test-id="switch-en"
        onClick={() => {
          void confirmLeave().then((leave) => {
            if (leave) onSwitch("en");
          });
        }}
      >
        English
      </button>
    );
  }

  it("留下不切;离开才切;页面登记的保存同样可用", async () => {
    const onSwitch = vi.fn();
    view = await mount(
      tree(
        <>
          <EditorPage save={() => true} />
          <LocaleSwitch onSwitch={onSwitch} />
        </>,
      ),
    );
    await press("switch-en");
    await press("guard-stay");
    expect(onSwitch).not.toHaveBeenCalled();

    await press("switch-en");
    await press("guard-save");
    await act(async () => undefined);
    expect(onSwitch).toHaveBeenCalledWith("en");
    // 代码跳转由宿主自己跳,守卫不替它 navigate。
    expect(navigate).not.toHaveBeenCalled();
  });
});

describe("嵌套 Provider 与 beforeunload", () => {
  it("外壳与页面各有一个脏 Provider:一次点击依次询问,都同意才跳转一次", async () => {
    const inner = vi.fn();
    view = await mount(
      tree(
        <>
          <EditorPage />
          <UnsavedChangesProvider locale="zh-CN" historyGuard={false} navigate={inner} testId="inner">
            <EditorPage />
          </UnsavedChangesProvider>
        </>,
      ),
    );
    const backLinks = view.host.querySelectorAll("[data-test-id='back']");
    await linkClick(backLinks[0]);
    // 先问离页面最近的(React 先挂子组件的 effect,内层先登记)。
    await press("inner-leave");
    expect(inner).not.toHaveBeenCalled();
    await press("guard-leave");
    // 跳转交给第一个被问到的 Provider,且只跳一次。
    expect(inner).toHaveBeenCalledTimes(1);
    expect(navigate).not.toHaveBeenCalled();
  });

  it("确认离开后的整页跳转不再弹原生 beforeunload;新的草稿出现后重新上膛", async () => {
    const add = vi.spyOn(window, "addEventListener");
    view = await mount(tree(<EditorPage />));
    const handler = add.mock.calls.find((call) => call[0] === "beforeunload")?.[1] as (event: BeforeUnloadEvent) => void;
    const fire = () => {
      const event = { preventDefault: vi.fn(), returnValue: undefined } as unknown as BeforeUnloadEvent;
      handler(event);
      return event.preventDefault as Mock;
    };
    expect(fire()).toHaveBeenCalledTimes(1);

    await press("back");
    await press("guard-leave");
    expect(fire()).not.toHaveBeenCalled();

    await view.rerender(tree(<EditorPage dirty={false} />));
    await view.rerender(tree(<EditorPage />));
    const rearmed = add.mock.calls.filter((call) => call[0] === "beforeunload").at(-1)?.[1] as (event: BeforeUnloadEvent) => void;
    const event = { preventDefault: vi.fn(), returnValue: undefined } as unknown as BeforeUnloadEvent;
    rearmed(event);
    expect(event.preventDefault).toHaveBeenCalledTimes(1);
  });
});
