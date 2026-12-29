// @vitest-environment happy-dom
/**
 * User risk: 宿主想对密集列表关掉预取、或让某个链接不滚动 / 替换历史 / 新窗口打开,
 * 但库内链接入口(renderRouterLink、Button href、列表行、菜单项、页签、拆分按钮)把这些字段吞掉,
 * 宿主只能给所有库内链接一刀切改缺省;或原生 <a> 被写上无效的 prefetch 属性。
 */
import { type ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, click, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { MenuButton, SplitButton } from "../primitives/action-menu";
import { Button } from "../primitives/button";
import { List, ListRow } from "../primitives/list-row";
import { TabList } from "../primitives/tabs";
import { EasyRouterProvider, renderRouterLink, type RouterLinkProps } from "./router";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
const hostLinkProps: RouterLinkProps[] = [];

afterEach(async () => {
  await view?.unmount();
  view = null;
  hostLinkProps.length = 0;
});

async function render(node: ReactNode) {
  view = await mount(node);
  return view.host;
}

function HostLink(props: RouterLinkProps) {
  hostLinkProps.push(props);
  return (
    <a href={props.href} role={props.role} className={props.className} data-test-id={props.testId} data-part={props["data-part"]} data-host-link="true">
      {props.children}
    </a>
  );
}

function withHost(node: ReactNode) {
  return <EasyRouterProvider router={{ Link: HostLink }}>{node}</EasyRouterProvider>;
}

function propsOf(testId: string): RouterLinkProps | undefined {
  return hostLinkProps.filter((props) => props.testId === testId).at(-1);
}

describe("链接行为字段原样转交宿主 Link", () => {
  it("renderRouterLink 转交 prefetch / scroll / replace / target / rel;未给的字段不出现", async () => {
    await render(
      withHost(
        <>
          {renderRouterLink({ href: "/a", testId: "full", children: "a", prefetch: false, scroll: false, replace: true, target: "_blank", rel: "noopener" })}
          {renderRouterLink({ href: "/b", testId: "bare", children: "b" })}
        </>,
      ),
    );
    expect(propsOf("full")).toMatchObject({ prefetch: false, scroll: false, replace: true, target: "_blank", rel: "noopener" });
    const bare = propsOf("bare");
    for (const key of ["prefetch", "scroll", "replace", "target", "rel"]) expect(bare && key in bare).toBe(false);
  });

  it("Button href 转交 prefetch / scroll", async () => {
    await render(
      withHost(
        <Button href="/app/new" prefetch={false} scroll={false} testId="btn">
          新建
        </Button>,
      ),
    );
    expect(propsOf("btn")).toMatchObject({ href: "/app/new", prefetch: false, scroll: false });
  });

  it("ListRow / 页签 / 菜单项显式 prefetch={false} 到达宿主 Link", async () => {
    const host = await render(
      withHost(
        <>
          <List>
            <ListRow title="订单" href="/app/orders/1" prefetch={false} testId="row" />
          </List>
          <TabList idBase="t" aria-label="视图" activeKey="a" onSelect={() => undefined} tabs={[{ key: "a", label: "全部", href: "/app/a", prefetch: false, testId: "tab-a" }]} />
          <MenuButton items={[{ key: "open", label: "打开", href: "/app/open", prefetch: false, testId: "menu-open" }]} testId="more">
            更多
          </MenuButton>
        </>,
      ),
    );
    expect(hostLinkProps.find((props) => props.href === "/app/orders/1")?.prefetch).toBe(false);
    expect(propsOf("tab-a")?.prefetch).toBe(false);
    await click(byTestId(host, "more"));
    expect(hostLinkProps.find((props) => props.href === "/app/open")?.prefetch).toBe(false);
  });

  it("没挂宿主 Link 时原生 <a> 不写 prefetch 属性", async () => {
    const host = await render(renderRouterLink({ href: "/a", testId: "native", children: "a", prefetch: true, scroll: false }));
    const anchor = byTestId(host, "native");
    expect(anchor.tagName).toBe("A");
    expect(anchor.hasAttribute("prefetch")).toBe(false);
  });
});

describe("SplitButton 主动作链接", () => {
  it("主动作有 href 时是链接并转交行为字段;下拉半边仍打开菜单", async () => {
    const host = await render(
      withHost(
        <SplitButton href="/app/exams/new" target="_blank" prefetch={false} items={[{ key: "import", label: "导入" }]} testId="create">
          新建
        </SplitButton>,
      ),
    );
    const primary = byTestId(host, "create");
    expect(primary.tagName).toBe("A");
    expect(primary.getAttribute("href")).toBe("/app/exams/new");
    expect(primary.getAttribute("data-part")).toBe("split-button-primary");
    expect(propsOf("create")).toMatchObject({ target: "_blank", prefetch: false });
    const toggle = byTestId(host, "create-more");
    expect(toggle.tagName).toBe("BUTTON");
    expect(toggle.getAttribute("aria-haspopup")).toBe("menu");
    await click(toggle);
    expect(document.querySelector("[data-test-id='create-more-menu']")).not.toBeNull();
  });

  it("action={null} 隐藏主动作链接;disabled 时链接不带 href", async () => {
    const host = await render(
      <>
        <SplitButton href="/app/a" action={null} items={[{ key: "x", label: "导入" }]} testId="hidden">
          新建
        </SplitButton>
        <SplitButton href="/app/b" disabled items={[{ key: "x", label: "导入" }]} testId="off">
          新建
        </SplitButton>
      </>,
    );
    expect(host.querySelector("[data-test-id='hidden']")).toBeNull();
    const off = byTestId(host, "off");
    expect(off.tagName).toBe("A");
    expect(off.hasAttribute("href")).toBe(false);
    expect(off.getAttribute("aria-disabled")).toBe("true");
  });
});

describe("Button 链接模式的状态属性与按钮模式一致", () => {
  it("受阻链接(blockedReason / 主动作被拒有原因)仍有 href,但带 aria-disabled;宿主 Link 也收到", async () => {
    const host = await render(
      <>
        <Button href="/app/a" blockedReason="本期已锁账" testId="native-blocked">
          新建
        </Button>
        {withHost(
          <SplitButton href="/app/b" action={{ allowed: false, reason: "无新建权限" }} items={[{ key: "x", label: "导入" }]} testId="split-blocked">
            新建
          </SplitButton>,
        )}
        <Button href="/app/c" testId="native-ok">
          新建
        </Button>
      </>,
    );
    const blocked = byTestId(host, "native-blocked");
    expect(blocked.getAttribute("href")).toBe("/app/a");
    expect(blocked.getAttribute("aria-disabled")).toBe("true");
    expect(propsOf("split-blocked")?.["aria-disabled"]).toBe(true);
    expect(byTestId(host, "native-ok").hasAttribute("aria-disabled")).toBe(false);
  });

  it("加载中的链接带 aria-busy", async () => {
    const host = await render(
      <Button href="/app/a" busy testId="busy">
        新建
      </Button>,
    );
    const busy = byTestId(host, "busy");
    expect(busy.getAttribute("aria-busy")).toBe("true");
    expect(busy.getAttribute("aria-disabled")).toBe("true");
  });
});
