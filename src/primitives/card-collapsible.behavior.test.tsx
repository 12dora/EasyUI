// @vitest-environment happy-dom
/**
 * 用户风险：
 * 1. 审批记录卡需要把流程状态（「已生效」）与「查看」按钮并排放在标题栏最右侧，且状态不能收进「⋯」；
 * 2. 已生效的历史记录默认应折叠，点击标题区展开 / 收起，点击右侧状态或按钮不能误触折叠；收起时标题带无底线且不卸载重子树。
 */
import { useState, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { click, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { Badge } from "./badge";
import { Card, CardBody, CardFooter, CardHeader, markCardHeader, type CardHeaderProps } from "./card";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.restoreAllMocks();
});

/** 可折叠卡片的实现与标题带动作槽都按需分包:等占位都换成成品。 */
async function untilLoaded(host: HTMLElement): Promise<void> {
  const pending = () => host.querySelector("[data-part='card-collapse-toggle-placeholder'], [data-part='header-actions'][data-pending]") !== null;
  for (let attempt = 0; attempt < 150 && pending(); attempt++) await settle(15);
}

async function mountCard(node: ReactNode): Promise<MountedView> {
  const mounted = await mount(node);
  await untilLoaded(mounted.host);
  return mounted;
}

function makeRect(width: number): DOMRect {
  return { left: 0, top: 0, right: width, bottom: 24, width, height: 24, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
}

describe("CardHeader status — 最右侧状态槽", () => {
  it("status 渲染在 toolbar 之后、actions 紧左侧，垂直居中，且永远不收进「⋯」", async () => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      const part = this.getAttribute("data-part");
      if (part === "card-row") return makeRect(320);
      if (part === "card-toolbar") return makeRect(60);
      if (part === "card-status") return makeRect(64);
      if (part === "header-actions-measure-item") return makeRect(72);
      if (part === "header-actions-measure-menu") return makeRect(24);
      return makeRect(0);
    });

    view = await mountCard(
      <Card testId="status-card">
        <CardHeader
          title="审批记录"
          toolbar={<span data-test-id="tb">全部</span>}
          status={<Badge data-test-id="st">已生效</Badge>}
          actions={[
            { key: "view", label: "查看", variant: "outline", testId: "act-view" },
            { key: "export", label: "导出", testId: "act-export" },
            { key: "print", label: "打印", testId: "act-print" },
          ]}
        />
        <CardBody>审批时间线</CardBody>
      </Card>,
    );

    const row = view.host.querySelector<HTMLElement>("[data-part='card-row']")!;
    const children = Array.from(row.children).map((node) => node.getAttribute("data-part"));
    expect(children).toEqual(["card-heading", "card-trailing"]);
    const trailing = row.querySelector<HTMLElement>("[data-part='card-trailing']")!;
    expect(Array.from(trailing.children).map((node) => node.getAttribute("data-part"))).toEqual([
      "card-toolbar",
      "card-status",
      "card-action",
    ]);

    // 窄宽下 actions 折叠进「⋯」，但 status 始终可见在行内
    expect(view.host.querySelector("[data-part='card-status']")?.textContent).toContain("已生效");
    expect(view.host.querySelector("[data-part='header-actions']")?.getAttribute("data-visible")).toBe("0");
  });
});

describe("Card collapsible — 默认展开/收起、受控与无障碍", () => {
  it("缺省 defaultOpen=true：默认展开、有分隔线、点击标题切换收起且去掉底线，重子树保持挂载", async () => {
    const mountSpy = vi.fn();
    function HeavyChild() {
      const [count, setCount] = useState(0);
      return (
        <button
          type="button"
          data-test-id="heavy-counter"
          onClick={() => {
            mountSpy();
            setCount((n) => n + 1);
          }}
        >
          {count}
        </button>
      );
    }

    view = await mountCard(
      <Card collapsible testId="demo-card">
        <CardHeader title="审批记录" status={<span>已生效</span>} actions={[{ key: "view", label: "查看", testId: "hdr-view" }]} />
        <CardBody>
          <HeavyChild />
        </CardBody>
        <CardFooter>页脚</CardFooter>
      </Card>,
    );

    const card = view.host.querySelector<HTMLElement>("[data-test-id='demo-card']")!;
    const header = card.querySelector<HTMLElement>("[data-part='card-header']")!;
    const toggle = card.querySelector<HTMLButtonElement>("[data-test-id='demo-card-toggle']")!;
    const body = card.querySelector<HTMLElement>("[data-test-id='demo-card-body']")!;

    expect(card.getAttribute("data-collapsible")).toBe("true");
    expect(card.getAttribute("data-open")).toBe("true");
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    const panelId = toggle.getAttribute("aria-controls");
    expect(panelId).toBeTruthy();
    expect(card.querySelector(`#${CSS.escape(panelId!)}`)).not.toBeNull();
    expect(header.getAttribute("data-divider")).toBe("true");
    expect(body.getAttribute("data-open")).toBe("true");

    // 改子组件状态，折叠再展开后状态不丢（keepMounted）
    await click(card.querySelector("[data-test-id='heavy-counter']")!);
    expect(card.querySelector("[data-test-id='heavy-counter']")?.textContent).toBe("1");

    await click(toggle);
    expect(card.getAttribute("data-open")).toBe("false");
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(header.getAttribute("data-divider")).toBeNull();
    expect(body.getAttribute("data-open")).toBe("false");
    expect(body.getAttribute("aria-hidden")).toBe("true");
    expect(card.querySelector("[data-test-id='heavy-counter']")?.textContent).toBe("1");

    // 再次点击展开
    await click(toggle);
    expect(card.getAttribute("data-open")).toBe("true");
    expect(header.getAttribute("data-divider")).toBe("true");
    expect(card.querySelector("[data-test-id='heavy-counter']")?.textContent).toBe("1");
  });

  it("defaultOpen=false：初始收起无底线，点击 status / actions 不触发展开，按钮与键盘可正常切换", async () => {
    const viewClicked = vi.fn();
    const statusClicked = vi.fn();
    view = await mountCard(
      <Card collapsible defaultOpen={false} testId="closed-card">
        <CardHeader
          title="审批记录"
          status={
            <button type="button" data-test-id="status-btn" onClick={statusClicked}>
              已生效
            </button>
          }
          actions={[{ key: "view", label: "查看", variant: "outline", onSelect: viewClicked, testId: "act-view" }]}
        />
        <CardBody>审批意见明细</CardBody>
      </Card>,
    );

    const card = view.host.querySelector<HTMLElement>("[data-test-id='closed-card']")!;
    const toggle = card.querySelector<HTMLButtonElement>("[data-test-id='closed-card-toggle']")!;
    const header = card.querySelector<HTMLElement>("[data-part='card-header']")!;
    expect(card.getAttribute("data-open")).toBe("false");
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(header.getAttribute("data-divider")).toBeNull();

    // 点右侧按钮和状态都不展开卡片
    await click(card.querySelector("[data-test-id='act-view']")!);
    await click(card.querySelector("[data-test-id='status-btn']")!);
    expect(viewClicked).toHaveBeenCalledTimes(1);
    expect(statusClicked).toHaveBeenCalledTimes(1);
    expect(card.getAttribute("data-open")).toBe("false");

    // 按钮具备原生键盘可达性（type="button"，Enter / Space 触发 click）
    expect(toggle.type).toBe("button");
    await click(toggle);
    expect(card.getAttribute("data-open")).toBe("true");
    expect(header.getAttribute("data-divider")).toBe("true");
  });

  it("受控 open / onOpenChange：由外层驱动展开态", async () => {
    const changes: boolean[] = [];
    function Controlled() {
      const [open, setOpen] = useState(false);
      return (
        <Card
          collapsible
          open={open}
          onOpenChange={(next) => {
            changes.push(next);
            setOpen(next);
          }}
          testId="ctrl-card"
        >
          <CardHeader title="受控审批记录" />
          <CardBody>正文内容</CardBody>
        </Card>
      );
    }

    view = await mountCard(<Controlled />);
    const card = view.host.querySelector<HTMLElement>("[data-test-id='ctrl-card']")!;
    const toggle = card.querySelector<HTMLButtonElement>("[data-test-id='ctrl-card-toggle']")!;
    expect(card.getAttribute("data-open")).toBe("false");

    await click(toggle);
    expect(changes).toEqual([true]);
    expect(card.getAttribute("data-open")).toBe("true");

    await click(toggle);
    expect(changes).toEqual([true, false]);
    expect(card.getAttribute("data-open")).toBe("false");
  });
});

describe("Card collapsible — 标题不被挤省略", () => {
  it("披露按钮不带负外边距 / 内边距:标题格宽 = 箭头 + 间距 + 标题文字,宽裕时标题不省略", async () => {
    view = await mountCard(
      <Card collapsible testId="roomy">
        <CardHeader title="审批记录" status={<span>已生效</span>} />
        <CardBody>正文</CardBody>
      </Card>,
    );
    const title = view.host.querySelector<HTMLElement>("[data-part='card-title']")!;
    const toggle = view.host.querySelector<HTMLElement>("[data-part='card-collapse-toggle']")!;
    // 标题格里从标题元素到文字的每一层都不带负外边距(负外边距让标题格按「内容宽 − 8px」定宽,宽裕时也省略成「审批…」)
    const chain: HTMLElement[] = [];
    for (let node: HTMLElement | null = toggle; node && node !== title; node = node.parentElement) chain.push(node);
    chain.push(...Array.from(toggle.querySelectorAll<HTMLElement>("*")));
    for (const node of chain) {
      const classes = (node.getAttribute("class") ?? "").split(/\s+/);
      expect(classes.filter((name) => /^-m[xlrse]?-/.test(name))).toEqual([]);
    }
    const classes = toggle.className.split(/\s+/);
    expect(classes).toContain("p-0");
    expect(classes.some((name) => /^px-/.test(name))).toBe(false);
    // 标题格不截断(只有按钮内文字在真窄时省略),按钮最多占满标题格
    expect(title.querySelector("[data-part='card-title-text']")?.className).not.toContain("truncate");
    expect(classes).toContain("max-w-full");
  });
});

describe("Card collapsible — 包装的标题带与接线检查", () => {
  function ApprovalHeader(props: Pick<CardHeaderProps, "title" | "status">) {
    return <CardHeader title={props.title} status={props.status} />;
  }
  const MarkedHeader = markCardHeader(function MarkedHeader(props: Pick<CardHeaderProps, "title">) {
    return <CardHeader title={props.title} />;
  });

  it("宿主包装的 CardHeader 放在第一个位置:不标记也能正确切分并折叠", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    view = await mountCard(
      <Card collapsible defaultOpen={false} testId="wrapped">
        <ApprovalHeader title="审批记录" status={<span>已生效</span>} />
        <CardBody>审批明细</CardBody>
      </Card>,
    );
    const card = view.host.querySelector<HTMLElement>("[data-test-id='wrapped']")!;
    const toggle = card.querySelector<HTMLButtonElement>("[data-test-id='wrapped-toggle']")!;
    const body = card.querySelector<HTMLElement>("[data-test-id='wrapped-body']")!;
    expect(body.contains(toggle)).toBe(false);
    expect(body.textContent).toContain("审批明细");
    expect(toggle.getAttribute("aria-controls")).toBeTruthy();
    expect(body.getAttribute("data-open")).toBe("false");
    await click(toggle);
    expect(body.getAttribute("data-open")).toBe("true");
    await settle(50);
    expect(errors).not.toHaveBeenCalled();
  });

  it("包装组件不在第一个位置时用 markCardHeader 标记:其前后内容按标记切分", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    view = await mountCard(
      <Card collapsible testId="marked">
        <span data-test-id="lead">前置提示</span>
        <MarkedHeader title="审批记录" />
        <CardBody>审批明细</CardBody>
      </Card>,
    );
    const card = view.host.querySelector<HTMLElement>("[data-test-id='marked']")!;
    const body = card.querySelector<HTMLElement>("[data-test-id='marked-body']")!;
    const toggle = card.querySelector<HTMLButtonElement>("[data-test-id='marked-toggle']")!;
    expect(body.contains(toggle)).toBe(false);
    expect(body.contains(card.querySelector("[data-test-id='lead']"))).toBe(false);
    expect(body.textContent).toBe("审批明细");
    await click(toggle);
    expect(body.getAttribute("data-open")).toBe("false");
    await settle(50);
    expect(errors).not.toHaveBeenCalled();
  });

  it("开发环境:标题带被收进面板(未标记且不在第一个位置)与可折叠又给 href 报 error;没有正文只 warn 一次(且不写 aria-controls)", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const warns = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    function Loading({ tick }: { tick: number }) {
      return (
        <>
          <Card collapsible testId="buried">
            <span>前置提示</span>
            <ApprovalHeader title="审批记录" />
          </Card>
          <Card collapsible testId="no-body">
            <CardHeader title="只有标题" />
            {tick === 1 ? <CardBody>加载完的正文</CardBody> : null}
          </Card>
          <Card collapsible href="/somewhere" testId="with-href">
            <CardHeader title="可折叠又可点" />
            <CardBody>正文</CardBody>
          </Card>
        </>
      );
    }
    view = await mountCard(<Loading tick={0} />);
    // 接线检查按需加载:等报完
    for (let attempt = 0; attempt < 100 && (errors.mock.calls.length < 2 || warns.mock.calls.length < 1); attempt++) await settle(15);
    // 正文随加载出现又消失:同一张卡不重复 warn
    await view.rerender(<Loading tick={1} />);
    await settle(30);
    await view.rerender(<Loading tick={2} />);
    await settle(80);
    const messages = errors.mock.calls.map((call) => String(call[0]));
    expect(messages.some((text) => text.includes("markCardHeader"))).toBe(true);
    expect(messages.some((text) => text.includes("href / onClick"))).toBe(true);
    expect(messages.some((text) => text.includes("没有可折叠的正文"))).toBe(false);
    const warned = warns.mock.calls.map((call) => String(call[0])).filter((text) => text.includes("没有可折叠的正文"));
    expect(warned).toHaveLength(1);
    const lone = view.host.querySelector<HTMLButtonElement>("[data-test-id='no-body-toggle']")!;
    expect(lone.hasAttribute("aria-controls")).toBe(false);
    // 可折叠卡片不渲染整卡拉伸链接
    const withHref = view.host.querySelector<HTMLElement>("[data-test-id='with-href']")!;
    expect(withHref.querySelector("a[href='/somewhere']")).toBeNull();
    expect(withHref.getAttribute("data-clickable")).toBeNull();
  });
});

