// @vitest-environment happy-dom
/**
 * 用户风险:深色下遮罩用了 `--ink`(深色里是浅色)→ 打开对话框整页蒙一层白雾;填充色上的白字在深色的亮填充上看不清;
 * 动态流的吸顶日期条在灰色工作区上画成一条比内容区窄的白带,放进卡片里又变成灰带。
 */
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

import { installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { NavBadge } from "../shell/nav-parts";
import { Card } from "./card";
import { Dialog } from "./dialog";
import { SlideOver } from "./slide-over";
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

function byTestId(testId: string): HTMLElement {
  const node = document.body.querySelector<HTMLElement>(`[data-test-id='${testId}']`);
  if (!node) throw new Error(`missing ${testId}`);
  return node;
}

describe("overlay scrims use the always-dark scrim token", () => {
  it("Dialog backdrop", async () => {
    view = await mount(
      <Dialog open onClose={() => undefined} title="标题" labels={{ close: "关闭" }} testId="dlg">
        <p>正文</p>
      </Dialog>,
    );
    const overlay = byTestId("dlg-overlay");
    expect(overlay.className).toContain("bg-overlay-scrim/45");
    expect(overlay.className).not.toContain("backdrop-blur");
    expect(overlay.className).not.toMatch(/\bbg-ink\//);
  });

  it("SlideOver backdrop", async () => {
    view = await mount(
      <SlideOver open onClose={() => undefined} label="目录" labels={{ close: "收起" }} testId="sheet">
        <p>内容</p>
      </SlideOver>,
    );
    const backdrop = byTestId("sheet-backdrop");
    expect(backdrop.className).toContain("bg-overlay-scrim/45");
    expect(backdrop.className).not.toContain("backdrop-blur");
    expect(backdrop.className).not.toMatch(/\bbg-ink\//);
  });
});

describe("text on coloured fills follows the paper token", () => {
  it("nav badge on the signal fill", async () => {
    view = await mount(<NavBadge badge={3} />);
    const badge = view.host.querySelector<HTMLElement>("[data-nav-badge]");
    expect(badge?.className).toContain("text-paper");
    expect(badge?.className).not.toContain("text-white");
  });

  it("timeline done node", async () => {
    const steps: TimelineItem[] = [{ key: "a", title: "提交", state: "done" }, { key: "b", title: "审批", state: "current" }];
    view = await mount(<Timeline variant="steps" items={steps} />);
    const node = view.host.querySelector<HTMLElement>("[data-step-node='done']");
    expect(node?.className).toContain("text-ink-soft");
    expect(node?.className).not.toContain("text-white");
  });
});

describe("Timeline groupByDay sticky band matches its surface", () => {
  const items: TimelineItem[] = [{ key: "a", at: "2026-10-15T08:00:00Z", title: "拜访" }];
  const timeline = <Timeline items={items} groupByDay timeZone="UTC" formatDay={() => "10-15"} now={new Date("2027-01-01T00:00:00Z")} />;

  it("on the workspace → bg-paper-deep", async () => {
    view = await mount(timeline);
    const header = view.host.querySelector<HTMLElement>("[data-timeline-day] h3");
    expect(header?.className).toContain("sticky");
    expect(header?.className).toContain("bg-paper-deep");
    expect(header?.className).not.toMatch(/\bbg-paper\b(?!-)/);
  });

  it("inside a Card → bg-paper", async () => {
    view = await mount(<Card>{timeline}</Card>);
    const header = view.host.querySelector<HTMLElement>("[data-timeline-day] h3");
    expect(header?.className).toMatch(/\bbg-paper\b(?!-)/);
    expect(header?.className).not.toContain("bg-paper-deep");
  });
});
