// @vitest-environment happy-dom
/**
 * 用户风险:Section 入场常驻 —— 播完还留着 transform,区块里的 fixed / sticky 元素以区块为包含块错位;
 * 常驻页签切回时整块重播;放在模板 / 页签面板里与外层入场叠成两层位移;MotionPolicy none 仍在动。
 */
import { act } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { MotionPolicy } from "../motion-policy";
import { Button } from "./button";
import { Card } from "./card";
import { EmptyState } from "./empty-state";
import { Section } from "./section";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  installReducedMotion(false);
  await view?.unmount();
  view = null;
});

const section = (props: { motion?: "none" } = {}) => (
  <Section title="基本信息" testId="s" {...props}>
    <p>内容</p>
  </Section>
);

async function animationEnd(target: Element) {
  await act(async () => {
    target.dispatchEvent(new Event("animationend", { bubbles: true }));
  });
}

describe("Section 入场", () => {
  it("首次挂载播 .easy-motion-enter(写入 enter 规格变量),播完摘类,不再用常驻的 easy-section-enter", async () => {
    view = await mount(section());
    const node = byTestId(view.host, "s");
    expect(node.getAttribute("data-part")).toBe("section");
    expect(node.classList.contains("easy-section")).toBe(true);
    expect(node.classList.contains("easy-section-enter")).toBe(false);
    expect(node.classList.contains("easy-motion-enter")).toBe(true);
    expect(node.style.getPropertyValue("--easy-motion-duration")).not.toBe("");
    await animationEnd(node);
    expect(node.classList.contains("easy-motion-enter")).toBe(false);
    expect(node.getAttribute("style") ?? "").toBe("");
  });

  it("子元素冒泡上来的 animationend 不算", async () => {
    view = await mount(section());
    const node = byTestId(view.host, "s");
    const child = node.querySelector("p");
    if (child) await animationEnd(child);
    expect(node.classList.contains("easy-motion-enter")).toBe(true);
  });

  it("重渲染(数据刷新)不重播;播完后父级隐藏再显示也不会重播(类已摘掉)", async () => {
    view = await mount(<div data-test-id="wrap">{section()}</div>);
    const node = byTestId(view.host, "s");
    await animationEnd(node);
    await view.rerender(<div data-test-id="wrap" hidden>{section()}</div>);
    await view.rerender(<div data-test-id="wrap">{section()}</div>);
    expect(byTestId(view.host, "s")).toBe(node);
    expect(node.classList.contains("easy-motion-enter")).toBe(false);
  });

  it("处在正在入场的祖先(模板区域 / 页签面板)里时不叠加入场", async () => {
    view = await mount(
      <div className="easy-motion-enter">
        <div>{section()}</div>
      </div>,
    );
    expect(byTestId(view.host, "s").classList.contains("easy-motion-enter")).toBe(false);
    await view.unmount();
    view = await mount(<div className="easy-tab-switch-enter-forward">{section()}</div>);
    expect(byTestId(view.host, "s").classList.contains("easy-motion-enter")).toBe(false);
  });

  it("motion=\"none\"、MotionPolicy none、系统减少动态:不带入场类", async () => {
    view = await mount(section({ motion: "none" }));
    expect(byTestId(view.host, "s").classList.contains("easy-motion-enter")).toBe(false);
    await view.unmount();
    view = await mount(<MotionPolicy level="none" mirrorToDocument={false}>{section()}</MotionPolicy>);
    expect(byTestId(view.host, "s").classList.contains("easy-motion-enter")).toBe(false);
    await view.unmount();
    installReducedMotion(true);
    view = await mount(section());
    expect(byTestId(view.host, "s").classList.contains("easy-motion-enter")).toBe(false);
  });

  it("间距契约不变:默认 --ui-section-gap,flush 去掉,className 追加在后", async () => {
    view = await mount(
      <>
        <Section title="a" testId="a">
          x
        </Section>
        <Section title="b" testId="b" flush className="mb-6">
          x
        </Section>
      </>,
    );
    expect(byTestId(view.host, "a").className).toContain("mb-[var(--ui-section-gap,40px)]");
    expect(byTestId(view.host, "b").className).not.toContain("--ui-section-gap");
    expect(byTestId(view.host, "b").className.endsWith("mb-6")).toBe(true);
  });
});

describe("Section 标题栏(BlockHeader)", () => {
  it("有 actions 时渲染 section-actions(ml-auto,换行后仍靠右);标题簇 min-w-0;无 actions 不留空 div", async () => {
    view = await mount(
      <>
        <Section title="华东区域重点客户季度经营分析" testId="with" actions={<button type="button">导出</button>}>
          x
        </Section>
        <Section title="b" testId="without">
          x
        </Section>
      </>,
    );
    const trailing = byTestId(view.host, "with").querySelector("[data-part='section-trailing']");
    const actions = trailing?.querySelector("[data-part='section-actions']") ?? null;
    expect(trailing).not.toBeNull();
    expect(actions).not.toBeNull();
    expect(trailing!.className.split(/\s+/)).toEqual(expect.arrayContaining(["ml-auto", "flex", "flex-wrap", "justify-end"]));
    expect(actions!.className.split(/\s+/)).toEqual(expect.arrayContaining(["flex", "flex-wrap", "justify-end"]));
    const titleCluster = byTestId(view.host, "with").querySelector("[data-part='section-heading']")!;
    // 标题簇不用 min-w-0 收缩,而是留 min(100%, 12rem):窄时操作换到第二行靠右,而不是把标题压没。
    expect(titleCluster.className.split(/\s+/)).toContain("min-w-[min(100%,12rem)]");
    const row = byTestId(view.host, "without").querySelector("[data-part='section-row']")!;
    expect(row.querySelector("[data-part='section-actions']")).toBeNull();
    expect(row.children).toHaveLength(1);
  });

  it("与 CardHeader 同一规格:header 元素、h2 标题 16px semibold、发丝线 border-hairline(不再是 ink/10)", async () => {
    view = await mount(
      <Section title="基本信息" index="01" badge={<span data-test-id="b">进行中</span>} testId="s">
        x
      </Section>,
    );
    const node = byTestId(view.host, "s");
    const header = node.querySelector("header")!;
    expect(header.getAttribute("data-part")).toBe("section-header");
    expect(header.className.split(/\s+/)).toEqual(expect.arrayContaining(["border-b", "border-hairline"]));
    expect(header.className).not.toContain("ink/10");
    const title = node.querySelector("[data-part='section-title']")!;
    expect(title.tagName).toBe("H2");
    expect(title.className.split(/\s+/)).toEqual(expect.arrayContaining(["text-section-title", "font-semibold"]));
    expect(node.querySelector("[data-part='section-index']")!.textContent).toBe("01");
    expect(byTestId(view.host, "b").textContent).toBe("进行中");
  });

  it("说明在发丝线之上(同在 header 内),不再落在线下", async () => {
    view = await mount(
      <Section title="账龄" description="按逾期天数分段" testId="s">
        x
      </Section>,
    );
    const header = byTestId(view.host, "s").querySelector("header")!;
    const description = header.querySelector("[data-part='section-description']")!;
    expect(description.textContent).toBe("按逾期天数分段");
    expect(header.contains(description)).toBe(true);
    expect(byTestId(view.host, "s").querySelector("header + p")).toBeNull();
  });

  it("标题带的线上距随「行距」(--ui-card-header-pb),宿主 class 不再叠固定的底内边距", async () => {
    view = await mount(
      <Section title="账龄" testId="s">
        x
      </Section>,
    );
    const classes = byTestId(view.host, "s").querySelector("header")!.className.split(/\s+/);
    expect(classes).toContain("pb-[var(--ui-card-header-pb,12px)]");
    expect(classes).not.toContain("pb-3");
  });
});

describe("Section 在贴边卡片里", () => {
  const body = (
    <Section title="账龄分布" description="按逾期天数分段" testId="s">
      <p data-test-id="copy">概要</p>
    </Section>
  );
  const classes = (el: Element | null | undefined) => (el?.getAttribute("class") ?? "").split(/\s+/);

  it("Card flush:标题带与正文都补回水平内边距,发丝线通栏;短文不再顶到卡片边", async () => {
    view = await mount(<Card flush>{body}</Card>);
    const node = byTestId(view.host, "s");
    expect(classes(node.querySelector("header"))).toContain("px-[var(--ui-card-pad,16px)]");
    expect(node.querySelector("[data-part='section-description']")).not.toBeNull();
    const sectionBody = node.querySelector("[data-part='section-body']")!;
    expect(classes(sectionBody)).toContain("px-[var(--ui-card-pad,16px)]");
    expect(sectionBody.contains(byTestId(view.host, "copy"))).toBe(true);
    expect(classes(node)).not.toContain("px-[var(--ui-card-pad,16px)]");
  });

  it("bodyFlush:表格出血,正文不再补内边距", async () => {
    view = await mount(
      <Card flush>
        <Section title="版本" bodyFlush testId="s">
          <table data-test-id="t" />
        </Section>
      </Card>,
    );
    const node = byTestId(view.host, "s");
    const sectionBody = node.querySelector("[data-part='section-body']")!;
    expect(sectionBody.getAttribute("data-flush")).toBe("true");
    expect(classes(sectionBody).some((c) => /^px-/.test(c))).toBe(false);
    expect(byTestId(view.host, "t").parentElement).toBe(sectionBody);
  });

  it("按卡片尺寸取内边距(lg → px-5)", async () => {
    view = await mount(<Card flush size="lg">{body}</Card>);
    const node = byTestId(view.host, "s");
    expect(classes(node.querySelector("header"))).toContain("px-5");
    expect(classes(node.querySelector("[data-part='section-body']"))).toContain("px-5");
  });

  it("不在贴边卡片里(普通卡片 / 卡片外)不加水平内边距;Section.flush 只管下外边距,与此无关", async () => {
    view = await mount(
      <>
        <Card>{body}</Card>
        <Section title="b" flush testId="outside">
          x
        </Section>
      </>,
    );
    const inPadded = byTestId(view.host, "s");
    expect(classes(inPadded.querySelector("header")).some((c) => /^px-/.test(c))).toBe(false);
    expect(classes(inPadded.querySelector("[data-part='section-body']")).some((c) => /^px-/.test(c))).toBe(false);
    const outside = byTestId(view.host, "outside");
    expect(classes(outside.querySelector("header")).some((c) => /^px-/.test(c))).toBe(false);
    expect(classes(outside)).not.toContain("mb-[var(--ui-section-gap,40px)]");
  });
});

describe("Section 空态收成一行", () => {
  it("empty 文案写在标题行 meta,不画分隔线、不留正文", async () => {
    view = await mount(
      <Section title="最近拜访" empty="暂无拜访记录" testId="s">
        {null}
      </Section>,
    );
    const node = byTestId(view.host, "s");
    expect(node.getAttribute("data-empty")).toBe("true");
    expect(node.querySelector("[data-part='section-meta']")?.textContent).toBe("暂无拜访记录");
    expect((node.querySelector("header") as HTMLElement | null)?.dataset.divider).toBeUndefined();
    expect(node.querySelector("[data-part='section-body']")).toBeNull();
    expect(node.querySelector("header")?.className ?? "").not.toContain("--ui-gap-md");
  });

  it("正文只有 EmptyState 时收成同一行,不再渲染高大空状态", async () => {
    view = await mount(
      <Section title="跟进记录" testId="s">
        <EmptyState title="暂无跟进记录" />
      </Section>,
    );
    const node = byTestId(view.host, "s");
    expect(node.getAttribute("data-empty")).toBe("true");
    expect(node.querySelector("[data-part='section-meta']")?.textContent).toBe("暂无跟进记录");
    expect(node.querySelector("[data-empty-state-kind]")).toBeNull();
  });

  it("EmptyState 带 actions 不压缩,操作仍在正文", async () => {
    view = await mount(
      <Section title="联系人" testId="s">
        <EmptyState title="暂无联系人" actions={<Button variant="link" size="xs">新增联系人</Button>} />
      </Section>,
    );
    const node = byTestId(view.host, "s");
    expect(node.getAttribute("data-empty")).toBeNull();
    expect(node.querySelector("[data-empty-state-kind]")).not.toBeNull();
    expect(node.querySelector("[data-part='section-body']")?.textContent).toContain("新增联系人");
    expect(node.querySelector("[data-part='section-meta']")).toBeNull();
  });

  it("EmptyState 带 description 不压缩,说明仍在正文", async () => {
    view = await mount(
      <Section title="联系人" testId="s">
        <EmptyState title="暂无联系人" description="添加后显示在这里。" />
      </Section>,
    );
    const node = byTestId(view.host, "s");
    expect(node.getAttribute("data-empty")).toBeNull();
    expect(node.querySelector("[data-part='empty-state-description']")?.textContent).toBe("添加后显示在这里。");
    expect(node.querySelector("[data-part='section-body']")).not.toBeNull();
  });

  it("EmptyState kind=prerequisite 不压缩,前置条件仍在正文", async () => {
    view = await mount(
      <Section title="应收" testId="s">
        <EmptyState kind="prerequisite" title="尚未绑定 ERP 账号" description="绑定后可查看应收数据。" />
      </Section>,
    );
    const node = byTestId(view.host, "s");
    expect(node.getAttribute("data-empty")).toBeNull();
    expect(node.querySelector("[data-empty-state-kind]")?.getAttribute("data-empty-state-kind")).toBe("prerequisite");
    expect(node.querySelector("[data-part='empty-state-description']")?.textContent).toBe("绑定后可查看应收数据。");
  });
});

describe("Section 标题动作溢出", () => {
  const items = [
    { key: "adjust", label: "调整额度" },
    { key: "temp", label: "申请临时额度" },
    { key: "more", label: "登记协议" },
  ];

  it("超过 2 个动作:前两个是 link/xs,其余进「⋯」", async () => {
    view = await mount(
      <Section title="账期与额度" actions={items} testId="s">
        x
      </Section>,
    );
    const slot = byTestId(view.host, "s").querySelector("[data-part='header-actions']")!;
    const buttons = Array.from(slot.querySelectorAll("button:not([aria-haspopup])"));
    expect(buttons.map((btn) => btn.textContent)).toEqual(["调整额度", "申请临时额度"]);
    expect(buttons[0]?.className).toContain("text-caption");
    expect(slot.querySelector("[aria-haspopup='menu']")).not.toBeNull();
  });

  it("两个及以下不渲染「⋯」", async () => {
    view = await mount(
      <Section title="商机" actions={items.slice(0, 2)} testId="s">
        x
      </Section>,
    );
    const slot = byTestId(view.host, "s").querySelector("[data-part='header-actions']")!;
    expect(slot.querySelectorAll("button:not([aria-haspopup])")).toHaveLength(2);
    expect(slot.querySelector("[aria-haspopup='menu']")).toBeNull();
  });

  it("filters 透传到 BlockHeader:排在 section-heading 后、section-toolbar / section-actions 前,靠左不带 ml-auto", async () => {
    view = await mount(
      <Section
        title="开票明细"
        filters={<button type="button" data-test-id="sec-filter">未开票</button>}
        toolbar={<button type="button" data-test-id="sec-tool">搜索</button>}
        actions={items.slice(0, 1)}
        testId="s"
      >
        x
      </Section>,
    );
    const row = byTestId(view.host, "s").querySelector("[data-part='section-row']")!;
    const children = Array.from(row.children).map((el) => el.getAttribute("data-part"));
    expect(children).toEqual(["section-heading", "section-filters", "section-trailing"]);
    const trailing = row.querySelector("[data-part='section-trailing']")!;
    expect(Array.from(trailing.children).map((el) => el.getAttribute("data-part"))).toEqual(["section-toolbar", "section-actions"]);
    const filters = row.querySelector("[data-part='section-filters']")!;
    expect(filters.contains(byTestId(view.host, "sec-filter"))).toBe(true);
    expect(filters.className.split(/\s+/)).not.toContain("ml-auto");
  });
});
