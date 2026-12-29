// @vitest-environment happy-dom
/**
 * 用户风险:宿主把进度条塞进说明文字里(内容宽度,w-full 的条塌成 0);进度行给每张卡都占位,
 * 整排 KPI 下移;加载到数据到达时进度行跳高。纯 class / DOM 契约,在这里钉住。
 */
import type { ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { StatCard } from "./stat-card";
import { StatGrid } from "./stat-grid";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const originalMatchMedia = Object.getOwnPropertyDescriptor(window, "matchMedia");

let view: MountedView | null = null;

async function render(node: ReactNode): Promise<MountedView> {
  installReducedMotion(true);
  view = await mount(node);
  return view;
}

function slotOf(card: HTMLElement): HTMLElement | null {
  return card.querySelector(":scope > [data-part='stat-progress']");
}

function classes(element: Element | null): string[] {
  return (element?.className ?? "").toString().split(/\s+/);
}

afterEach(async () => {
  await view?.unmount();
  view = null;
  if (originalMatchMedia) Object.defineProperty(window, "matchMedia", originalMatchMedia);
});

describe("StatCard 进度行", () => {
  it("对象写法:库 ProgressBar sm 轨道,role=progressbar + aria,无标题 / 数值行", async () => {
    const { host } = await render(<StatCard label="学分" value={12} footnote="60%" progress={{ value: 60, "aria-label": "学分进度" }} testId="kpi" />);
    const card = byTestId(host, "kpi");
    const slot = slotOf(card);
    expect(slot).not.toBeNull();
    const bar = slot?.querySelector("[role='progressbar']");
    expect(bar?.getAttribute("aria-label")).toBe("学分进度");
    expect(bar?.getAttribute("aria-valuenow")).toBe("60");
    expect(bar?.getAttribute("aria-valuemax")).toBe("100");
    expect(classes(bar)).toContain("h-1");
    expect(slot?.querySelector("[data-part='header']")).toBeNull();
    // 进度行不在说明里,也不在页脚里。
    expect(card.querySelector("[data-part='footnote'] [role='progressbar']")).toBeNull();
    expect(card.querySelector("[data-part='footer'] [role='progressbar']")).toBeNull();
    expect(byTestId(host, "kpi-progress")).toBe(slot);
  });

  it("对象写法透传 max / tone", async () => {
    const { host } = await render(<StatCard label="工时" value={3} progress={{ value: 3, max: 4, tone: "warning", "aria-label": "工时" }} testId="kpi" />);
    const bar = byTestId(host, "kpi").querySelector("[role='progressbar']");
    expect(bar?.getAttribute("aria-valuemax")).toBe("4");
    expect(bar?.querySelector("[data-part='segment']")?.getAttribute("data-tone")).toBe("warning");
  });

  it("ReactNode 写法原样放入同一行", async () => {
    const { host } = await render(<StatCard label="完成率" value="80%" progress={<span data-test-id="custom-bar">bar</span>} testId="kpi" />);
    const slot = slotOf(byTestId(host, "kpi"));
    expect(slot?.contains(byTestId(host, "custom-bar"))).toBe(true);
  });

  it("不给 progress 不渲染进度行,不占位", async () => {
    const { host } = await render(<StatCard label="合同" value={18} hint="较上月" testId="kpi" />);
    expect(byTestId(host, "kpi").querySelector("[data-part='stat-progress']")).toBeNull();
  });

  it("加载中:进度行显示同高骨架,不渲染进度条", async () => {
    const { host } = await render(<StatCard label="学分" value={0} loading progress={{ value: 60, "aria-label": "学分进度" }} testId="kpi" />);
    const slot = slotOf(byTestId(host, "kpi"));
    expect(classes(slot)).toEqual(expect.arrayContaining(["min-h-2", "w-full", "shrink-0"]));
    expect(slot?.querySelector("[role='progressbar']")).toBeNull();
    const shimmer = slot?.querySelector(".animate-shimmer");
    expect(classes(shimmer)).toEqual(expect.arrayContaining(["h-1", "w-full"]));
  });

  it("同行混排:进度行位于数值与页脚之间,页脚仍 mt-auto 贴底,数值层不变", async () => {
    const { host } = await render(
      <StatGrid columns={2}>
        <StatCard label="学分" value={12} footnote="60%" progress={{ value: 60, "aria-label": "学分进度" }} testId="with" />
        <StatCard label="工时" value={30} footnote="目标 40" testId="without" />
      </StatGrid>,
    );
    for (const id of ["with", "without"]) {
      const card = byTestId(host, id);
      const parts = Array.from(card.children).map((el) => el.getAttribute("data-part"));
      expect(parts.filter((p) => p !== "stat-progress")).toEqual(["label", "value", "footer"]);
      expect(classes(card)).toEqual(expect.arrayContaining(["h-full", "flex-col"]));
      expect(classes(card.querySelector("[data-part='value']"))).toContain("min-h-8");
      // 带进度行的卡更高:另一张卡被网格拉高,多出的高度落在数值与页脚之间,两张卡的页脚仍贴底在同一条线上(带高不拉伸)。
      expect(classes(card.querySelector("[data-part='footer']"))).toEqual(expect.arrayContaining(["mt-auto", "min-h-7", "shrink-0"]));
    }
    const parts = Array.from(byTestId(host, "with").children).map((el) => el.getAttribute("data-part"));
    expect(parts).toEqual(["label", "value", "stat-progress", "footer"]);
  });

  it("没有页脚内容的卡:进度行仍在数值与(空)页脚带之间", async () => {
    const { host } = await render(<StatCard label="学分" value={12} progress={{ value: 60, "aria-label": "学分进度" }} testId="kpi" />);
    const parts = Array.from(byTestId(host, "kpi").children).map((el) => el.getAttribute("data-part"));
    expect(parts).toEqual(["label", "value", "stat-progress", "footer"]);
    expect(byTestId(host, "kpi").querySelector("[data-part='footer']")?.getAttribute("data-stat-footer")).toBe("empty");
  });
});
