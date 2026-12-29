// @vitest-environment happy-dom
/**
 * BackToTop / FloatAction / GuideTour。
 * 用户风险:AppShell 里滚的是 <main>,回到顶部却去滚窗口、点了没反应;引导层按 Esc 关不掉、看过了每次还弹。
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { MotionPolicy } from "../motion-policy";
import { Dialog } from "../primitives/dialog";
import { BackToTop, FloatAction, floatOffsetStyle } from "./float-action";
import { GuideTour, resolveTourTarget } from "./guide-tour";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
  window.localStorage.clear();
});

async function esc(): Promise<void> {
  await act(async () => {
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
  });
  await settle(30);
}

describe("BackToTop", () => {
  it("滚动根取最近的 <main>,滚过阈值后出现「回到顶部」,MotionPolicy none 时立即跳顶", async () => {
    view = await mount(
      <MotionPolicy level="none">
        <main style={{ overflowY: "auto", height: 100 }} data-test-id="main">
          <div style={{ height: 2000 }} />
          <BackToTop testId="top" visibilityHeight={10} />
        </main>
      </MotionPolicy>,
    );
    const main = document.querySelector<HTMLElement>('[data-test-id="main"]')!;
    await act(async () => {
      main.scrollTop = 500;
      main.dispatchEvent(new Event("scroll"));
    });
    await settle(50);
    const button = document.querySelector<HTMLElement>('[data-test-id="top"]');
    expect(button).not.toBeNull();
    expect(button!.getAttribute("aria-label")).toBe("回到顶部");
    expect(button!.className).toContain("easy-hit");
    await act(async () => button!.click());
    await settle(50);
    expect(main.scrollTop).toBe(0);
  });

  it("定位走 .easy-float-edge(与底栏共用安全区令牌),offsetBottom 写入 --easy-float-offset", async () => {
    expect(floatOffsetStyle({ offsetBottom: 80 })).toEqual({ "--easy-float-offset": "80px" });
    expect(floatOffsetStyle({})).toBeUndefined();
  });

  it("显式 target 优先;不在滚动容器里时回退到窗口", async () => {
    const box = document.createElement("div");
    document.body.appendChild(box);
    const target = vi.fn(() => box);
    view = await mount(<BackToTop testId="top" target={target} visibilityHeight={10} />);
    await settle(30);
    expect(target).toHaveBeenCalled();
    await view.unmount();
    const listen = vi.spyOn(window, "addEventListener");
    view = await mount(<BackToTop testId="top" visibilityHeight={10} />);
    await settle(30);
    expect(listen.mock.calls.some(([type]) => type === "scroll")).toBe(true);
    listen.mockRestore();
  });
});

describe("FloatAction", () => {
  it("单项渲染一个带名称的按钮", async () => {
    const onClick = vi.fn();
    view = await mount(<FloatAction testId="fa" items={[{ key: "add", icon: "+", label: "新建", onClick }]} />);
    const button = document.querySelector<HTMLElement>('[data-test-id="fa-add"]')!;
    expect(button.getAttribute("aria-label")).toBe("新建");
    expect(button.className).toContain("easy-float-edge");
    await act(async () => button.click());
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("多项渲染按钮组,主按钮缺省名称「更多操作」,可经 labels 覆盖", async () => {
    const items = [
      { key: "a", icon: "+", label: "新建" },
      { key: "b", icon: "?", label: "帮助" },
    ];
    view = await mount(<FloatAction testId="fa" items={items} icon="+" />);
    expect(document.querySelector('[aria-label="更多操作"]')).not.toBeNull();
    await view.unmount();
    view = await mount(<FloatAction testId="fa" items={items} icon="+" labels={{ actions: "快捷" }} />);
    expect(document.querySelector('[aria-label="快捷"]')).not.toBeNull();
  });
});

describe("GuideTour", () => {
  it("带 storageKey 时首次自动打开,Esc 关闭并记为已看过", async () => {
    view = await mount(
      <>
        <button data-test-id="target">目标</button>
        <GuideTour testId="tour" storageKey="tour-seen" steps={[{ target: "target", title: "第一步", description: "说明" }]} />
      </>,
    );
    await settle(50);
    expect(document.querySelector('[data-test-id="tour-step-0"]')).not.toBeNull();
    expect(document.body.textContent?.replace(/\s/g, "")).toContain("完成");
    await esc();
    expect(window.localStorage.getItem("tour-seen")).toBe("1");
  });

  it("存储不可用时不抛错,照常自动打开", async () => {
    const spy = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("denied");
    });
    view = await mount(<GuideTour testId="tour" storageKey="tour-seen" steps={[{ title: "第一步" }]} />);
    await settle(30);
    expect(document.querySelector('[data-test-id="tour-step-0"]')).not.toBeNull();
    spy.mockRestore();
  });

  it("目标缺失或零尺寸(隐藏)时返回 null 居中;视口外但可见的目标照常返回,交给 antd 滚入", () => {
    document.body.innerHTML = '<button data-test-id="t">x</button>';
    const el = document.querySelector<HTMLElement>('[data-test-id="t"]')!;
    expect(resolveTourTarget("missing")).toBeNull();
    el.getBoundingClientRect = () => ({ x: 0, y: 0, width: 0, height: 0, top: 0, left: 0, right: 0, bottom: 0, toJSON: () => ({}) });
    expect(resolveTourTarget("t")).toBeNull();
    el.getBoundingClientRect = () => ({ x: 0, y: 5000, width: 40, height: 20, top: 5000, left: 0, right: 40, bottom: 5020, toJSON: () => ({}) });
    expect(resolveTourTarget("t")).toBe(el);
  });

  it("跳过按钮的名称与文字一致;完成只关闭一次并回调 onFinish", async () => {
    const onOpenChange = vi.fn();
    const onFinish = vi.fn();
    view = await mount(<GuideTour open onOpenChange={onOpenChange} onFinish={onFinish} steps={[{ title: "唯一一步" }]} />);
    await settle(50);
    expect(document.querySelector('[aria-label="跳过"]')).not.toBeNull();
    const done = Array.from(document.querySelectorAll("button")).find((b) => b.textContent?.replace(/\s/g, "") === "完成")!;
    await act(async () => done.click());
    await settle(30);
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledTimes(1);
  });

  it("引导开在对话框之上时,第一次 Esc 只关引导", async () => {
    const onDialogClose = vi.fn();
    const onOpenChange = vi.fn();
    view = await mount(
      <Dialog open onClose={onDialogClose} title="详情" testId="dlg">
        <GuideTour open onOpenChange={onOpenChange} steps={[{ title: "第一步" }]} />
      </Dialog>,
    );
    await settle(50);
    await esc();
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(onDialogClose).not.toHaveBeenCalled();
  });

  it("←/→ 换步并 preventDefault;步骤里输入框中的方向键只移光标,不换步", async () => {
    view = await mount(
      <GuideTour
        open
        testId="tour"
        steps={[{ title: "第一步", description: <input data-test-id="step-input" defaultValue="abc" /> }, { title: "第二步" }]}
      />,
    );
    await settle(50);
    const input = document.querySelector<HTMLInputElement>('[data-test-id="step-input"]')!;
    input.focus();
    const inInput = new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true });
    await act(async () => {
      input.dispatchEvent(inInput);
    });
    expect(inInput.defaultPrevented).toBe(false);
    expect(document.querySelector('[data-test-id="tour-step-0"]')).not.toBeNull();
    expect(document.activeElement).toBe(input);
    const handled = new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true });
    handled.preventDefault();
    await act(async () => {
      document.body.dispatchEvent(handled);
    });
    expect(document.querySelector('[data-test-id="tour-step-0"]')).not.toBeNull();
    const nav = new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true });
    await act(async () => {
      document.body.dispatchEvent(nav);
    });
    await settle(30);
    expect(nav.defaultPrevented).toBe(true);
    expect(document.querySelector('[data-test-id="tour-step-1"]')).not.toBeNull();
  });

  it("已看过不再自动打开", async () => {
    window.localStorage.setItem("tour-seen", "1");
    view = await mount(<GuideTour testId="tour" storageKey="tour-seen" steps={[{ title: "第一步" }]} />);
    await settle(30);
    expect(document.querySelector('[data-test-id="tour-step-0"]')).toBeNull();
  });

  it("受控 open:Esc 调 onOpenChange(false)", async () => {
    const onOpenChange = vi.fn();
    view = await mount(<GuideTour open onOpenChange={onOpenChange} steps={[{ title: "第一步" }, { title: "第二步" }]} labels={{ next: "继续" }} />);
    await settle(50);
    expect(document.body.textContent?.replace(/\s/g, "")).toContain("继续");
    await esc();
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});

/** theme.css 里某条选择器的声明块(到第一个 `}`)。 */
function ruleOf(css: string, selector: string): string {
  const at = css.indexOf(`${selector} {`);
  expect(at, `theme.css 中找不到 ${selector}`).toBeGreaterThan(-1);
  const block = css.slice(at);
  return block.slice(0, block.indexOf("}"));
}

describe("GuideTour 标题行", () => {
  it("标题与关闭钮同在第一行:标题单行(过长才省略)、关闭钮按文字取宽不浮动", async () => {
    view = await mount(<GuideTour testId="tour" open labels={{ skip: "关闭" }} steps={[{ title: "在这里处理" }]} />);
    await settle(30);
    const close = document.querySelector<HTMLElement>(".ant-tour-close")!;
    expect(close.closest(".easy-guide-tour")).not.toBeNull();
    expect(close.tagName).toBe("BUTTON");
    expect(close.getAttribute("type")).toBe("button");
    expect(close.getAttribute("aria-label")).toBe("关闭");
    expect(close.querySelector('[data-test-id="tour-skip"]')!.textContent).toBe("关闭");
    // 关闭钮与标题行都是面板的直接子节点(网格排列依赖这一点)。
    const section = close.closest(".ant-tour-section")!;
    expect(close.parentElement).toBe(section);
    expect(section.querySelector(":scope > .ant-tour-header .ant-tour-title")!.textContent).toBe("在这里处理");
    // 过长省略时悬停看全文:标题节点带 title(取渲染文字)。
    expect(section.querySelector('[data-part="guide-tour-title"]')!.getAttribute("title")).toBe("在这里处理");
  });

  it("样式:面板两列网格,标题单行过长才省略,关闭钮按文字取宽且不浮动", () => {
    const css = readFileSync(join(__dirname, "..", "theme.css"), "utf8");
    const grid = ruleOf(css, ".easy-guide-tour .ant-tour-section");
    expect(grid).toContain("display: grid;");
    expect(grid).toContain("grid-template-columns: minmax(0, 1fr) auto;");
    expect(grid).toMatch(/min-width: min\(/);
    const header = ruleOf(css, ".easy-guide-tour .ant-tour-section > .ant-tour-header");
    for (const decl of ["grid-row: 1;", "grid-column: 1;", "min-width: 0;"]) expect(header, decl).toContain(decl);
    const title = ruleOf(css, '.easy-guide-tour .ant-tour-title > [data-part="guide-tour-title"]');
    for (const decl of ["white-space: nowrap;", "text-overflow: ellipsis;", "overflow: hidden;"]) expect(title, decl).toContain(decl);
    const button = ruleOf(css, ".easy-guide-tour .ant-tour-section > .ant-tour-close");
    for (const decl of ["grid-row: 1;", "grid-column: 2;", "width: auto;", "height: auto;", "white-space: nowrap;", "padding-inline: 4px;"]) {
      expect(button, decl).toContain(decl);
    }
    // 不再浮动:浮动正是短标题逐字折行的原因。
    const block = css.slice(css.indexOf("/* GuideTour(`easy-guide-tour`"), css.indexOf("/* Never show a focus box"));
    expect(block).not.toMatch(/float:/);
  });
});
