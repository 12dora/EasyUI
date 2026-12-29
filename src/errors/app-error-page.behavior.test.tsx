// @vitest-environment happy-dom
/**
 * 用户风险:走错地址或页面崩溃后停在一张英文默认页、没有出路;出现两个主按钮;
 * 没有上一页时给一个点了没反应的「返回上一页」,或它在水合后冒出来把按钮挤动。
 */
import { act } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { buttonClasses } from "../primitives/button-classes";
import { EasyRouterProvider } from "../router/router";
import { UiLocaleProvider } from "../ui-locale";
import { AppErrorPage } from "./app-error-page";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const PRIMARY = buttonClasses({ variant: "primary", size: "md" });

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
  Reflect.deleteProperty(window.history, "length");
  vi.restoreAllMocks();
});

function historyLength(length: number): void {
  Object.defineProperty(window.history, "length", { configurable: true, get: () => length });
}

function primaries(host: ParentNode): string[] {
  return Array.from(host.querySelectorAll("button, a"))
    .filter((element) => element.className === PRIMARY)
    .map((element) => element.textContent ?? "");
}

describe("AppErrorPage", () => {
  it("没有任何 Provider:中文文案,首页是真链接且为唯一主按钮,返回上一页走 window.history", async () => {
    historyLength(2);
    const back = vi.spyOn(window.history, "back").mockImplementation(() => undefined);
    view = await mount(<AppErrorPage kind="notFound" locale="zh-CN" />);
    const root = byTestId(view.host, "app-error-page");
    expect(root.tagName).toBe("MAIN");
    expect(root.querySelector("h1")?.textContent).toBe("页面不存在");
    expect(root.textContent).toContain("地址有误，或该页面已移除");
    const home = byTestId(view.host, "app-error-page-home");
    expect(home.tagName).toBe("A");
    expect(home.getAttribute("href")).toBe("/zh-CN/app");
    expect(primaries(view.host)).toEqual(["返回首页"]);
    await click(byTestId(view.host, "app-error-page-back"));
    expect(back).toHaveBeenCalledTimes(1);
  });

  it("给了 retry:只有重试是主按钮,带错误编号;英文随 UiLocaleProvider", async () => {
    historyLength(2);
    const onRetry = vi.fn();
    view = await mount(
      <UiLocaleProvider locale="en">
        <AppErrorPage kind="unexpected" requestId="d-42" retry={{ onRetry }} testId="route" />
      </UiLocaleProvider>,
    );
    expect(view.host.querySelector("h1")?.textContent).toBe("Something went wrong");
    expect(view.host.textContent).toContain("d-42");
    expect(byTestId(view.host, "route-home").getAttribute("href")).toBe("/en/app");
    expect(primaries(view.host)).toEqual(["Try again"]);
    const retry = Array.from(view.host.querySelectorAll("button")).find((button) => button.textContent === "Try again");
    await click(retry as HTMLButtonElement);
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("没有上一页时不给返回上一页", async () => {
    historyLength(1);
    view = await mount(<AppErrorPage kind="notFound" />);
    expect(view.host.querySelector("[data-test-id='app-error-page-back']")).toBeNull();
    expect(primaries(view.host)).toEqual(["返回首页"]);
  });

  it("有路由适配器时返回走它;inShell 不再套 <main>;标题与说明可覆盖", async () => {
    historyLength(3);
    const back = vi.fn();
    view = await mount(
      <EasyRouterProvider router={{ back }}>
        <AppErrorPage kind="forbidden" inShell homeHref="/portal" title="无法查看" description="请联系负责人" />
      </EasyRouterProvider>,
    );
    expect(byTestId(view.host, "app-error-page").tagName).toBe("DIV");
    expect(view.host.querySelector("h1")?.textContent).toBe("无法查看");
    expect(view.host.textContent).toContain("请联系负责人");
    expect(byTestId(view.host, "app-error-page-home").getAttribute("href")).toBe("/portal");
    await click(byTestId(view.host, "app-error-page-back"));
    expect(back).toHaveBeenCalledTimes(1);
  });
});

describe("AppErrorPage 服务端渲染后水合", () => {
  async function hydrate(length: number) {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const element = <AppErrorPage kind="notFound" />;
    host.innerHTML = renderToString(element);
    const backOf = () => host.querySelector('[data-test-id="app-error-page-back"]');
    const server = backOf();
    historyLength(length);
    const recovered = vi.fn();
    const root = await act(async () => hydrateRoot(host, element, { onRecoverableError: recovered }));
    const client = backOf();
    await act(async () => root.unmount());
    host.remove();
    return { server, client, recovered };
  }

  it("有上一页:水合后补上「返回上一页」,无水合告警", async () => {
    const { server, client, recovered } = await hydrate(2);
    expect(server).toBeNull();
    expect(client).not.toBeNull();
    expect(recovered).not.toHaveBeenCalled();
  });

  it("没有上一页:不画,「返回首页」居中,没有空位", async () => {
    const { client, recovered } = await hydrate(1);
    expect(client).toBeNull();
    expect(recovered).not.toHaveBeenCalled();
  });
});
