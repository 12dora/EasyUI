// @vitest-environment happy-dom
/**
 * 用户风险:常驻页签(目录 / 笔记 / 问答)切走再切回,子树一旦被重挂,滚动位置、草稿与已加载的列表全丢;
 * 隐藏的页签若还能 Tab 进去,键盘用户会落进看不见的面板。切换动画要顺着页签的方向滑入,
 * 首次渲染不该播;减少动态效果时这些动画必须在主题的兜底名单里被关掉。
 */
import { readFileSync } from "node:fs";
import { URL as NodeURL } from "node:url";
import { act, useEffect, useState } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { tabPanelId, tabTriggerId } from "./tabs";
import { TabSwitch, TabSwitchPanel } from "./tab-switch";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ORDER = ["outline", "notes", "qa"] as const;
let view: MountedView | null = null;
let mounts: string[] = [];

afterEach(async () => {
  await view?.unmount();
  view = null;
  mounts = [];
});

function Probe({ name }: { name: string }) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    mounts.push(name);
  }, [name]);
  return (
    <button type="button" data-test-id={`${name}-probe`} onClick={() => setCount((value) => value + 1)}>
      {count}
    </button>
  );
}

function ui(activeKey: string, options: { qaKeepMounted?: boolean; order?: readonly string[] } = {}) {
  return (
    <TabSwitch idBase="side" activeKey={activeKey} order={options.order ?? ORDER}>
      <TabSwitchPanel tab="outline" keepMounted testId="panel-outline" className="flex-1">
        <Probe name="outline" />
      </TabSwitchPanel>
      <TabSwitchPanel tab="notes" keepMounted testId="panel-notes">
        <Probe name="notes" />
      </TabSwitchPanel>
      <TabSwitchPanel tab="qa" keepMounted={options.qaKeepMounted ?? false} testId="panel-qa">
        <Probe name="qa" />
      </TabSwitchPanel>
    </TabSwitch>
  );
}

function panel(name: string): HTMLElement | null {
  return document.body.querySelector<HTMLElement>(`[data-test-id='panel-${name}']`);
}

function requirePanel(name: string): HTMLElement {
  const node = panel(name);
  if (!node) throw new Error(`panel ${name} not mounted`);
  return node;
}

function enterClasses(node: HTMLElement): string[] {
  return Array.from(node.classList).filter((name) => name.startsWith("easy-tab-switch-enter"));
}

describe("TabSwitch", () => {
  it("首次渲染:当前面板可见且不播动画;从未访问的面板(常驻或否)都不挂载", async () => {
    view = await mount(ui("outline"));
    const outline = requirePanel("outline");
    expect(outline.hidden).toBe(false);
    expect(outline.getAttribute("data-state")).toBe("active");
    expect(enterClasses(outline)).toEqual([]);
    expect(outline.classList.contains("flex-1")).toBe(true);
    expect(outline.id).toBe(tabPanelId("side", "outline"));
    expect(outline.getAttribute("aria-labelledby")).toBe(tabTriggerId("side", "outline"));
    expect(outline.getAttribute("role")).toBe("tabpanel");

    expect(panel("notes")).toBeNull();
    expect(panel("qa")).toBeNull();
  });

  it("访问过的常驻面板切走后 hidden + inert", async () => {
    view = await mount(ui("outline"));
    await view.rerender(ui("notes"));
    await view.rerender(ui("outline"));
    const notes = requirePanel("notes");
    expect(notes.hidden).toBe(true);
    expect(notes.hasAttribute("inert")).toBe(true);
    expect(notes.getAttribute("data-state")).toBe("inactive");
  });

  it("keepMounted 默认为 true:未传时访问过的面板切走后仍挂载", async () => {
    const plain = (key: string) => (
      <TabSwitch idBase="d" activeKey={key} order={["a", "b"]}>
        <TabSwitchPanel tab="a" testId="panel-a">
          <Probe name="a" />
        </TabSwitchPanel>
        <TabSwitchPanel tab="b" testId="panel-b">
          <Probe name="b" />
        </TabSwitchPanel>
      </TabSwitch>
    );
    view = await mount(plain("a"));
    await view.rerender(plain("b"));
    expect(requirePanel("a").hidden).toBe(true);
    await view.rerender(plain("a"));
    expect(mounts.filter((name) => name === "a")).toHaveLength(1);
  });

  it("motion=none 时切换不带任何动效类", async () => {
    const off = (key: string) => (
      <TabSwitch idBase="n" activeKey={key} order={ORDER} motion="none">
        <TabSwitchPanel tab="outline" testId="panel-outline">
          <Probe name="outline" />
        </TabSwitchPanel>
        <TabSwitchPanel tab="notes" testId="panel-notes">
          <Probe name="notes" />
        </TabSwitchPanel>
      </TabSwitch>
    );
    view = await mount(off("outline"));
    await view.rerender(off("notes"));
    expect(enterClasses(requirePanel("notes"))).toEqual([]);
    expect(requirePanel("notes").classList.contains("easy-motion-fade")).toBe(false);
    expect(requirePanel("notes").hasAttribute("data-enter-direction")).toBe(false);
  });

  it("往后切从右侧滑入(forward),往前切从左侧滑入(backward)", async () => {
    view = await mount(ui("outline", { qaKeepMounted: true }));
    await view.rerender(ui("qa", { qaKeepMounted: true }));
    const qa = requirePanel("qa");
    expect(enterClasses(qa)).toEqual(["easy-tab-switch-enter-forward"]);
    expect(qa.getAttribute("data-enter-direction")).toBe("forward");
    expect(enterClasses(requirePanel("outline"))).toEqual([]);
    expect(requirePanel("outline").hidden).toBe(true);

    await view.rerender(ui("notes", { qaKeepMounted: true }));
    const notes = requirePanel("notes");
    expect(enterClasses(notes)).toEqual(["easy-tab-switch-enter-backward"]);
    expect(notes.getAttribute("data-enter-direction")).toBe("backward");
    expect(enterClasses(requirePanel("qa"))).toEqual([]);
  });

  it("不在 order 里的页签只淡入,不报错", async () => {
    view = await mount(ui("outline", { order: ["outline"] }));
    await view.rerender(ui("notes", { order: ["outline"] }));
    expect(enterClasses(requirePanel("notes"))).toEqual(["easy-tab-switch-enter-fade"]);
  });

});

describe("TabSwitch 常驻与动效", () => {
  it("切走再切回不重挂子树:同一个 DOM 节点、子组件状态保留,且只淡入不重放滑入", async () => {
    view = await mount(ui("outline"));
    const outline = requirePanel("outline");
    const probe = outline.querySelector<HTMLElement>("[data-test-id='outline-probe']");
    if (!probe) throw new Error("probe missing");
    await act(async () => {
      probe.click();
    });
    expect(probe.textContent).toBe("1");

    await view.rerender(ui("notes"));
    await view.rerender(ui("outline"));
    expect(requirePanel("outline")).toBe(outline);
    expect(probe.isConnected).toBe(true);
    expect(probe.textContent).toBe("1");
    expect(mounts.filter((name) => name === "outline")).toHaveLength(1);
    expect(enterClasses(outline)).toEqual([]);
    expect(outline.classList.contains("easy-motion-fade")).toBe(true);
  });

  it("keepMounted=false:切走即卸载,切回重新挂载并播入场", async () => {
    view = await mount(ui("qa"));
    expect(panel("qa")).not.toBeNull();
    await view.rerender(ui("outline"));
    expect(panel("qa")).toBeNull();
    await view.rerender(ui("qa"));
    expect(enterClasses(requirePanel("qa"))).toEqual(["easy-tab-switch-enter-forward"]);
    expect(mounts.filter((name) => name === "qa")).toHaveLength(2);
  });

  it("滑入播完即摘掉类名,外层隐藏再显示不会重放", async () => {
    view = await mount(ui("outline"));
    await view.rerender(ui("notes"));
    const notes = requirePanel("notes");
    expect(enterClasses(notes)).toEqual(["easy-tab-switch-enter-forward"]);
    await act(async () => {
      notes.dispatchEvent(new Event("animationend", { bubbles: true }));
    });
    expect(enterClasses(notes)).toEqual([]);
    expect(notes.hasAttribute("data-enter-direction")).toBe(false);
  });

  it("滑入读取 navigation 规格:motion 局部覆盖写入面板 CSS 变量", async () => {
    const tuned = (key: string) => (
      <TabSwitch idBase="t" activeKey={key} order={ORDER} motion={{ duration: 0.5 }}>
        <TabSwitchPanel tab="outline" testId="panel-outline">
          <Probe name="outline" />
        </TabSwitchPanel>
        <TabSwitchPanel tab="notes" testId="panel-notes">
          <Probe name="notes" />
        </TabSwitchPanel>
      </TabSwitch>
    );
    view = await mount(tuned("outline"));
    await view.rerender(tuned("notes"));
    const notes = requirePanel("notes");
    expect(enterClasses(notes)).toEqual(["easy-tab-switch-enter-forward"]);
    expect(notes.style.getPropertyValue("--easy-motion-duration")).toBe("0.5s");
  });

  it("位移取 navigation 规格:默认 0(只淡入),motion={{ distance }} 才滑入", async () => {
    const tuned = (key: string, distance?: number) => (
      <TabSwitch idBase="t" activeKey={key} order={ORDER} motion={distance === undefined ? undefined : { distance }}>
        <TabSwitchPanel tab="outline" testId="panel-outline">
          <Probe name="outline" />
        </TabSwitchPanel>
        <TabSwitchPanel tab="notes" testId="panel-notes">
          <Probe name="notes" />
        </TabSwitchPanel>
      </TabSwitch>
    );
    view = await mount(tuned("outline"));
    await view.rerender(tuned("notes"));
    expect(requirePanel("notes").style.getPropertyValue("--easy-motion-distance")).toBe("0px");
    await view.unmount();
    view = await mount(tuned("outline", 12));
    await view.rerender(tuned("notes", 12));
    expect(requirePanel("notes").style.getPropertyValue("--easy-motion-distance")).toBe("12px");
  });

  it("滑入关键帧的位移读 --easy-motion-distance", () => {
    const theme = readFileSync(new NodeURL("../theme.css", import.meta.url), "utf8");
    const keyframes = theme.slice(theme.indexOf("@keyframes easyTabSwitchInForward"), theme.indexOf("/* AsyncStateTransition crossfade"));
    expect(keyframes).toMatch(/translateX\(var\(--easy-motion-distance, 12px\)\)/);
    expect(keyframes).toMatch(/translateX\(calc\(-1 \* var\(--easy-motion-distance, 12px\)\)\)/);
  });
});

describe("theme.css 减少动态效果兜底", () => {
  const theme = readFileSync(new NodeURL("../theme.css", import.meta.url), "utf8");
  const reducedBlocks = theme
    .split("@media (prefers-reduced-motion: reduce)")
    .slice(1)
    .map((chunk) => chunk.split("@media")[0] ?? "");

  it.each([
    ".easy-tab-switch-enter-forward",
    ".easy-tab-switch-enter-backward",
    ".easy-tab-switch-enter-fade",
    ".easy-drawer-panel-enter-right",
    ".easy-drawer-panel-exit-right",
    ".easy-rail",
  ])("%s 在 reduced-motion 名单里", (selector) => {
    expect(reducedBlocks.some((block) => block.includes(selector))).toBe(true);
  });

  it("新增动效只用 --duration-* 令牌,不写裸时长", () => {
    const start = theme.indexOf("/* CollapsibleRail");
    const end = theme.indexOf("/* AsyncStateTransition crossfade");
    expect(start).toBeGreaterThan(-1);
    const block = theme.slice(start, end);
    expect(block).not.toMatch(/\d+m?s\b/);
    expect(block).toMatch(/var\(--duration-base\)/);
    expect(block).toMatch(/var\(--duration-fast\)/);
  });

  it("页签滑入读取 --easy-motion-duration / --easy-motion-ease", () => {
    const rule = theme.slice(theme.indexOf(".easy-tab-switch-enter-forward {"), theme.indexOf("@keyframes easyTabSwitchInForward"));
    expect(rule).toMatch(/var\(--easy-motion-duration, var\(--duration-fast\)\)/);
    expect(rule).toMatch(/var\(--easy-motion-ease, var\(--ease-out-paper\)\)/);
  });
});
