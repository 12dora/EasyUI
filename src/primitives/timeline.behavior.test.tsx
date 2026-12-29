// @vitest-environment happy-dom
/**
 * 用户风险:审批链看不出走到哪一步(当前步缺 aria-current / 连接线颜色错),
 * 动态流按天分组错乱;reduced motion 下仍在闪烁光晕。
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";


vi.mock("motion/react", () => {
  function strip<T extends Record<string, unknown>>(props: T) {
    const { initial: _i, animate: _a, transition: _t, ...rest } = props;
    return rest;
  }
  return {
    MotionConfig: ({ children }: { children?: ReactNode }) => <>{children}</>,
    motion: {
      span: (props: Record<string, unknown> & { children?: ReactNode }) => <span {...strip(props)} />,
    },
  };
});

import { renderToString } from "react-dom/server";

import { installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { MotionEntryScope, MotionPolicy } from "../motion-policy";
import { Timeline, type TimelineItem } from "./timeline";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

beforeEach(() => {
  installReducedMotion(false);
});

afterEach(async () => {
  await view?.unmount();
  view = null;
});

const steps: TimelineItem[] = [
  { key: "a", title: "提交", state: "done" },
  { key: "b", title: "主管审批", state: "done", description: "同意" },
  { key: "c", title: "财务审批", state: "current" },
  { key: "d", title: "归档", state: "upcoming" },
];

describe("Timeline steps", () => {
  it("用 ol/li,当前步 aria-current=step 并带读屏文案", async () => {
    view = await mount(<Timeline variant="steps" items={steps} labels={{ current: "当前步骤" }} testId="tl" />);
    const ol = view.host.querySelector("ol[data-test-id='tl']");
    expect(ol?.querySelectorAll(":scope > li")).toHaveLength(4);
    const current = view.host.querySelector("[aria-current='step']");
    expect(current?.textContent).toContain("财务审批");
    expect(current?.querySelector(".sr-only")?.textContent).toContain("当前步骤");
    expect(view.host.querySelectorAll("[aria-current]")).toHaveLength(1);
  });

  it("连接线到最后一个 done 节点为止略深(中性),之后是 hairline;已完成节点不用 evergreen", async () => {
    view = await mount(<Timeline variant="steps" items={steps} />);
    const connectors = Array.from(view.host.querySelectorAll("[data-connector]")).map((n) => n.getAttribute("data-connector"));
    expect(connectors).toEqual(["done", "pending", "pending"]);
    const done = view.host.querySelector<HTMLElement>("[data-step-node='done']");
    expect(done?.className).toContain("text-ink-soft");
    expect(done?.getAttribute("style") ?? "").not.toContain("evergreen");
    expect(view.host.innerHTML).not.toContain("evergreen");
    expect(view.host.querySelector<HTMLElement>("[data-connector='done']")?.className).toContain("bg-hairline-strong");
    expect(view.host.querySelector("[data-step-node='upcoming']")).not.toBeNull();
    expect(view.host.textContent).toContain("同意");
  });

  it("光晕锚在 24px 图标盒自身上,不随行高拉伸", async () => {
    const tall: TimelineItem[] = [{ key: "a", title: "签收", state: "current", description: "很长的说明\n第二行\n第三行" }, { key: "b", title: "开票", state: "upcoming" }];
    view = await mount(<Timeline variant="steps" items={tall} />);
    const halo = view.host.querySelector<HTMLElement>("[data-halo]")!;
    const box = halo.parentElement!;
    expect(box.getAttribute("data-step-node")).toBe("current");
    for (const cls of ["h-6", "w-6", "shrink-0", "rounded-full", "relative"]) expect(box.classList.contains(cls)).toBe(true);
    // 图标盒是 li 的直接子元素(固定 24px),中间没有会被 flex 拉伸的包裹层。
    expect(box.parentElement?.tagName).toBe("LI");
    expect(halo.classList.contains("absolute")).toBe(true);
    expect(halo.classList.contains("rounded-full")).toBe(true);
    expect(halo.className).not.toMatch(/(^|\s)-?(top|bottom|inset-y|h|min-h)-/);
    expect(box.textContent).toBe("1");
  });

  it("reduced motion:光晕静止、不做入场动画", async () => {
    installReducedMotion(true);
    view = await mount(<Timeline variant="steps" items={steps} />);
    expect(view.host.querySelector("[data-halo='static']")).not.toBeNull();
    expect(view.host.querySelector("[data-halo='glow']")).toBeNull();
    expect(view.host.querySelector("li")?.classList.contains("easy-motion-enter")).toBe(false);
  });

  it("默认动效:光晕只做不透明度呼吸(无缩放)+ CSS 入场类,错峰写进 --easy-motion-delay", async () => {
    view = await mount(<Timeline variant="steps" items={steps} />);
    const halo = view.host.querySelector<HTMLElement>("[data-halo='glow']");
    expect(halo?.classList.contains("easy-step-halo")).toBe(true);
    // 不再由 motion/react 驱动:没有内联 transform / scale;呼吸在 CSS 关键帧里,只动 opacity。
    expect(halo?.getAttribute("style") ?? "").not.toMatch(/scale|transform/);
    const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../theme.css"), "utf8");
    const frames = /@keyframes easyStepGlow \{([\s\S]*?)\n\}/.exec(css)?.[1] ?? "";
    expect(frames).toContain("opacity");
    expect(frames).not.toMatch(/scale|transform/);
    const duration = Number(/animation: easyStepGlow ([\d.]+)s/.exec(css)?.[1]);
    expect(duration).toBeGreaterThanOrEqual(2.4);
    const items = Array.from(view.host.querySelectorAll("ol > li"));
    expect(items[0]?.classList.contains("easy-motion-enter")).toBe(true);
    expect(items[1]?.classList.contains("easy-motion-enter")).toBe(true);
  });

  it("MotionPolicy level=none:光晕静止、无入场类", async () => {
    view = await mount(
      <MotionPolicy level="none">
        <Timeline variant="steps" items={steps} />
      </MotionPolicy>,
    );
    expect(view.host.querySelector("[data-halo='static']")).not.toBeNull();
    expect(view.host.querySelector("[data-halo='glow']")).toBeNull();
    expect(view.host.querySelector("li")?.classList.contains("easy-motion-enter")).toBe(false);
  });

  it("motion=\"none\":光晕静止、无入场类(不挂 MotionPolicy 也生效)", async () => {
    view = await mount(<Timeline variant="steps" items={steps} motion="none" />);
    expect(view.host.querySelector("[data-halo='static']")).not.toBeNull();
    expect(view.host.querySelector("li")?.classList.contains("easy-motion-enter")).toBe(false);
  });

  it("motion={ duration } 改入场时长;条目 test id 为 ${testId}-item-<key>", async () => {
    view = await mount(<Timeline variant="steps" items={steps} motion={{ duration: 0.5 }} testId="tl" />);
    const first = view.host.querySelector<HTMLElement>("[data-test-id='tl-item-a']");
    expect(first?.classList.contains("easy-motion-enter")).toBe(true);
    expect(first?.getAttribute("style")).toContain("--easy-motion-duration: 0.5s");
    expect(first?.getAttribute("style")).toContain("--easy-motion-distance: 4px");
    await view.rerender(<Timeline items={steps} />);
    expect(view.host.querySelector("[data-test-id^='timeline-item-']")).toBeNull();
  });

  it("SSR 输出不含 opacity:0 内联样式(没有脚本也能看到内容)", () => {
    const html = renderToString(<Timeline variant="steps" items={steps} />);
    expect(html).toContain("easy-motion-enter");
    expect(html).not.toMatch(/opacity:\s*0/);
  });
});

describe("Timeline activity", () => {
  it("按天分组并使用 today 标签与 formatDay,时间来自 formatTime", async () => {
    const now = new Date();
    const old = new Date(2020, 0, 2, 9, 5).toISOString();
    const items: TimelineItem[] = [
      { key: "1", at: now.toISOString(), title: "新建客户", actor: "张三" },
      { key: "2", at: now.toISOString(), title: "跟进" },
      { key: "3", at: old, title: "导入" },
    ];
    view = await mount(
      <Timeline items={items} groupByDay labels={{ today: "今天" }} formatDay={() => "更早"} formatTime={() => "HH"} testId="act" />,
    );
    const heads = Array.from(view.host.querySelectorAll("h3")).map((h) => h.textContent);
    expect(heads).toEqual(["今天", "更早"]);
    expect(view.host.querySelectorAll("section")).toHaveLength(2);
    expect(view.host.querySelectorAll("time")[0]?.textContent).toBe("HH");
    expect(view.host.textContent).toContain("张三");
  });

  it("空列表显示 emptyText;meta 覆盖时间;renderLink 渲染链接", async () => {
    view = await mount(<Timeline items={[]} emptyText="暂无动态" />);
    expect(view.host.textContent).toBe("暂无动态");
    await view.unmount();
    view = await mount(
      <Timeline
        items={[{ key: "x", title: "报价单", href: "/q/1", meta: "M", at: new Date().toISOString(), renderLink: ({ href, children }) => <a data-custom href={href}>{children}</a> }]}
      />,
    );
    expect(view.host.querySelector("a[data-custom]")?.getAttribute("href")).toBe("/q/1");
    expect(view.host.querySelector("time")).toBeNull();
    expect(view.host.textContent).toContain("M");
  });

  it("按 timeZone 分组与格式化时间:跨 UTC 午夜仍归同一天,today/yesterday 以 now 为准", async () => {
    // 上海时间 2026-10-16 07:30 与 2026-10-15 23:30;UTC 下前者是 10-15 23:30。
    const items: TimelineItem[] = [
      { key: "a", at: "2026-10-15T23:30:00Z", title: "甲" },
      { key: "b", at: "2026-10-15T15:30:00Z", title: "乙" },
      { key: "c", at: "2026-10-15T16:30:00Z", title: "丙" },
    ];
    view = await mount(
      <Timeline items={items} groupByDay now={new Date("2026-10-16T04:00:00Z")} labels={{ today: "今天", yesterday: "昨天" }} />,
    );
    const heads = Array.from(view.host.querySelectorAll("h3")).map((h) => h.textContent);
    // 不相邻的同一天(甲、丙)合并为一组,组键不重复。
    expect(heads).toEqual(["今天", "昨天"]);
    expect(view.host.querySelectorAll("section")).toHaveLength(2);
    expect(view.host.querySelector("section")?.getAttribute("data-timeline-day")).toBe("2026-10-16");
    expect(Array.from(view.host.querySelectorAll("time")).map((t) => t.textContent)).toEqual(["07:30", "00:30", "23:30"]);
  });

  it("timeZone=UTC 时按 UTC 输出", async () => {
    view = await mount(<Timeline items={[{ key: "a", at: "2026-10-15T23:30:00Z", title: "甲" }]} groupByDay timeZone="UTC" formatDay={(iso) => iso.slice(0, 10)} now={new Date("2027-01-01T00:00:00Z")} />);
    expect(view.host.querySelector("section")?.getAttribute("data-timeline-day")).toBe("2026-10-15");
    expect(view.host.querySelector("time")?.textContent).toBe("23:30");
  });
});

describe("Timeline · 入场作用域", () => {
  it("MotionEntryScope entry={false} 之下条目不挂入场类;作用域开着照常错峰入场", async () => {
    view = await mount(
      <>
        <div data-test-id="off">
          <MotionEntryScope entry={false}>
            <Timeline variant="steps" items={steps} />
          </MotionEntryScope>
        </div>
        <div data-test-id="on">
          <Timeline variant="steps" items={steps} />
        </div>
      </>,
    );
    const off = Array.from(view.host.querySelectorAll("[data-test-id='off'] ol > li"));
    expect(off.length).toBeGreaterThan(0);
    for (const li of off) expect(li.classList.contains("easy-motion-enter")).toBe(false);
    expect(view.host.querySelector("[data-test-id='on'] ol > li")?.classList.contains("easy-motion-enter")).toBe(true);
  });
});
