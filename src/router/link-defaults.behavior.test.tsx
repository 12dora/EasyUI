// @vitest-environment happy-dom
/**
 * User risk: 宿主挂了 EasyRouterProvider,列表行 / 统计卡 / 返回按钮 / 时间线 / 品牌位仍渲染原生 <a>
 * 整页刷新;或宿主显式 renderLink 被 Provider 抢走;或没传 labels 的组件读屏名字为空、
 * 跟不上 UiLocaleProvider 的语言。
 */
import { act, type ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { EnterpriseBrandSlot } from "../enterprise/brand-slot";
import { ChartCard } from "../primitives/chart-card";
import { ConfirmAction } from "../primitives/confirm-action";
import { List, ListRow } from "../primitives/list-row";
import { PageHeader } from "../primitives/page-header";
import { Delta, StatCard } from "../primitives/stat-card";
import { Timeline } from "../primitives/timeline";
import { UiLocaleProvider } from "../ui-locale";
import { EasyRouterProvider, renderRouterLink, type RouterLinkProps } from "./router";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

async function render(node: ReactNode) {
  view = await mount(node);
  return view.host;
}

function HostLink(props: RouterLinkProps) {
  return (
    <a href={props.href} className={props.className} data-test-id={props.testId} data-part={props["data-part"]} data-host-link="true">
      {props.children}
    </a>
  );
}

function hostLinks(host: ParentNode): HTMLAnchorElement[] {
  return Array.from(host.querySelectorAll<HTMLAnchorElement>("a[data-host-link]"));
}

describe("没传 renderLink 的链接走 EasyRouterProvider", () => {
  it("ListRow / StatCard / PageHeader 返回 / Timeline / 品牌位都渲染宿主 Link", async () => {
    const host = await render(
      <EasyRouterProvider router={{ Link: HostLink }}>
        <List>
          <ListRow title="订单" href="/app/orders/1" />
        </List>
        <StatCard label="待审批" value={3} href="/app/approvals" />
        <PageHeader title="详情" back={{ href: "/app/orders", label: "返回列表", testId: "back" }} />
        <Timeline items={[{ key: "a", title: "提交", href: "/app/log/a" }]} />
        <EnterpriseBrandSlot href="/app" title="示例应用" testId="brand" />
      </EasyRouterProvider>,
    );
    const hrefs = hostLinks(host).map((link) => link.getAttribute("href"));
    expect(hrefs).toEqual(["/app/orders/1", "/app/approvals", "/app/orders", "/app/log/a", "/app"]);
    expect(host.querySelector("[data-part='list-row-link']")?.getAttribute("data-host-link")).toBe("true");
    expect(byTestId(host, "back").getAttribute("data-host-link")).toBe("true");
  });

  it("没挂 Provider:原生 <a>,ListRow 仍带 data-part", async () => {
    const host = await render(
      <List>
        <ListRow title="订单" href="/app/orders/1" />
      </List>,
    );
    const link = host.querySelector("[data-part='list-row-link']");
    expect(link?.tagName).toBe("A");
    expect(link?.getAttribute("href")).toBe("/app/orders/1");
  });

  it("显式 renderLink 优先于 Provider", async () => {
    const host = await render(
      <EasyRouterProvider router={{ Link: HostLink }}>
        <StatCard
          label="待审批"
          value={3}
          href="/app/approvals"
          renderLink={({ href, children }) => (
            <a href={href} data-test-id="own">
              {children}
            </a>
          )}
        />
      </EasyRouterProvider>,
    );
    expect(byTestId(host, "own").getAttribute("data-host-link")).toBeNull();
  });

  it("renderRouterLink:active 写 aria-current,ariaLabel 写 aria-label", async () => {
    const host = await render(<>{renderRouterLink({ href: "/x", testId: "x", active: true, ariaLabel: "首页", children: "x" }, "nav")}</>);
    const link = byTestId(host, "x");
    expect(link.getAttribute("aria-current")).toBe("page");
    expect(link.getAttribute("aria-label")).toBe("首页");
    expect(link.dataset.part).toBe("nav");
  });
});

describe("labels 可缺省,按 locale → UiLocaleProvider → 中文 补齐", () => {
  it("ChartCard:无 Provider 中文,Provider en 英文,labels 逐键覆盖", async () => {
    const host = await render(
      <>
        <ChartCard title="t" error testId="zh">
          {null}
        </ChartCard>
        <UiLocaleProvider locale="en">
          <ChartCard title="t" error onRetry={() => undefined} labels={{ retry: "Reload" }} testId="en">
            {null}
          </ChartCard>
        </UiLocaleProvider>
      </>,
    );
    expect(byTestId(host, "zh").textContent).toContain("加载失败");
    expect(byTestId(host, "en").textContent).toContain("Failed to load");
    expect(byTestId(host, "en").textContent).toContain("Reload");
  });

  it("ConfirmAction:不给 labels 也有确认 / 取消", async () => {
    await render(<ConfirmAction open onClose={() => undefined} title="删除" onConfirm={() => undefined} testId="ca" />);
    await act(async () => {});
    const buttons = Array.from(document.body.querySelectorAll("button")).map((button) => button.textContent);
    expect(buttons).toContain("确认");
    expect(buttons).toContain("取消");
  });

  it("Delta:缺省读屏方向,组件 locale 优先", async () => {
    const host = await render(
      <>
        <Delta value={0.05} caption="较上月" testId="zh" />
        <UiLocaleProvider locale="zh-CN">
          <Delta value={-0.05} caption="vs last month" locale="en" testId="en" />
        </UiLocaleProvider>
      </>,
    );
    expect(byTestId(host, "zh").querySelector(".sr-only")?.textContent).toContain("上升");
    expect(byTestId(host, "en").querySelector(".sr-only")?.textContent).toContain("Down");
  });
});
