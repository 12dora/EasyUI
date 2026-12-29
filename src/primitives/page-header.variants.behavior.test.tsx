// @vitest-environment happy-dom
/**
 * PageHeader 的详情页与外壳变体:关键事实行(facts)、紧凑密度(density=compact)、根节点 data-* 透传与手机通栏(bleed)。
 * 基础版式、各槽与吸顶见 page-header.behavior.test.tsx。
 */
import { act } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { DescriptionList, type DescriptionItem } from "./description-list";
import { HoverCard } from "./hover-card";
import { PageBackLink, PageHeader, type PageHeaderProps } from "./page-header";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

function classesOf(node: Element | null | undefined): string[] {
  if (!(node instanceof HTMLElement)) throw new Error("节点不存在");
  return node.className.split(/\s+/);
}

afterEach(async () => {
  await view?.unmount();
  view = null;
});

/**
 * 关键事实行。
 *
 * 用户风险:页头放不下识别记录的几条要素,宿主只好在页头下面再手画一张摘要卡,
 * 标题与事实分成两块、间距各写各的。facts 是页头里标题区之下、页签之上的一整行。
 */
describe("PageHeader 的关键事实行", () => {
  it("facts 排在标题区之下、页签之上,占满页头宽度;名值同档 13px 常规字重", async () => {
    view = await mount(
      <PageHeader
        title="HT-2026-118"
        status={<span>审批中</span>}
        actions={<button type="button">提交</button>}
        facts={<dl data-test-id="facts-dl"><dt>金额</dt><dd>12,000</dd></dl>}
        tabs={<div role="tablist">明细</div>}
      />,
    );
    const header = view.host.querySelector("header") as HTMLElement;
    const facts = view.host.querySelector("[data-part='page-header-fact-list']") as HTMLElement;
    expect(facts.parentElement).toBe(header);
    expect(facts.previousElementSibling?.getAttribute("data-part")).toBe("page-header-main");
    expect(facts.nextElementSibling?.getAttribute("data-part")).toBe("page-header-tabs");
    expect(facts.querySelector("[data-test-id='facts-dl']")?.tagName).toBe("DL");
    expect(classesOf(facts)).toEqual(expect.arrayContaining(["mt-[var(--ui-page-header-facts-mt,12px)]", "max-md:mt-[min(var(--ui-page-header-facts-mt,4px),8px)]", "min-w-0", "text-label", "font-normal", "text-ink"]));
    expect(classesOf(facts)).not.toContain("text-body");
    // 事实行不在动作区里,也不在副信息行里。
    expect(view.host.querySelector("[data-part='page-header-aside'] [data-part='page-header-fact-list']")).toBeNull();
  });

  it("没有 facts(或为空)时不留包裹层", async () => {
    view = await mount(<PageHeader title="客户" facts={null} />);
    expect(view.host.querySelector("[data-part='page-header-fact-list']")).toBeNull();
  });
});

const FACT_ITEMS: readonly DescriptionItem[] = [
  { key: "amount", label: "金额", value: "12,000" },
  { key: "owner", label: "负责人", value: "王小明" },
  { key: "total", label: "合计", value: "¥1,200.00", emphasize: true },
];

/**
 * 页头事实行里的 DescriptionList。
 *
 * 用户风险:宿主写 `facts={<DescriptionList size="sm" items=… />}`,缺省横排让标签远离值、第二对跳到半页宽;
 * 标签 12px 而值 14px,值看着比标签大一号。库在页头内改缺省:inline + sm,名与值同一档 13px 常规字重。
 */
describe("PageHeader facts 里的 DescriptionList", () => {
  const listOf = () => view?.host.querySelector("[data-part='page-header-fact-list'] dl") as HTMLElement;
  const itemOf = (key: string) => view?.host.querySelector(`[data-test-id='f-item-${key}']`) as HTMLElement;

  it("不写 layout / size 缺省 inline + sm,不再是横排两列", async () => {
    view = await mount(<PageHeader title="HT" facts={<DescriptionList items={FACT_ITEMS} testId="f" />} />);
    expect(listOf().getAttribute("data-layout")).toBe("inline");
    expect(listOf().getAttribute("data-size")).toBe("sm");
    expect(classesOf(listOf())).toEqual(expect.arrayContaining(["flex", "flex-wrap"]));
    expect(classesOf(listOf())).not.toContain("dl-h2col:grid-cols-2");
  });

  it("显式写的 layout / size 仍然优先(lint 与巡检另行把关)", async () => {
    view = await mount(<PageHeader title="HT" facts={<DescriptionList items={FACT_ITEMS} layout="grid" size="md" testId="f" />} />);
    expect(listOf().getAttribute("data-layout")).toBe("grid");
    expect(listOf().getAttribute("data-size")).toBe("md");
  });

  it("名与值同用 13px 常规字重:都是 text-label + font-normal,名 ink-soft、值 ink,不再是 caption / body", async () => {
    view = await mount(<PageHeader title="HT" facts={<DescriptionList items={FACT_ITEMS} testId="f" />} />);
    const dt = itemOf("amount").querySelector("dt");
    const dd = itemOf("amount").querySelector("dd");
    expect(classesOf(dt)).toEqual(expect.arrayContaining(["text-label", "font-normal", "text-ink-soft"]));
    expect(classesOf(dd)).toEqual(expect.arrayContaining(["text-label", "font-normal", "text-ink"]));
    expect(classesOf(dt)).not.toContain("text-caption");
    expect(classesOf(dd)).not.toContain("text-body");
    expect(classesOf(listOf())).toEqual(expect.arrayContaining(["text-label", "font-normal"]));
    expect(classesOf(listOf())).not.toContain("text-body");
  });

  it("emphasize 的值保留自己的样式,不叠 text-label", async () => {
    view = await mount(<PageHeader title="HT" facts={<DescriptionList items={FACT_ITEMS} testId="f" />} />);
    const dd = itemOf("total").querySelector("dd");
    expect(classesOf(dd)).toEqual(expect.arrayContaining(["text-section-title", "font-semibold", "tabular-nums"]));
    expect(classesOf(dd)).not.toContain("text-label");
    expect(classesOf(dd)).not.toContain("font-normal");
  });

  it("宿主包一层的 *Facts 组件里的 DescriptionList 同样生效", async () => {
    function OrderFacts() {
      return <DescriptionList items={FACT_ITEMS} testId="f" />;
    }
    view = await mount(<PageHeader title="HT" facts={<OrderFacts />} />);
    expect(listOf().getAttribute("data-layout")).toBe("inline");
    expect(listOf().getAttribute("data-size")).toBe("sm");
  });

  it("事实值里嵌套的 DescriptionList 不继承事实行缺省:仍是横排 md", async () => {
    const items: DescriptionItem[] = [{ key: "detail", label: "明细", value: <DescriptionList items={FACT_ITEMS} testId="inner" /> }];
    view = await mount(<PageHeader title="HT" facts={<DescriptionList items={items} testId="f" />} />);
    const inner = view.host.querySelector("[data-test-id='inner']") as HTMLElement;
    expect(listOf().getAttribute("data-layout")).toBe("inline");
    expect(inner.getAttribute("data-layout")).toBe("horizontal");
    expect(inner.getAttribute("data-size")).toBe("md");
  });

  it("事实值里 HoverCard 浮层中的 DescriptionList 缺省仍是横排 md", async () => {
    const items: DescriptionItem[] = [
      {
        key: "owner",
        label: "负责人",
        value: (
          <HoverCard content={<DescriptionList items={FACT_ITEMS} testId="card-list" />} testId="card">
            <button type="button" data-test-id="trigger">
              王小明
            </button>
          </HoverCard>
        ),
      },
    ];
    view = await mount(<PageHeader title="HT" facts={<DescriptionList items={items} testId="f" />} />);
    await act(async () => (view?.host.querySelector("[data-test-id='trigger']") as HTMLElement).focus());
    const list = document.querySelector("[data-test-id='card-list']") as HTMLElement;
    expect(list.getAttribute("data-layout")).toBe("horizontal");
    expect(list.getAttribute("data-size")).toBe("md");
  });

  it("页头之外的 DescriptionList 不受影响:缺省横排,名 caption、值 body", async () => {
    view = await mount(
      <div>
        <PageHeader title="HT" facts={<DescriptionList items={FACT_ITEMS} testId="f" />} />
        <DescriptionList items={FACT_ITEMS} testId="outside" />
      </div>,
    );
    const outside = view.host.querySelector("[data-test-id='outside']") as HTMLElement;
    expect(outside.getAttribute("data-layout")).toBe("horizontal");
    expect(outside.getAttribute("data-size")).toBe("md");
    expect(classesOf(outside)).toContain("text-body");
    expect(classesOf(view.host.querySelector("[data-test-id='outside-item-amount'] dt"))).toContain("text-caption");
    expect(classesOf(view.host.querySelector("[data-test-id='outside-item-amount'] dd"))).not.toContain("text-label");
  });
});

/**
 * 紧凑密度(手机外壳)。
 *
 * 用户风险:手机上 22px 标题 + 底线 + 圆形图标返回太重,返回文案看不见;
 * 宿主只好自写一份「‹ 返回」页头,与库的页头各走各的。
 */
describe("PageHeader density=compact", () => {
  it("返回是标题之上单独一行的可见文字链:文案可见,不写 aria-label / title(读屏不读两遍)", async () => {
    view = await mount(<PageHeader density="compact" title="待办" back={{ href: "/h5", label: "首页", testId: "h5-back" }} />);
    const link = view.host.querySelector("a") as HTMLAnchorElement;
    expect(link.textContent).toBe("首页");
    expect(link.hasAttribute("aria-label")).toBe(false);
    expect(link.hasAttribute("title")).toBe(false);
    expect(link.getAttribute("data-test-id")).toBe("h5-back");
    expect(link.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
    expect(classesOf(link)).toEqual(expect.arrayContaining(["min-h-9", "text-body", "text-ink-soft", "-ml-1", "px-1", "easy-hit"]));
    const row = view.host.querySelector("[data-part='page-header-back']") as HTMLElement;
    expect(row.contains(link)).toBe(true);
    expect(row.nextElementSibling?.getAttribute("data-part")).toBe("page-header-main");
    // 标题行里不再有返回控件,标题不截断。
    const titleRow = view.host.querySelector("[data-part='page-header-title-row']") as HTMLElement;
    expect(titleRow.querySelector("a")).toBeNull();
    expect(classesOf(view.host.querySelector("h1"))).not.toContain("truncate");
  });

  it("16px 标题、小号副标题;无底线、无下内边距;根节点带 data-density", async () => {
    view = await mount(<PageHeader density="compact" title="待办" subtitle="今天的审批" />);
    const header = view.host.querySelector("header") as HTMLElement;
    expect(header.getAttribute("data-density")).toBe("compact");
    const classes = classesOf(header);
    for (const token of ["border-b", "pb-[var(--ui-page-header-pb,16px)]"]) expect(classes).not.toContain(token);
    const h1 = classesOf(view.host.querySelector("h1"));
    expect(h1).toContain("text-section-title");
    expect(h1).not.toContain("text-page-title");
    const subtitle = classesOf(view.host.querySelector("header p"));
    expect(subtitle).toContain("text-caption");
    expect(subtitle).not.toContain("text-body");
  });

  it("renderLink 拿到文字外观的参数:ariaLabel / title 为空,children 带可见文案", async () => {
    const seen: Array<string | undefined> = [];
    view = await mount(
      <PageHeader
        density="compact"
        title="待办"
        back={{ href: "/h5", label: "首页" }}
        renderLink={({ href, className, ariaLabel, title, children }) => {
          seen.push(ariaLabel, title);
          return (
            <a href={href} className={className}>
              {children}
            </a>
          );
        }}
      />,
    );
    expect(seen).toEqual([undefined, undefined]);
    expect(view.host.querySelector("a")?.textContent).toBe("首页");
  });

  it("regular(缺省)不变:图标返回 + aria-label,没有 data-density 与单独返回行", async () => {
    view = await mount(<PageHeader title="待办" back={{ href: "/h5", label: "首页" }} />);
    const header = view.host.querySelector("header") as HTMLElement;
    expect(header.hasAttribute("data-density")).toBe(false);
    expect(view.host.querySelector("[data-part='page-header-back']")).toBeNull();
    const link = view.host.querySelector("a") as HTMLAnchorElement;
    expect(link.getAttribute("aria-label")).toBe("首页");
    expect(link.textContent).toBe("");
  });

  it("单独用 PageBackLink 缺省仍是图标;appearance=text 是文字链", async () => {
    view = await mount(
      <div>
        <PageBackLink back={{ href: "/a", label: "返回 A", testId: "icon" }} />
        <PageBackLink back={{ href: "/b", label: "返回 B", testId: "text" }} appearance="text" />
      </div>,
    );
    const icon = view.host.querySelector("[data-test-id='icon']") as HTMLElement;
    const text = view.host.querySelector("[data-test-id='text']") as HTMLElement;
    expect(icon.getAttribute("aria-label")).toBe("返回 A");
    expect(classesOf(icon)).toContain("size-7");
    expect(text.textContent).toBe("返回 B");
    expect(text.hasAttribute("aria-label")).toBe(false);
  });
});

/**
 * 根节点透传与手机通栏。
 *
 * 用户风险:宿主要给页头加 `data-align-ignore`(对齐巡检豁免)只能再包一层 div;手机上页头底线停在外壳内边距处,
 * 详情页头像卡片一样缩在中间。
 */
describe("PageHeader 的 data-* 透传与通栏", () => {
  it("data-* 落到根 header;库自己的 data-part / data-test-id 不被覆盖", async () => {
    // 库自己的键类型上禁止传;这里绕过类型验证运行时也是库的值优先。
    const hostKeys: object = { "data-part": "host", "data-test-id": "host" };
    view = await mount(<PageHeader title="客户" testId="h" data-align-ignore="control-height" {...hostKeys} />);
    const header = view.host.querySelector("header") as HTMLElement;
    expect(header.getAttribute("data-align-ignore")).toBe("control-height");
    expect(header.getAttribute("data-part")).toBe("page-header");
    expect(header.getAttribute("data-test-id")).toBe("h");
  });

  it("库自己的 data-* 键类型上禁止传(test id 走 testId)", () => {
    // @ts-expect-error data-part 归库所有
    const props: PageHeaderProps = { title: "客户", "data-part": "host" };
    const allowed: PageHeaderProps = { title: "客户", "data-align-ignore": "control-height" };
    expect([props.title, allowed["data-align-ignore"]]).toEqual(["客户", "control-height"]);
  });

  it("非 data-* 的未知属性不透传", async () => {
    const extra = { title: "客户", "aria-hidden": "true" } as unknown as Parameters<typeof PageHeader>[0];
    view = await mount(<PageHeader {...extra} />);
    expect(view.host.querySelector("header")?.hasAttribute("aria-hidden")).toBe(false);
  });

  it("bleed=phone:手机上负外边距抵消外壳左右内边距,同值内边距把内容放回原位;带 data-bleed", async () => {
    view = await mount(<PageHeader title="客户" bleed="phone" />);
    const header = view.host.querySelector("header") as HTMLElement;
    expect(classesOf(header)).toEqual(
      expect.arrayContaining(["max-md:-mx-[var(--app-shell-main-px,0px)]", "max-md:px-[var(--app-shell-main-px,0px)]"]),
    );
    expect(header.getAttribute("data-bleed")).toBe("phone");
  });

  it("bleed 可与 sticky 同用:吸顶类与通栏类同时在根节点上", async () => {
    view = await mount(<PageHeader title="客户" bleed="phone" sticky />);
    const classes = classesOf(view.host.querySelector("header"));
    expect(classes).toEqual(expect.arrayContaining(["sticky", "bg-paper-deep", "max-md:-mx-[var(--app-shell-main-px,0px)]"]));
  });

  it("默认不通栏:没有负外边距与 data-bleed", async () => {
    view = await mount(<PageHeader title="客户" />);
    const header = view.host.querySelector("header") as HTMLElement;
    expect(header.className).not.toContain("-mx-");
    expect(header.hasAttribute("data-bleed")).toBe(false);
  });
});

/**
 * 标题行标签(titleExtra)。
 *
 * 用户风险(阅读型详情页):分类标签只能放 subtitle,在标题与关键事实之间多占一整行,压缩下方工作区;
 * 塞进 status 又会被 lint 拒绝、且 shrink-0 不与标题分享余宽。
 */
describe("PageHeader titleExtra", () => {
  it("排在标题行内、状态之后;返回 + h1 + 状态包成不换行的一组,行本身可换行,标签组 min-w-0 且自行换行", async () => {
    view = await mount(
      <PageHeader
        title="一种热管散热器及其制造方法"
        back={{ href: "/list", label: "返回" }}
        status={<span data-test-id="status">有效</span>}
        titleExtra={
          <>
            <span data-test-id="tag-a">发明</span>
            <span data-test-id="tag-b">授权</span>
          </>
        }
      />,
    );
    const row = view.host.querySelector("[data-part='page-header-title-row']") as HTMLElement;
    expect(classesOf(row)).toEqual(expect.arrayContaining(["flex", "flex-wrap", "items-center", "gap-x-2", "gap-y-1", "ws-md:col-start-1"]));
    expect(Array.from(row.children).map((child) => child.getAttribute("data-part"))).toEqual(["page-header-title-line", "page-header-title-extra"]);
    const line = row.querySelector("[data-part='page-header-title-line']") as HTMLElement;
    expect(classesOf(line)).toEqual(expect.arrayContaining(["flex", "min-w-0", "max-w-full", "items-center"]));
    expect(classesOf(line)).not.toContain("flex-wrap");
    expect(line.querySelector("a")).not.toBeNull();
    // h1 截断规则不变:有返回控件时截断。
    expect(classesOf(line.querySelector("h1"))).toEqual(expect.arrayContaining(["min-w-0", "truncate"]));
    expect(line.lastElementChild?.getAttribute("data-part")).toBe("page-header-status");
    const extra = row.querySelector("[data-part='page-header-title-extra']") as HTMLElement;
    expect(classesOf(extra)).toEqual(expect.arrayContaining(["flex", "min-w-0", "flex-wrap", "items-center", "text-ink-soft", "text-body", "max-md:text-caption"]));
    expect(extra.querySelector("[data-test-id='tag-a']")).not.toBeNull();
    expect(extra.querySelector("[data-test-id='tag-b']")).not.toBeNull();
    // 不再落进副标题 / 副信息行。
    expect(view.host.querySelector("[data-part='page-header-details']")).toBeNull();
  });

  it("没有 titleExtra(或为空)时标题行结构不变:不换行、不包组", async () => {
    for (const titleExtra of [undefined, null, ""]) {
      view = await mount(<PageHeader title="客户" status={<span>有效</span>} titleExtra={titleExtra} />);
      const row = view.host.querySelector("[data-part='page-header-title-row']") as HTMLElement;
      expect(classesOf(row)).not.toContain("flex-wrap");
      expect(classesOf(row)).toContain("gap-2");
      expect(row.firstElementChild?.tagName).toBe("H1");
      expect(view.host.querySelector("[data-part='page-header-title-extra']")).toBeNull();
      await view.unmount();
      view = null;
    }
  });
});

describe("PageHeader 页签行间距", () => {
  it("事实行 → 页签用 --ui-gap-md(页签触发器自带上内边距),手机上限 8px;页签条 -mb-px 压在页头底线上", async () => {
    view = await mount(<PageHeader title="HT-2026-118" facts={<dl><dt>金额</dt><dd>12,000</dd></dl>} tabs={<div role="tablist">明细</div>} />);
    const tabs = classesOf(view.host.querySelector("[data-part='page-header-tabs']"));
    expect(tabs).toEqual(expect.arrayContaining(["mt-[var(--ui-gap-md,4px)]", "max-md:mt-[min(var(--ui-gap-md,4px),8px)]", "-mb-px"]));
    expect(tabs.some((token) => token.includes("--ui-gap-lg"))).toBe(false);
  });
});
