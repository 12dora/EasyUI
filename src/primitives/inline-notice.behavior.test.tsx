// @vitest-environment happy-dom
/**
 * User risk: 行内提示的色调与播报语义脱节(错误不打断、普通提示却打断读屏),
 * 标题 / 动作按钮缺失或出现多余元素。
 */
import { act } from "react";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { MotionEntryScope, MotionPolicy } from "../motion-policy";
import { Button } from "./button";
import { InlineErrorBanner, InlineNotice, type InlineNoticeTone } from "./inline-notice";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  vi.restoreAllMocks();
  installReducedMotion(false);
  await view?.unmount();
  view = null;
});

async function render(node: Parameters<typeof mount>[0]): Promise<HTMLElement> {
  view = await mount(node);
  return byTestId(view.host, "notice");
}

describe("InlineNotice 渲染", () => {
  it("只有 message:无标题、无按钮", async () => {
    const el = await render(<InlineNotice message="已保存草稿" testId="notice" />);
    expect(el.textContent).toBe("已保存草稿");
    expect(el.querySelector(".font-medium")).toBeNull();
    expect(el.querySelector("button")).toBeNull();
  });

  it("title + message 都渲染,并透传 className", async () => {
    const el = await render(<InlineNotice title="同步失败" message="请稍后重试" className="mt-2" testId="notice" />);
    expect(el.querySelector(".font-medium")?.textContent).toBe("同步失败");
    expect(el.textContent).toContain("请稍后重试");
    expect(el.className).toContain("mt-2");
  });

  it("actionLabel + onAction → 动作按钮可点击", async () => {
    const onAction = vi.fn();
    const el = await render(<InlineNotice message="加载失败" actionLabel="重试" onAction={onAction} testId="notice" />);
    const button = el.querySelector("button");
    expect(button?.textContent).toBe("重试");
    await click(button as HTMLButtonElement);
    expect(onAction).toHaveBeenCalledTimes(1);
  });

  it("只有 actionLabel 没有 onAction → 不出按钮", async () => {
    const el = await render(<InlineNotice message="加载失败" actionLabel="重试" testId="notice" />);
    expect(el.querySelector("button")).toBeNull();
  });

  it("自定义 action 优先于 actionLabel", async () => {
    const el = await render(
      <InlineNotice message="m" actionLabel="重试" onAction={vi.fn()} action={<a href="#x">查看</a>} testId="notice" />,
    );
    expect(el.querySelector("button")).toBeNull();
    expect(el.querySelector("a")?.textContent).toBe("查看");
  });
});

describe("InlineNotice 动作列", () => {
  const actions = (el: HTMLElement) => el.querySelector<HTMLElement>("[data-part='notice-actions']");

  it("actionLabel + onAction 渲染白色描边按钮(outline sm),不是 ghost / primary", async () => {
    const el = await render(<InlineNotice message="加载失败" actionLabel="重试" onAction={vi.fn()} testId="notice" />);
    const button = el.querySelector("button") as HTMLButtonElement;
    expect(button.className).toContain("border");
    expect(button.className).toContain("bg-paper");
    expect(button.className).not.toContain("bg-action");
    expect(actions(el)?.contains(button)).toBe(true);
  });

  it("动作列是文字列之后的兄弟节点(DOM 里文字列在前),与图标 / 文字同属根", async () => {
    const el = await render(<InlineNotice title="同步失败" message="请稍后重试" actionLabel="重试" onAction={vi.fn()} testId="notice" />);
    const text = el.querySelector<HTMLElement>("[data-part='notice-text']")!;
    const column = actions(el)!;
    expect(column.parentElement).toBe(el);
    expect(text.parentElement).toBe(el);
    expect(text.nextElementSibling).toBe(column);
    expect(column.className).toContain("ml-auto");
    expect(column.className).toContain("shrink-0");
    expect(column.className).toContain("flex-wrap");
    expect(column.className).toContain("justify-end");
    expect(column.className).toContain("items-center");
    expect(text.className).toContain("min-w-0");
    expect(text.className).toContain("flex-1");
    expect(text.contains(column)).toBe(false);
  });

  it("没有动作时不渲染动作列", async () => {
    const el = await render(<InlineNotice message="m" testId="notice" />);
    expect(actions(el)).toBeNull();
    await view?.unmount();
    const half = await render(<InlineNotice message="m" actionLabel="重试" testId="notice" />);
    expect(actions(half)).toBeNull();
  });

  it("根可换行(窄容器时动作列折到下一行并靠右),垂直居中整条", async () => {
    const el = await render(<InlineNotice message="m" actionLabel="重试" onAction={vi.fn()} testId="notice" />);
    expect(el.className).toContain("flex-wrap");
    expect(el.className).toContain("items-center");
    expect(el.querySelector("[data-part='notice-text']")?.className).toContain("basis-[min(16rem,calc(100%-1.5rem))]");
  });

  it("有 title:根仍整条居中(动作列居中),图标贴文字列顶部与标题行对齐;无 title 图标不贴顶", async () => {
    const titled = await render(<InlineNotice title="同步失败" message="请稍后重试" actionLabel="重试" onAction={vi.fn()} testId="notice" />);
    expect(titled.className).toContain("items-center");
    expect(titled.querySelector("[data-part='notice-icon']")?.className).toContain("self-start");
    expect(titled.querySelector("[data-part='notice-text']")?.className).toContain("self-start");
    expect(actions(titled)?.className).not.toContain("self-start");
    await view?.unmount();
    const plain = await render(<InlineNotice message="m" actionLabel="重试" onAction={vi.fn()} testId="notice" />);
    expect(plain.querySelector("[data-part='notice-icon']")?.className).not.toContain("self-start");
  });

  it("动作渲染为空(action 元素返回 null)时动作列 empty:hidden,不占位", async () => {
    const Nothing = () => null;
    const el = await render(<InlineNotice message="m" action={<Nothing />} testId="notice" />);
    const column = actions(el)!;
    expect(column.childNodes.length).toBe(0);
    expect(column.className).toContain("empty:hidden");
  });

  it("layout 缺省 stack:可换行 + 16rem 基准;inline:不换行、基准 auto,动作列仍在文字列之后", async () => {
    const stack = await render(<InlineNotice message="m" actionLabel="重试" onAction={vi.fn()} testId="notice" />);
    expect(stack.getAttribute("data-layout")).toBe("stack");
    expect(stack.className).toContain("flex-wrap");
    await view?.unmount();
    const inline = await render(<InlineNotice layout="inline" message="m" actionLabel="退出" onAction={vi.fn()} testId="notice" />);
    expect(inline.getAttribute("data-layout")).toBe("inline");
    expect(inline.className).toContain("flex-nowrap");
    expect(inline.className).not.toContain("flex-wrap");
    const text = inline.querySelector<HTMLElement>("[data-part='notice-text']")!;
    expect(text.className).toContain("basis-auto");
    expect(text.className).not.toContain("16rem");
    expect(text.nextElementSibling).toBe(actions(inline));
    expect(actions(inline)?.className).toContain("shrink-0");
  });

  it("多个动作按传入顺序渲染在同一动作列", async () => {
    const el = await render(
      <InlineNotice
        message="m"
        action={
          <>
            <Button variant="outline" size="sm">查看</Button>
            <Button variant="outline" size="sm">重试</Button>
          </>
        }
        testId="notice"
      />,
    );
    const labels = [...(el.querySelector("[data-part='notice-actions']")?.querySelectorAll("button") ?? [])].map((b) => b.textContent);
    expect(labels).toEqual(["查看", "重试"]);
  });
});

describe("InlineNotice 色调与播报语义", () => {
  it.each<[InlineNoticeTone, string, string]>([
    ["error", "alert", "bg-signal-soft"],
    ["warning", "status", "bg-status-pending-soft"],
    ["info", "status", "bg-amber-soft"],
    ["success", "status", "bg-evergreen-soft"],
  ])("tone=%s → role=%s + %s", async (tone, role, bg) => {
    const el = await render(<InlineNotice tone={tone} message="m" testId="notice" />);
    expect(el.getAttribute("role")).toBe(role);
    expect(el.className).toContain(bg);
  });

  it("缺省 tone 为 info(礼貌播报)", async () => {
    const el = await render(<InlineNotice message="m" testId="notice" />);
    expect(el.getAttribute("role")).toBe("status");
    expect(el.className).toContain("bg-amber-soft");
  });

  it("InlineErrorBanner 固定为 error / role=alert", async () => {
    const el = await render(<InlineErrorBanner message="保存失败" testId="notice" />);
    expect(el.getAttribute("role")).toBe("alert");
    expect(el.className).toContain("bg-signal-soft");
  });
});

describe("InlineNotice 图标 / 左色条 / 字号(0.34)", () => {
  it.each<[InlineNoticeTone, string, string]>([
    ["error", "alertCircle", "--signal-ink"],
    ["warning", "alertTriangle", "--status-pending-ink"],
    ["info", "info", "--amber"],
    ["success", "checkCircle", "--evergreen-ink"],
  ])("tone=%s → %s 图标 + 3px 左色条,文字 / 图标 / 色条同为 %s(AA)", async (tone, glyph, ink) => {
    const el = await render(<InlineNotice tone={tone} message="m" testId="notice" />);
    const icon = el.querySelector("[data-part='notice-icon'] svg");
    expect(icon?.getAttribute("data-icon")).toBe(glyph);
    expect(icon?.getAttribute("aria-hidden")).toBe("true");
    const bar = el.querySelector<HTMLElement>("[data-part='notice-accent']");
    expect(bar?.getAttribute("aria-hidden")).toBe("true");
    expect(bar?.className).toContain("w-0.75");
    expect(bar?.className).toContain(`bg-[rgb(var(${ink}))]`);
    expect(el.className).toContain(`text-[rgb(var(${ink}))]`);
  });

  it("正文走字号档 text-body,不再用 Tailwind 内置 text-sm;不出现 ASCII 字标", async () => {
    const el = await render(<InlineNotice tone="warning" message="额度将满" testId="notice" />);
    expect(el.className).toContain("text-body");
    expect(el.className).not.toContain("text-sm");
    expect(el.textContent).toBe("额度将满");
  });

  it("图标框高 = 正文行高(h-5.5);单行居中、有标题时与标题行对齐", async () => {
    const single = await render(<InlineNotice message="m" testId="notice" />);
    expect(single.querySelector("[data-part='notice-icon']")?.className).toContain("h-5.5");
    expect(single.className).toContain("items-center");
    await view?.unmount();
    const titled = await render(<InlineNotice title="t" message="m" testId="notice" />);
    expect(titled.querySelector("[data-part='notice-icon']")?.className).toContain("self-start");
  });
});

/** 模拟「首屏已绘制」:此后才挂载的通知算稍后出现。 */
function paintDone(done: boolean): void {
  vi.spyOn(performance, "getEntriesByName").mockReturnValue(done ? ([{ name: "first-contentful-paint" }] as unknown as PerformanceEntryList) : []);
}

/** CollapseReveal 展开前读一次布局来落定收起态样式:读过 = 播了出现动画。 */
function trackRevealFlips(): () => boolean {
  const read: Element[] = [];
  const original = Element.prototype.getBoundingClientRect;
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    read.push(this);
    return original.call(this);
  });
  return () => read.some((element) => element.getAttribute("data-part") === "collapse-reveal");
}

const reveal = (host: HTMLElement) => host.querySelector<HTMLElement>("[data-part='collapse-reveal']");

describe("InlineNotice motion", () => {
  it("包在 CollapseReveal 里:展开态 data-open=true,通知本体仍带 testId / role", async () => {
    view = await mount(<InlineNotice tone="error" message="失败" testId="notice" />);
    expect(reveal(view.host)?.dataset.open).toBe("true");
    expect(byTestId(view.host, "notice").getAttribute("role")).toBe("alert");
    expect(reveal(view.host)?.contains(byTestId(view.host, "notice"))).toBe(true);
  });

  it("首屏里就在的通知直接展开,不播出现动画", async () => {
    paintDone(false);
    view = await mount(<InlineNotice message="同步延迟" testId="notice" />);
    expect(reveal(view.host)?.className).toContain("easy-collapse-open");
    expect(reveal(view.host)?.style.transition).toBe("");
  });

  it("稍后出现的通知:先以收起几何落定样式再展开(最终落在展开态)", async () => {
    paintDone(true);
    const flipped = trackRevealFlips();
    view = await mount(<div />);
    await view.rerender(<InlineNotice message="保存失败" testId="notice" />);
    await settle(20);
    expect(flipped()).toBe(true);
    expect(reveal(view.host)?.className).toContain("easy-collapse-open");
    expect(byTestId(view.host, "notice").textContent).toBe("保存失败");
  });

  it("首屏里就在的通知不做收起几何的落定(没有出现动画)", async () => {
    paintDone(false);
    const flipped = trackRevealFlips();
    view = await mount(<InlineNotice message="保存失败" testId="notice" />);
    await settle(20);
    expect(flipped()).toBe(false);
  });

  it("MotionEntryScope entry=false / 减少动态:稍后出现也直接展开", async () => {
    paintDone(true);
    view = await mount(
      <MotionEntryScope entry={false}>
        <InlineNotice message="a" testId="notice" />
      </MotionEntryScope>,
    );
    expect(reveal(view.host)?.className).toContain("easy-collapse-open");
    await view.unmount();
    installReducedMotion(true);
    view = await mount(<InlineNotice message="b" testId="notice" />);
    expect(reveal(view.host)?.className).toContain("easy-collapse-open");
    expect(reveal(view.host)?.style.transition).toBe("none");
  });

  it("open=false:先收起(保持关闭前的内容),退场结束后卸载", async () => {
    paintDone(false);
    view = await mount(<InlineNotice message="保存失败" open testId="notice" />);
    await view.rerender(<InlineNotice message="" open={false} testId="notice" />);
    expect(reveal(view.host)?.dataset.open).toBe("false");
    expect(reveal(view.host)?.getAttribute("aria-hidden")).toBe("true");
    expect(byTestId(view.host, "notice").textContent).toBe("保存失败");
    await settle(380);
    expect(view.host.querySelector("[data-test-id='notice']")).toBeNull();
  });

  it("open 由 false 回到 true:重新展开并换成最新内容", async () => {
    paintDone(false);
    view = await mount(<InlineNotice message="一" open testId="notice" />);
    await view.rerender(<InlineNotice message="一" open={false} testId="notice" />);
    await view.rerender(<InlineNotice message="二" open testId="notice" />);
    expect(reveal(view.host)?.dataset.open).toBe("true");
    expect(byTestId(view.host, "notice").textContent).toBe("二");
  });

  it("none / 减少动态:open=false 同一次渲染里卸载", async () => {
    paintDone(false);
    view = await mount(<MotionPolicy level="none"><InlineNotice message="x" open testId="notice" /></MotionPolicy>);
    await view.rerender(<MotionPolicy level="none"><InlineNotice message="x" open={false} testId="notice" /></MotionPolicy>);
    expect(view.host.querySelector("[data-test-id='notice']")).toBeNull();
    await view.unmount();
    installReducedMotion(true);
    view = await mount(<InlineNotice message="x" open testId="notice" />);
    await view.rerender(<InlineNotice message="x" open={false} testId="notice" />);
    expect(view.host.querySelector("[data-test-id='notice']")).toBeNull();
  });

  it("InlineErrorBanner 同样支持 open", async () => {
    paintDone(false);
    view = await mount(<InlineErrorBanner message="失败" open testId="notice" />);
    await view.rerender(<InlineErrorBanner message="失败" open={false} testId="notice" />);
    expect(reveal(view.host)?.dataset.open).toBe("false");
    expect(byTestId(view.host, "notice").getAttribute("role")).toBe("alert");
  });
});

describe("InlineNotice 水合", () => {
  it("首屏已绘制后才水合:首渲染与服务端输出一致(无水合错误、节点不重建、不播出现动画)", async () => {
    paintDone(true);
    const node = <InlineNotice tone="error" message="失败" testId="notice" />;
    const host = document.createElement("div");
    host.innerHTML = renderToString(node);
    document.body.appendChild(host);
    const serverNode = host.querySelector("[data-test-id='notice']");
    expect(serverNode).not.toBeNull();
    const flipped = trackRevealFlips();
    const errors: unknown[] = [];
    let root: Root | null = null;
    await act(async () => {
      root = hydrateRoot(host, node, { onRecoverableError: (error) => errors.push(error) });
    });
    await settle(20);
    expect(errors).toEqual([]);
    expect(host.querySelector("[data-test-id='notice']")).toBe(serverNode);
    expect(reveal(host)?.className).toContain("easy-collapse-open");
    expect(flipped()).toBe(false);
    await act(async () => (root as Root | null)?.unmount());
    host.remove();
  });
});
