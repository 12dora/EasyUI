// @vitest-environment happy-dom
/**
 * 用户风险:整卡可点的卡片里放了「开始」「版本」之类的内部操作,结果点操作也打开了卡片、
 * 出现 `<a>` 套 `<a>`、鼠标点完留下一圈蓝框、长标题的截断把拉伸层裁掉只剩标题能点 ——
 * 这些都不会报错。这里钉住:标题是唯一的拉伸目标,操作层在其上,焦点环只认键盘焦点且画在卡片根上。
 */
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { EasyRouterProvider } from "../router";
import { Card, CardAction, CardBody, CardFooter, CardHeader, CardTitleLink, type CardLinkArgs } from "./card";
import { StatCard } from "./stat-card";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

async function render(node: ReactNode): Promise<MountedView> {
  view = await mount(node);
  return view;
}

function partOf(host: ParentNode, part: string): HTMLElement {
  const element = host.querySelector(`[data-part='${part}']`);
  if (!(element instanceof HTMLElement)) throw new Error(`Missing [data-part='${part}']`);
  return element;
}

function classesOf(element: Element): string[] {
  return element.className.split(/\s+/);
}

const RING = [
  "isolate",
  "has-[[data-part=card-title-link]>:focus-visible]:outline-2",
  "has-[[data-part=card-title-link]>:focus-visible]:outline-offset-2",
  "has-[[data-part=card-title-link]>:focus-visible]:outline-[rgb(var(--amber))]",
];

const STRETCH = ["after:absolute", "after:inset-0", "after:content-['']", "outline-none!"];

afterEach(async () => {
  await view?.unmount();
  view = null;
});

function ruleCard(extra: { href?: string; onClick?: () => void; renderLink?: (args: CardLinkArgs) => ReactNode } = {}) {
  return (
    <Card {...extra} interactive testId="tile">
      <CardHeader title={"很长的规则名称".repeat(10)} titleAs="h3" toolbar={<button type="button">筛选</button>} actions={[{ key: "edit", label: "编辑" }]} />
      <CardBody>
        说明文字
        <CardAction as="span" testId="body-action">
          <button type="button">收藏</button>
        </CardAction>
      </CardBody>
      <CardFooter align="between">
        <span>v3</span>
        <a href="/rules/1/versions">版本</a>
      </CardFooter>
    </Card>
  );
}

describe("Card href:拉伸链接", () => {
  it("标题渲染为拉伸链接(默认 RouterLink),链接内没有其他 <a>,操作链接也不在标题链接里", async () => {
    const { host } = await render(ruleCard({ href: "/rules/1" }));
    const card = byTestId(host, "tile");
    expect(card.dataset.clickable).toBe("link");
    const link = byTestId(host, "tile-link");
    expect(link.tagName).toBe("A");
    expect(link.getAttribute("href")).toBe("/rules/1");
    expect(classesOf(link)).toEqual(expect.arrayContaining(STRETCH));
    expect(link.querySelector("a")).toBeNull();
    expect(partOf(card, "card-title").contains(link)).toBe(true);
    const versions = host.querySelector("a[href='/rules/1/versions']");
    expect(versions?.parentElement?.closest("a")).toBeNull();
    expect(card.querySelectorAll("a")).toHaveLength(2);
  });

  it("截断在链接内层 span 上,链接本身不截断(::after 不被裁切)", async () => {
    const { host } = await render(ruleCard({ href: "/rules/1" }));
    const link = byTestId(host, "tile-link");
    expect(classesOf(link)).not.toContain("truncate");
    expect(classesOf(link)).not.toContain("overflow-hidden");
    expect(classesOf(partOf(link, "card-title-text"))).toContain("truncate");
  });

  it("焦点环:卡片根上只认标题目标的 :focus-visible(不用 focus-within);可与 interactive 同用", async () => {
    const { host } = await render(ruleCard({ href: "/rules/1" }));
    const card = byTestId(host, "tile");
    expect(classesOf(card)).toEqual(expect.arrayContaining([...RING, "relative", "easy-lift", "overflow-clip"]));
    expect(card.className).not.toContain("focus-within");
    expect(partOf(card, "card-title-link").firstElementChild).toBe(byTestId(host, "tile-link"));
  });

  it("操作层:标题带 toolbar 与操作、正文 CardAction 抬到拉伸层之上;页脚只有可交互后代接点击,纯文字与空白点穿到拉伸层", async () => {
    const { host } = await render(ruleCard({ href: "/rules/1" }));
    expect(classesOf(partOf(host, "card-trailing"))).toContain("ml-auto");
    expect(classesOf(partOf(host, "card-toolbar"))).toEqual(expect.arrayContaining(["relative", "z-10", "pointer-events-none"]));
    expect(classesOf(partOf(host, "card-action"))).toEqual(expect.arrayContaining(["relative", "z-10", "pointer-events-none"]));
    const bodyAction = byTestId(host, "body-action");
    expect(bodyAction.tagName).toBe("SPAN");
    expect(classesOf(bodyAction)).toEqual(expect.arrayContaining(["relative", "z-10"]));
    const footer = partOf(host, "card-footer");
    expect(classesOf(footer)).toEqual(
      expect.arrayContaining(["*:relative", "*:z-10", "*:pointer-events-none", "[&_:is(a,button,input,select,textarea,summary,label,[role=button],[tabindex])]:pointer-events-auto"]),
    );
    expect(classesOf(footer)).not.toContain("z-10");
  });

  it("操作按钮不在标题链接内(点它不冒泡到链接);点标题经宿主 navigate 跳转", async () => {
    const navigate = vi.fn();
    const { host } = await render(<EasyRouterProvider router={{ navigate }}>{ruleCard({ href: "/rules/1" })}</EasyRouterProvider>);
    const edit = partOf(host, "card-action").querySelector("button");
    if (!edit) throw new Error("缺少操作按钮");
    await click(edit);
    expect(navigate).not.toHaveBeenCalled();
    await click(byTestId(host, "tile-link"));
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate.mock.calls[0]?.[0]).toBe("/rules/1");
  });

  it("renderLink 收到拉伸 class、测试 id 与链接行为字段", async () => {
    const renderLink = vi.fn(({ href, className, children, testId }: CardLinkArgs) => (
      <a data-router-link href={href} className={className} data-test-id={testId}>
        {children}
      </a>
    ));
    const { host } = await render(
      <Card href="/rules/2" renderLink={renderLink} prefetch={false} testId="tile">
        <CardHeader title="规则" />
      </Card>,
    );
    const args = renderLink.mock.calls[0]?.[0];
    expect(args?.prefetch).toBe(false);
    expect(args?.testId).toBe("tile-link");
    expect(args?.className.split(" ")).toEqual(expect.arrayContaining(STRETCH));
    expect(host.querySelector("a[data-router-link]")?.getAttribute("href")).toBe("/rules/2");
  });
});

describe("CardBody scroll", () => {
  it("可点卡片里滚动正文抬到拉伸层之上;不滚动的正文与不可点卡片不抬层", async () => {
    const { host } = await render(
      <>
        <Card href="/a" testId="a">
          <CardHeader title="A" />
          <CardBody scroll>long</CardBody>
        </Card>
        <Card href="/b" testId="b">
          <CardHeader title="B" />
          <CardBody>short</CardBody>
        </Card>
        <Card testId="c">
          <CardBody scroll>plain</CardBody>
        </Card>
      </>,
    );
    expect(classesOf(partOf(byTestId(host, "a"), "card-body"))).toEqual(expect.arrayContaining(["overflow-y-auto", "relative", "z-10"]));
    expect(classesOf(partOf(byTestId(host, "b"), "card-body"))).not.toContain("z-10");
    expect(classesOf(partOf(byTestId(host, "c"), "card-body"))).not.toContain("z-10");
  });
});

describe("Card onClick:拉伸按钮", () => {
  it("没有 href 时标题是原生 button(Enter / 空格由浏览器触发),点击调用 onClick", async () => {
    const onClick = vi.fn();
    const { host } = await render(ruleCard({ onClick }));
    expect(byTestId(host, "tile").dataset.clickable).toBe("button");
    const button = byTestId(host, "tile-link");
    expect(button.tagName).toBe("BUTTON");
    expect(button.getAttribute("type")).toBe("button");
    expect(classesOf(button)).toEqual(expect.arrayContaining(STRETCH));
    await click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});

describe("CardTitleLink:标题不是 CardHeader 的卡片", () => {
  it("可点卡片里自排标题也成为拉伸目标,与 CardHeader 同一实现", async () => {
    const { host } = await render(
      <Card href="/courses/1" testId="tile">
        <h3 className="m-0 text-card-title">
          <CardTitleLink truncate={false}>课程名称</CardTitleLink>
        </h3>
        <CardFooter>
          <button type="button">开始</button>
        </CardFooter>
      </Card>,
    );
    const link = byTestId(host, "tile-link");
    expect(link.getAttribute("href")).toBe("/courses/1");
    expect(classesOf(partOf(link, "card-title-text"))).not.toContain("truncate");
    expect(classesOf(byTestId(host, "tile"))).toEqual(expect.arrayContaining(RING));
  });

  it("不可点的卡片里只是标题文字:没有链接、没有抬层与焦点环 class", async () => {
    const { host } = await render(
      <Card testId="tile">
        <CardHeader title="只读" actions={[{ key: "a", label: "a" }]} />
        <CardTitleLink>正文标题</CardTitleLink>
        <CardFooter>foot</CardFooter>
      </Card>,
    );
    const card = byTestId(host, "tile");
    expect(card.querySelector("a")).toBeNull();
    expect(card.querySelector("[data-part='card-title-link']")).toBeNull();
    expect(card.dataset.clickable).toBeUndefined();
    expect(card.className).not.toContain("isolate");
    expect(classesOf(partOf(card, "card-action"))).not.toContain("z-10");
    expect(partOf(card, "card-footer").className).not.toContain("z-10");
  });

  it("嵌套在可点卡片里的普通 Card 不继承点击目标", async () => {
    const { host } = await render(
      <Card href="/a" testId="outer">
        <CardHeader title="外层" />
        <CardAction>
          <Card testId="inner">
            <CardHeader title="内层" />
          </Card>
        </CardAction>
      </Card>,
    );
    expect(byTestId(host, "inner").querySelector("a")).toBeNull();
  });
});

describe("家族 A 不变", () => {
  it("StatCard href 仍是整块包成链接,没有拉伸层", async () => {
    const { host } = await render(<StatCard label="待审批" value={3} href="/approvals" aria-label="待审批 3 条" />);
    const link = host.querySelector("a");
    expect(link?.className).not.toContain("after:inset-0");
    expect(host.querySelector("[data-part='card-title-link']")).toBeNull();
  });
});
