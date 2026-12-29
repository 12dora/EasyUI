// @vitest-environment happy-dom
/**
 * 用户风险:页头占掉半屏 —— 手机上是 eyebrow + 标题 + 副标题 + 动作行 + 内边距,桌面上则是
 * 页头自带的下外边距再叠父级栈的 gap(旧值 mb-5 + 模板 gap-4 = 36px)。竖向节奏都是纯 class
 * 契约,回归时没有任何报错信号,所以在这里逐条钉住:页头不带下外边距(`spaced` 才加 mb-4)、
 * 间距 / 字号按视口 max-md(裸页没有工作区容器)、并排按工作区 ws-md、h1 全站同一档 22px、
 * 返回控件内联在 h1 左边。
 */
import { act } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { PageHeader } from "./page-header";
import { FakeObserver, installObserver, restoreObserver } from "./sticky-test-utils";
import { stickyRootMargin } from "./sticky-root-margin";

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

describe("PageHeader", () => {
  it("默认不带下外边距(间距归父级栈),下内边距随「行距」(--ui-page-header-pb:紧凑 8、宽松 16)", async () => {
    view = await mount(<PageHeader title="考试" />);
    const classes = classesOf(view.host.querySelector("header"));
    for (const margin of ["mb-4", "mb-5", "mb-6", "max-md:mb-4"]) expect(classes).not.toContain(margin);
    expect(classes).toEqual(expect.arrayContaining(["pb-[var(--ui-page-header-pb,16px)]", "border-b"]));
    expect(classes).not.toContain("pb-4");
    // 间距不按工作区:没有 .easy-workspace 的裸页(登录、OIDC)桌面上也要拿到桌面间距。
    expect(classes).not.toContain("ws-sm:pb-4");
  });

  it("没有入场动画:挂载时根节点不带任何入场类 / 动画样式(页头是页面骨架,路由切换立即显示)", async () => {
    view = await mount(<PageHeader title="考试" actions={<button type="button">新建</button>} tabs={<div role="tablist">概览</div>} />);
    const header = view.host.querySelector("header");
    expect(classesOf(header).filter((name) => /enter|fade|animate/.test(name))).toEqual([]);
    expect(header?.getAttribute("style") ?? "").not.toMatch(/animation|opacity/);
  });

  it("spaced 时自带 16px 下外边距(单独放在无间距容器里)", async () => {
    view = await mount(<PageHeader title="考试" spaced />);
    expect(classesOf(view.host.querySelector("header"))).toContain("mb-4");
  });

  it("标题区与动作区的间距按视口(手机收紧),并排从工作区 ws-md 起(更窄时竖排,长标题不被挤)", async () => {
    view = await mount(<PageHeader title="考试" actions={<button type="button">新建</button>} />);
    const row = classesOf(view.host.querySelector("[data-part='page-header-main']"));
    expect(row).toEqual(expect.arrayContaining(["flex", "flex-col", "ws-md:grid", "ws-md:gap-x-4"]));
    expect(row.some((token) => token.startsWith("ws-sm:"))).toBe(false);
    const aside = classesOf(view.host.querySelector("[data-part='page-header-aside']"));
    expect(aside).toEqual(expect.arrayContaining(["mt-[var(--ui-gap-lg,16px)]", "max-md:mt-[min(var(--ui-gap-md,4px),8px)]", "ws-md:mt-0", "gap-[var(--ui-gap-lg,16px)]", "max-md:gap-[min(var(--ui-gap-md,4px),8px)]", "ws-md:flex-row", "ws-md:flex-wrap"]));
    // 动作行仍然可换行、窄工作区占满一行;竖排时按钮靠右(justify-end),并排折行时 ml-auto 推到右边。
    const actions = classesOf(view.host.querySelector("[data-part='page-header-actions']"));
    expect(actions).toEqual(expect.arrayContaining(["flex-wrap", "w-full", "ws-md:w-auto", "justify-end", "ml-auto", "min-w-0"]));
  });

  it("动作列按内容取宽(不在半宽处折行),标题列保底 min(10rem, 30%)", async () => {
    view = await mount(<PageHeader title="考试" actions={<button type="button">新建</button>} />);
    const row = classesOf(view.host.querySelector("[data-part='page-header-main']"));
    expect(row).toContain("ws-md:grid-cols-[minmax(min(10rem,30%),1fr)_auto]");
    expect(row.some((token) => token.includes("fit-content(50%)"))).toBe(false);
  });

  it("动作区与标题行垂直居中(不是 items-end):跨标题行与详情两行、顶对齐,首行 32px 居中", async () => {
    view = await mount(
      <PageHeader eyebrow="考务" title="考试" subtitle="按场次查看" dataAsOf="数据截至 10:30" actions={<button type="button">新建</button>} />,
    );
    const row = classesOf(view.host.querySelector("[data-part='page-header-main']"));
    expect(row).toContain("ws-md:grid-rows-[auto_1fr]");
    expect(row.some((token) => token.endsWith("items-end"))).toBe(false);
    const aside = classesOf(view.host.querySelector("[data-part='page-header-aside']"));
    expect(aside).toEqual(
      expect.arrayContaining(["ws-md:col-start-2", "ws-md:row-start-1", "ws-md:row-span-2", "ws-md:self-start", "ws-md:min-h-8", "ws-md:items-center", "ws-md:content-start"]),
    );
    expect(classesOf(view.host.querySelector("[data-part='page-header-title-row']"))).toEqual(
      expect.arrayContaining(["ws-md:col-start-1", "ws-md:min-h-8", "items-center"]),
    );
    // eyebrow 在网格之上;副标题与数据时间包成一格(第 2 行,1fr),动作区折行也不把它推离标题。
    const main = view.host.querySelector("[data-part='page-header-main']") as HTMLElement;
    expect(Array.from(main.children).map((child) => child.getAttribute("data-part"))).toEqual([
      "page-header-title-row",
      "page-header-details",
      "page-header-aside",
    ]);
    expect(view.host.querySelector("[data-part='page-header-eyebrow']")?.nextElementSibling).toBe(main);
    const details = view.host.querySelector("[data-part='page-header-details']") as HTMLElement;
    expect(classesOf(details)).toContain("ws-md:col-start-1");
    expect(details.querySelector("p")).not.toBeNull();
    expect(details.querySelector("[data-part='page-header-meta']")).not.toBeNull();
  });

  it("没有视图切换与动作时不留动作区,也不用网格(不留列缝);标题行不加最小高", async () => {
    view = await mount(<PageHeader title="考试" />);
    expect(view.host.querySelector("[data-part='page-header-aside']")).toBeNull();
    const row = classesOf(view.host.querySelector("[data-part='page-header-main']"));
    expect(row).not.toContain("ws-md:grid");
    expect(row).not.toContain("ws-md:gap-x-4");
    expect(classesOf(view.host.querySelector("[data-part='page-header-title-row']"))).not.toContain("ws-md:min-h-8");
  });

  it("eyebrow 手机上同样显示;副标题手机缩小一档;标题全站同一档 22px", async () => {
    view = await mount(<PageHeader eyebrow="考务" title="考试" subtitle="按场次查看" />);
    const eyebrow = classesOf(view.host.querySelector(".eyebrow"));
    expect(eyebrow).not.toContain("max-md:hidden");
    expect(eyebrow).not.toContain("hidden");
    expect(eyebrow).toContain("mb-1");

    const subtitle = classesOf(view.host.querySelector("header p"));
    expect(subtitle).toEqual(expect.arrayContaining(["text-body", "max-md:text-caption"]));

    // h1 不再在 sm 起放大到 26px:列表页与详情页(DetailHeader)共用同一个 22px 标题档。
    const h1 = classesOf(view.host.querySelector("h1"));
    expect(h1).toContain("text-page-title");
    expect(h1).not.toContain("sm:text-[26px]");
  });
});

/**
 * 视图切换槽。
 *
 * 用户风险:「我的 / 团队」这类页面级切换没有槽位,宿主塞进副信息行或 actions,
 * 手机上和主按钮挤在一起。views 排在动作之前,窄工作区占满一行、放不下就换行。
 */
describe("PageHeader 的视图切换槽", () => {
  it("views 渲染在动作之前,二者都是动作区的直接子项", async () => {
    view = await mount(
      <PageHeader title="客户" views={<div role="tablist">我的 / 团队</div>} actions={<button type="button">新建</button>} />,
    );
    const row = view.host.querySelector("[data-part='page-header-aside']") as HTMLElement;
    const parts = Array.from(row.children).map((child) => child.getAttribute("data-part"));
    expect(parts.slice(-2)).toEqual(["page-header-views", "page-header-actions"]);
    const views = classesOf(view.host.querySelector("[data-part='page-header-views']"));
    expect(views).toEqual(expect.arrayContaining(["flex", "flex-wrap", "w-full", "min-w-0", "max-w-full", "ws-md:w-auto"]));
  });

  it("没有 views 时不留包裹层,动作行仍是最后一个子项", async () => {
    view = await mount(<PageHeader title="客户" views={null} actions={<button type="button">新建</button>} />);
    expect(view.host.querySelector("[data-part='page-header-views']")).toBeNull();
    expect(view.host.querySelector("[data-part='page-header-aside'] > div:last-child")?.getAttribute("data-part")).toBe("page-header-actions");
  });
});

/**
 * 内联返回控件。
 *
 * 之前详情页把「← 返回 X」摆成标题上方独立的一行,桌面上页头因此又高一档。改成 h1 左侧
 * 的一个圆形图标按钮:文案落到 `aria-label` / `title`,标题行高度一点没变。
 */
describe("PageHeader 的返回控件", () => {
  it("不传 back 时不渲染任何链接", async () => {
    view = await mount(<PageHeader title="考试" />);
    expect(view.host.querySelector("a")).toBeNull();
  });

  it("渲染在 h1 左边的同一行里,带 aria-label / href / test id", async () => {
    view = await mount(
      <PageHeader title="期末考试" back={{ href: "/app/exams", label: "返回考试列表", testId: "exam-back" }} />,
    );
    const link = view.host.querySelector("a") as HTMLAnchorElement;
    expect(link.getAttribute("href")).toBe("/app/exams");
    expect(link.getAttribute("aria-label")).toBe("返回考试列表");
    expect(link.getAttribute("title")).toBe("返回考试列表");
    expect(link.getAttribute("data-test-id")).toBe("exam-back");
    // 图标本身对读屏隐藏:名字只由 aria-label 给,不许读出两遍。
    expect(link.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");

    // 同一个 flex 行里,控件排在 h1 之前;标题让位给它(truncate),控件不被压扁。
    const h1 = view.host.querySelector("h1") as HTMLElement;
    expect(link.parentElement).toBe(h1.parentElement);
    expect(link.nextElementSibling).toBe(h1);
    expect(classesOf(link.parentElement)).toEqual(expect.arrayContaining(["flex", "items-center", "gap-2"]));
    // 28px = 控件尺寸档 sm = h1 行高:标题行不因返回控件长高;不再有桌面 32px 一档。
    expect(classesOf(link)).toEqual(expect.arrayContaining(["shrink-0", "rounded-full", "size-7", "easy-hit"]));
    expect(classesOf(link)).not.toContain("md:size-8");
    expect(classesOf(link)).toContain("focus-visible:ring-2");
    expect(classesOf(h1)).toContain("truncate");
  });

  it("宿主的 renderLink 接管渲染(Next Link 之类),参数带全 href / 名字 / test id", async () => {
    const seen: string[] = [];
    view = await mount(
      <PageHeader
        title="期末考试"
        back={{ href: "/app/exams", label: "返回考试列表", testId: "exam-back" }}
        renderLink={({ href, className, ariaLabel, title, testId, children }) => {
          seen.push(href, ariaLabel, title, testId ?? "");
          return (
            <a href={href} className={className} aria-label={ariaLabel} title={title} data-test-id={testId} data-host="1">
              {children}
            </a>
          );
        }}
      />,
    );
    expect(seen).toEqual(["/app/exams", "返回考试列表", "返回考试列表", "exam-back"]);
    const link = view.host.querySelector("a") as HTMLAnchorElement;
    expect(link.dataset.host).toBe("1");
    expect(link.getAttribute("aria-label")).toBe("返回考试列表");
  });

  it("没有 back 时标题不截断(长页名照旧换行)", async () => {
    view = await mount(<PageHeader title="一个相当长的页面名称" />);
    expect(classesOf(view.host.querySelector("h1"))).not.toContain("truncate");
  });
});

/**
 * 页头四槽:标题 / 状态 / 数据时间 / 动作。
 *
 * 用户风险:单据要素(申请人、编号、客户)被塞进页头,页头越堆越高;只有状态时
 * 徽标孤零零占一行。状态永远内联在 h1 之后;副信息行只放数据时间。
 */
describe("PageHeader 的状态 / 数据时间槽", () => {
  it("根节点带 data-part 与 test id", async () => {
    view = await mount(<PageHeader title="客户" testId="customers-header" />);
    const header = view.host.querySelector("header") as HTMLElement;
    expect(header.getAttribute("data-part")).toBe("page-header");
    expect(header.getAttribute("data-test-id")).toBe("customers-header");
  });

  it("状态内联在 h1 之后的同一行;副信息行只放数据时间", async () => {
    view = await mount(
      <PageHeader title="审批详情" dataAsOf={<span>数据截至 10:30</span>} status={<span>审批中</span>} />,
    );
    const h1 = view.host.querySelector("h1") as HTMLElement;
    const status = view.host.querySelector("[data-part='page-header-status']") as HTMLElement;
    expect(h1.nextElementSibling).toBe(status);
    expect(classesOf(status)).toEqual(expect.arrayContaining(["inline-flex", "shrink-0"]));
    const meta = view.host.querySelector("[data-part='page-header-meta']") as HTMLElement;
    const parts = Array.from(meta.children).map((child) => child.getAttribute("data-part"));
    expect(parts).toEqual(["page-header-data-as-of"]);
    expect(meta.textContent).toBe("数据截至 10:30");
  });

  it("只有状态时不渲染副信息行(徽标不单独占一行)", async () => {
    view = await mount(<PageHeader title="审批详情" status={<span>审批中</span>} />);
    expect(view.host.querySelector("[data-part='page-header-meta']")).toBeNull();
    expect(view.host.querySelector("h1")?.nextElementSibling?.getAttribute("data-part")).toBe("page-header-status");
  });

  it("有返回控件时 返回 → h1(截断)→ 状态 同一行", async () => {
    view = await mount(<PageHeader title="审批详情" back={{ href: "/x", label: "返回" }} status={<span>审批中</span>} />);
    const row = (view.host.querySelector("h1") as HTMLElement).parentElement as HTMLElement;
    expect(Array.from(row.children).map((child) => child.tagName.toLowerCase())).toEqual(["a", "h1", "div"]);
    expect(classesOf(view.host.querySelector("h1"))).toContain("truncate");
  });

  it("副信息行可换行、不竖排,手机间距收紧一档", async () => {
    view = await mount(<PageHeader title="审批详情" dataAsOf={<span>数据截至 10:30</span>} />);
    const meta = classesOf(view.host.querySelector("[data-part='page-header-meta']"));
    expect(meta).toEqual(expect.arrayContaining(["flex", "flex-wrap", "items-center", "gap-x-4", "max-md:gap-x-3"]));
    expect(meta).not.toContain("flex-col");
  });

  it("状态 / 数据时间为空时不留包裹层", async () => {
    view = await mount(<PageHeader title="客户" status="" dataAsOf={null} />);
    expect(view.host.querySelector("[data-part='page-header-status']")).toBeNull();
    expect(view.host.querySelector("[data-part='page-header-data-as-of']")).toBeNull();
  });

  it("没有数据时间时不渲染副信息行", async () => {
    view = await mount(<PageHeader title="客户" />);
    expect(view.host.querySelector("[data-part='page-header-meta']")).toBeNull();
  });
});

/**
 * 页签行。
 *
 * 用户风险:页签放在内容区顶部时,事实行会盖住页签;页签与页头各一条底线叠成两条。
 * 页签是页头最后一行,页头去掉下内边距,页签条 `-mb-px` 压在页头底线上。
 */
describe("PageHeader 的页签行", () => {
  it("tabs 渲染在标题 / 动作行下面,是 header 的最后一个子项;页头去掉下内边距", async () => {
    view = await mount(
      <PageHeader title="期末考试" actions={<button type="button">发布</button>} tabs={<div role="tablist">题目 / 设置</div>} />,
    );
    const header = view.host.querySelector("header") as HTMLElement;
    const tabs = view.host.querySelector("[data-part='page-header-tabs']") as HTMLElement;
    expect(tabs.parentElement).toBe(header);
    expect(header.lastElementChild).toBe(tabs);
    expect(classesOf(tabs)).toEqual(expect.arrayContaining(["-mb-px", "mt-[var(--ui-gap-md,4px)]", "max-md:mt-[min(var(--ui-gap-md,4px),8px)]"]));
    expect(classesOf(header)).not.toContain("pb-[var(--ui-page-header-pb,16px)]");
    expect(classesOf(header)).toContain("border-b");
    // 动作仍在标题行里,不跑到页签行。
    expect(tabs.querySelector("[data-part='page-header-actions']")).toBeNull();
  });

  it("没有 tabs(或为空)时不留包裹层,下内边距照旧", async () => {
    view = await mount(<PageHeader title="期末考试" tabs={null} />);
    expect(view.host.querySelector("[data-part='page-header-tabs']")).toBeNull();
    expect(classesOf(view.host.querySelector("header"))).toEqual(expect.arrayContaining(["pb-[var(--ui-page-header-pb,16px)]"]));
  });
});

/**
 * 吸顶变体。
 *
 * 用户风险:长页面(试卷编辑)滚下去后标题、发布按钮、页签都不见了;吸顶后外壳上内边距那条缝里露出正文;
 * 贴住后与正文没有高度差,正文像是从页头里长出来的。
 */
describe("PageHeader 的吸顶变体", () => {
  afterEach(() => {
    restoreObserver();
    FakeObserver.instances = [];
  });

  it("默认不吸顶:没有 sticky 类与 data-sticky / data-stuck", async () => {
    view = await mount(<PageHeader title="期末考试" />);
    const header = view.host.querySelector("header") as HTMLElement;
    expect(classesOf(header)).not.toContain("sticky");
    expect(header.hasAttribute("data-sticky")).toBe(false);
    expect(header.hasAttribute("data-stuck")).toBe(false);
    expect(header.hasAttribute("data-settled")).toBe(false);
  });

  it("sticky:吸顶 + 纸色底 + 挡板读外壳上内边距变量;阴影挂在 data-stuck 上,过渡尊重减少动态", async () => {
    view = await mount(<PageHeader title="期末考试" sticky />);
    const header = view.host.querySelector("header") as HTMLElement;
    expect(classesOf(header)).toEqual(
      expect.arrayContaining([
        "sticky",
        "-top-px",
        "z-10",
        "bg-paper-deep",
        "before:absolute",
        "before:bottom-full",
        "before:h-[var(--app-shell-main-pt,0px)]",
        "before:bg-paper-deep",
        // 挡板只在贴住时显示:未贴住时它会盖住页头上方的正文。
        "before:hidden",
        "data-[stuck=true]:before:block",
        "motion-reduce:transition-none",
      ]),
    );
    expect(header.className).toMatch(/data-\[stuck=true\]:shadow-/);
    expect(header.hasAttribute("data-sticky")).toBe(true);
    // 没有 IntersectionObserver 的环境(happy-dom):一直未贴住。
    expect(header.getAttribute("data-stuck")).toBe("false");
  });

  it("阴影过渡挂在 data-settled 上:首次观测之前不带 transition,类串里只有带条件的变体", async () => {
    view = await mount(<PageHeader title="期末考试" sticky />);
    const header = view.host.querySelector("header") as HTMLElement;
    expect(header.getAttribute("data-settled")).toBe("false");
    expect(classesOf(header)).toEqual(expect.arrayContaining(["data-[settled=true]:transition-shadow"]));
    expect(classesOf(header)).not.toContain("transition-shadow");
  });

  it("贴住 / 回到原位时切换 data-stuck,类串不变(入场动画不重放);卸载时断开观察", async () => {
    installObserver(FakeObserver);
    view = await mount(<PageHeader title="期末考试" sticky />);
    const header = view.host.querySelector("header") as HTMLElement;
    const before = header.className;
    const observer = FakeObserver.instances[0];
    expect(observer?.targets).toEqual([header]);
    expect(observer?.options?.threshold).toEqual([1]);

    await act(async () => observer?.fire(0.98));
    expect(header.getAttribute("data-stuck")).toBe("true");
    expect(header.className).toBe(before);

    await act(async () => observer?.fire(1));
    expect(header.getAttribute("data-stuck")).toBe("false");

    // 有 rootBounds 时按顶边判定:静止态比例被舍入成 0.9999 也不算贴住(顶边在 root 顶边之下)。
    await act(async () => observer?.fire(0.9999, { top: 16, rootTop: 15.5 }));
    expect(header.getAttribute("data-stuck")).toBe("false");
    // 贴住:顶边在吸顶线上方 1px,越过 0.5px 容差。
    await act(async () => observer?.fire(0.99, { top: 15, rootTop: 15.5 }));
    expect(header.getAttribute("data-stuck")).toBe("true");

    await view.unmount();
    view = null;
    expect(observer?.disconnected).toBe(true);
  });

  it("root 是最近的滚动祖先,顶边按它的上内边距收进(吸顶线从内容盒起算)", async () => {
    installObserver(FakeObserver);
    view = await mount(
      <div style={{ overflowY: "auto", paddingTop: "16px" }} data-scroll-root data-test-id="scroller">
        <div>
          <PageHeader title="期末考试" sticky />
        </div>
      </div>,
    );
    const observer = FakeObserver.instances[0];
    expect(observer?.options?.root).toBe(view.host.querySelector("[data-test-id='scroller']"));
    // 收进上内边距,再放回 0.5px 容差。
    expect(observer?.options?.rootMargin).toBe("-15.5px 0px 0px 0px");
  });

  it("没有内边距(视口做 root)时 rootMargin 向外扩 0.5px 容差", () => {
    expect(stickyRootMargin(0)).toBe("0.5px 0px 0px 0px");
    expect(stickyRootMargin(12)).toBe("-11.5px 0px 0px 0px");
  });

  it("不吸顶时不创建观察器", async () => {
    installObserver(FakeObserver);
    view = await mount(<PageHeader title="期末考试" />);
    expect(FakeObserver.instances).toHaveLength(0);
  });
});
