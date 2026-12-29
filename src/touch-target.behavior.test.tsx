// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { mount, type MountedView } from "./enterprise/behavior-test-utils";
import { Button, buttonClasses } from "./primitives/button";
import { Checkbox } from "./primitives/checkbox";
import { ICON_BUTTON, TEXT_BUTTON } from "./primitives/date-calendar-parts";
import { PageBackLink } from "./primitives/page-header";
import { SegmentedToggle } from "./primitives/segmented-toggle";
import { Switch } from "./primitives/switch";
import { TabList } from "./primitives/tabs";

const theme = readFileSync(resolve(import.meta.dirname, "theme.css"), "utf8");

let view: MountedView | undefined;
afterEach(async () => {
  await view?.unmount();
  view = undefined;
});

function hasHit(element: Element | null): boolean {
  return (element?.getAttribute("class") ?? "").split(/\s+/).includes("easy-hit");
}

/**
 * 分段选项走 easy-hit;视觉高度不随粗指针变化。平时没有任何一层带 overflow(::after 不被裁,无需留位);
 * 根节点的盒子不外扩(对齐巡检量根节点)。放不下进入横向滚动时的 13px 留位见 segmented-toggle.behavior.test。
 */
const classOf = (element: Element | null | undefined): string => element?.getAttribute("class") ?? "";

/** 根 / 轨道 / 选项行都在,且都不带 overflow(::after 不被裁)。 */
function expectNoClipLayers(root: Element, option: Element): void {
  for (const layer of [root, root.querySelector("[data-part='segmented-track']"), option.closest("[data-part='segmented-scroller']")]) {
    expect(layer).toBeTruthy();
    expect(classOf(layer)).not.toContain("overflow-");
  }
}

function expectSegmentedHitArea(option: Element | null): void {
  expect(hasHit(option)).toBe(true);
  const root = option?.closest("[data-part='segmented-toggle']");
  if (!option || !root) throw new Error("missing segmented option / root");
  expectNoClipLayers(root, option);
  expect(classOf(root)).not.toContain("-m-");
  expect(classOf(root)).not.toContain("p-2");
  expect(classOf(option.parentElement)).not.toContain("[@media(pointer:coarse)]:h-");
}

describe("触控命中区 easy-hit", () => {
  it("theme.css 在粗指针下把命中区补到 44px", () => {
    expect(theme).toMatch(/@media \(pointer: coarse\)\s*\{[\s\S]*\.easy-hit::after[\s\S]*max\(100%, 44px\)/);
    expect(theme).toContain("env(safe-area-inset-bottom)");
  });

  it("Button 各档(含 40px 的 lg,仍不足 44px)与图标按钮都带 easy-hit", () => {
    for (const size of ["xs", "sm", "md", "lg"] as const) {
      expect(buttonClasses({ size }).split(/\s+/)).toContain("easy-hit");
    }
    expect(buttonClasses({ size: "lg", iconOnly: true }).split(/\s+/)).toContain("easy-hit");
  });

  it("渲染出的控件带 easy-hit", async () => {
    view = await mount(
      <div>
        <Button size="sm">保存</Button>
        <Checkbox aria-label="选择" />
        <Switch checked={false} onChange={() => undefined} aria-label="启用" />
        <TabList idBase="t" aria-label="视图" tabs={[{ key: "a", label: "概览" }]} activeKey="a" onSelect={() => undefined} />
        <SegmentedToggle value="d" options={[{ value: "d", label: "日" }]} onChange={() => undefined} aria-label="粒度" />
        <PageBackLink back={{ href: "/list", label: "返回列表" }} />
      </div>,
    );
    const host = view.host;
    expect(hasHit(host.querySelector("button"))).toBe(true);
    expect(hasHit(host.querySelector("input[type='checkbox']"))).toBe(true);
    expect(hasHit(host.querySelector("[role='switch']"))).toBe(true);
    // 页签一律带 easy-hit;滚动 / 收起容器裁掉纵向 ::after,触屏另加高到 44px。
    const tab = host.querySelector("[role='tab']");
    expect(hasHit(tab)).toBe(true);
    expect(tab?.getAttribute("class")).toContain("[@media(pointer:coarse)]:min-h-11");
    expectSegmentedHitArea(host.querySelector("[data-active]"));
    const back = host.querySelector("a[aria-label='返回列表']");
    expect(hasHit(back)).toBe(true);
    expect(back?.querySelector("svg")).not.toBeNull();
  });

  it("日历导航按钮带 easy-hit", () => {
    expect(ICON_BUTTON.split(/\s+/)).toContain("easy-hit");
    expect(TEXT_BUTTON.split(/\s+/)).toContain("easy-hit");
  });
});
