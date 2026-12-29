// @vitest-environment happy-dom
/**
 * 用户风险:全屏设计器盖住外壳后,键盘 Tab / 读屏仍能进到底下的侧栏与顶栏(看不见却能操作);
 * 关掉后外壳没还原就整页点不动;提示条里的「撤销」被一起冻住;按 Esc 把没保存的设计稿关掉。
 */
import { act } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { WORKSPACE_CLASS, WorkspaceOwnerScope, useInsideWorkspaceOwner } from "../shell/workspace";
import { DesignerWorkspace, type DesignerWorkspaceProps } from "./designer-workspace";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

function Workspace(props: Partial<DesignerWorkspaceProps>) {
  return (
    <DesignerWorkspace
      testId="designer"
      bar={<header data-test-id="designer-bar">表单设计</header>}
      palette={<div data-test-id="palette-full">组件库</div>}
      canvas={<div data-test-id="sheet">画布</div>}
      inspector={<div data-test-id="props">属性</div>}
      {...props}
    />
  );
}

function addToBody(html: string): HTMLElement {
  const holder = document.createElement("div");
  holder.innerHTML = html;
  const element = holder.firstElementChild as HTMLElement;
  document.body.appendChild(element);
  return element;
}

describe("DesignerWorkspace", () => {
  it("挂到 body 下,渲染顶栏与三栏;外壳与 React 宿主节点设为 inert,提示条保持可交互", async () => {
    const shell = addToBody('<div data-test-id="shell"><button>侧栏</button></div>');
    const toaster = addToBody("<div data-toaster></div>");
    view = await mount(<Workspace />);
    const root = byTestId(document.body, "designer");
    expect(root.parentElement).toBe(document.body);
    expect(root.className).toContain("fixed");
    expect(root.className).toContain("inset-0");
    expect(byTestId(root, "designer-palette").textContent).toBe("组件库");
    expect(byTestId(root, "designer-canvas").textContent).toBe("画布");
    expect(byTestId(root, "designer-inspector").textContent).toBe("属性");
    expect(shell.hasAttribute("inert")).toBe(true);
    expect(view.host.hasAttribute("inert")).toBe(true);
    expect(toaster.hasAttribute("inert")).toBe(false);
    expect(root.hasAttribute("inert")).toBe(false);
  });

  it("卸载后还原外壳,宿主原本设的 inert 不动", async () => {
    const shell = addToBody("<div></div>");
    const frozen = addToBody("<div inert></div>");
    view = await mount(<Workspace />);
    expect(shell.hasAttribute("inert")).toBe(true);
    await view.unmount();
    view = null;
    expect(shell.hasAttribute("inert")).toBe(false);
    expect(frozen.hasAttribute("inert")).toBe(true);
    expect(document.body.querySelector("[data-test-id='designer']")).toBeNull();
  });

  it("keep 指定的节点保持可交互", async () => {
    const live = addToBody('<div data-help-launcher=""></div>');
    view = await mount(<Workspace keep="[data-help-launcher]" />);
    expect(live.hasAttribute("inert")).toBe(false);
  });

  it("焦点落在被盖住的外壳时收进工作区;Esc 不卸载工作区", async () => {
    const shell = addToBody('<div><button data-test-id="shell-button">侧栏</button></div>');
    byTestId(shell, "shell-button").focus();
    view = await mount(<Workspace />);
    const root = byTestId(document.body, "designer");
    expect(root.contains(document.activeElement)).toBe(true);
    await act(async () => {
      root.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(document.body.querySelector("[data-test-id='designer']")).not.toBeNull();
  });

  it("paletteCompact:宽屏显示完整组件库、窄屏显示图标条,栅格用 56px 窄栏", async () => {
    view = await mount(<Workspace paletteCompact={<button data-test-id="palette-compact">添加</button>} />);
    const root = byTestId(document.body, "designer");
    const panes = root.querySelector<HTMLElement>("[data-part='designer-workspace-panes']");
    expect(panes?.className).toContain("grid-cols-[56px_minmax(0,1fr)_320px]");
    expect(panes?.className).toContain("xl:grid-cols-[248px_minmax(0,1fr)_360px]");
    expect(byTestId(root, "palette-full").parentElement?.className).toContain("hidden xl:block");
    expect(byTestId(root, "palette-compact").parentElement?.className).toContain("xl:hidden");
  });

  it("不给 paletteCompact 时左栏两档都是 248px;overlay 插在顶栏与三栏之间", async () => {
    view = await mount(<Workspace overlay={<div data-test-id="progress" />} />);
    const root = byTestId(document.body, "designer");
    const panes = root.querySelector<HTMLElement>("[data-part='designer-workspace-panes']");
    expect(panes?.className).toContain("grid-cols-[248px_minmax(0,1fr)_320px]");
    const order = Array.from(root.children).map((child) => child.getAttribute("data-test-id") ?? child.getAttribute("data-part"));
    expect(order).toEqual(["designer-bar", "designer-overlay", "designer-body"]);
    expect(panes?.parentElement?.getAttribute("data-test-id")).toBe("designer-body");
  });
});

/** 读出自己是否已在某个工作区所有者之内。 */
function OwnerProbe() {
  return <span data-test-id="owner-probe">{String(useInsideWorkspaceOwner())}</span>;
}

describe("DesignerWorkspace 工作区与 inert 跟踪", () => {
  it("根节点是工作区容器(ws-* 变体在层内生效),层内容处在所有者作用域里", async () => {
    view = await mount(<Workspace canvas={<OwnerProbe />} />);
    const root = byTestId(document.body, "designer");
    expect(root.classList.contains(WORKSPACE_CLASS)).toBe(true);
    expect(byTestId(root, "owner-probe").textContent).toBe("true");
  });

  it("层重挂(如切换版本时换 key):旧层里打开、仍挂在 body 下的弹层不被新层冻住", async () => {
    const shell = addToBody('<div data-test-id="shell"></div>');
    view = await mount(
      <WorkspaceOwnerScope>
        <Workspace key="v1" />
      </WorkspaceOwnerScope>,
    );
    const popup = addToBody('<div data-test-id="version-menu"><button>v2</button></div>');
    await view.rerender(
      <WorkspaceOwnerScope>
        <Workspace key="v2" />
      </WorkspaceOwnerScope>,
    );
    expect(shell.hasAttribute("inert")).toBe(true);
    expect(popup.hasAttribute("inert")).toBe(false);
  });

  it("打开期间插到层之前的外壳节点补上 inert,追加到层之后的弹层保持可交互", async () => {
    view = await mount(<Workspace />);
    const root = byTestId(document.body, "designer");
    const lateShell = document.createElement("div");
    document.body.insertBefore(lateShell, root);
    const popup = addToBody('<div role="menu"></div>');
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(lateShell.hasAttribute("inert")).toBe(true);
    expect(popup.hasAttribute("inert")).toBe(false);
  });
});

describe("DesignerWorkspace 模态语义", () => {
  it("role=dialog + aria-modal,名称缺省取文案目录(中文)", async () => {
    view = await mount(<Workspace />);
    const root = byTestId(document.body, "designer");
    expect(root.getAttribute("role")).toBe("dialog");
    expect(root.getAttribute("aria-modal")).toBe("true");
    expect(root.getAttribute("aria-label")).toBe("设计器");
  });

  it("locale=en 取英文;labels 覆盖缺省;aria-label 优先于文案目录", async () => {
    view = await mount(<Workspace locale="en" />);
    expect(byTestId(document.body, "designer").getAttribute("aria-label")).toBe("Designer");
    await view.rerender(<Workspace labels={{ name: "流程设计" }} />);
    expect(byTestId(document.body, "designer").getAttribute("aria-label")).toBe("流程设计");
    await view.rerender(<Workspace labels={{ name: "流程设计" }} aria-label="表单设计 · 采购申请" />);
    expect(byTestId(document.body, "designer").getAttribute("aria-label")).toBe("表单设计 · 采购申请");
  });
});

describe("DesignerWorkspace 单栏模式(view)", () => {
  it("给了 view:单栏占满顶栏以下,三栏保持挂载但隐藏;去掉 view 回到三栏,栏内状态还在", async () => {
    view = await mount(<Workspace view={<div data-test-id="preview">预览</div>} />);
    const root = byTestId(document.body, "designer");
    expect(root.getAttribute("data-mode")).toBe("view");
    expect(byTestId(root, "designer-view").textContent).toBe("预览");
    const panes = byTestId(root, "designer-panes");
    // 不用 display:none(滚动位置会丢):叠在单栏之下,不可见、不可交互、读屏跳过
    expect(panes.hasAttribute("hidden")).toBe(false);
    expect(panes.className).not.toMatch(/(^|\s)hidden(\s|$)/);
    expect(panes.className).toContain("invisible");
    expect(panes.className).toContain("pointer-events-none");
    expect(panes.className).toContain("absolute inset-0");
    expect(panes.hasAttribute("inert")).toBe(true);
    expect(panes.getAttribute("aria-hidden")).toBe("true");
    expect(panes.parentElement).toBe(byTestId(root, "designer-view").parentElement);
    const canvas = byTestId(root, "sheet");

    await view.rerender(<Workspace />);
    expect(root.getAttribute("data-mode")).toBe("panes");
    expect(root.querySelector("[data-test-id='designer-view']")).toBeNull();
    expect(panes.isConnected).toBe(true);
    expect(panes.className).toContain("grid");
    expect(panes.className).not.toContain("invisible");
    expect(panes.hasAttribute("inert")).toBe(false);
    expect(panes.hasAttribute("aria-hidden")).toBe(false);
    expect(byTestId(root, "sheet")).toBe(canvas);
  });

  it("加载 / 错误:只给 view 不给三栏时不渲染空栅格", async () => {
    view = await mount(<DesignerWorkspace testId="designer" bar={<header>表单设计</header>} view={<p data-test-id="loading">加载中</p>} />);
    const root = byTestId(document.body, "designer");
    expect(root.querySelector("[data-part='designer-workspace-panes']")).toBeNull();
    expect(byTestId(root, "loading").textContent).toBe("加载中");
  });

  it("view={null}(常见的 `preview ? <Preview /> : null` 写法)是三栏模式:三栏可见,没有空的单栏", async () => {
    const preview = false;
    view = await mount(<Workspace view={preview ? <div>预览</div> : null} />);
    const root = byTestId(document.body, "designer");
    expect(root.getAttribute("data-mode")).toBe("panes");
    const panes = byTestId(root, "designer-panes");
    expect(panes.hasAttribute("inert")).toBe(false);
    expect(panes.className).not.toContain("invisible");
    expect(root.querySelector("[data-test-id='designer-view']")).toBeNull();
    expect(byTestId(root, "sheet").textContent).toBe("画布");

    await view.rerender(<Workspace view={<div data-test-id="preview">预览</div>} />);
    expect(root.getAttribute("data-mode")).toBe("view");
    await view.rerender(<Workspace view={undefined} />);
    expect(root.getAttribute("data-mode")).toBe("panes");
    expect(panes.hasAttribute("inert")).toBe(false);
  });

  it("三栏模式且三栏都没给(view 为 null / undefined):主体不渲染空栅格,也没有单栏", async () => {
    view = await mount(<DesignerWorkspace testId="designer" bar={<header>表单设计</header>} view={null} />);
    const root = byTestId(document.body, "designer");
    expect(root.getAttribute("data-mode")).toBe("panes");
    expect(root.querySelector("[data-part='designer-workspace-panes']")).toBeNull();
    expect(root.querySelector("[data-part='designer-workspace-view']")).toBeNull();
    await view.rerender(<DesignerWorkspace testId="designer" bar={<header>表单设计</header>} view={undefined} />);
    expect(root.querySelector("[data-part='designer-workspace-panes']")).toBeNull();
  });
});
