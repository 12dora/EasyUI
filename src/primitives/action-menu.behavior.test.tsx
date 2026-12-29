// @vitest-environment happy-dom
/**
 * User risk: 行内「更多」菜单被表格 / 工作区裁剪、键盘无法操作、关闭后焦点丢到 body;
 * 服务端拒绝的动作被藏起来(用户不知道为什么没有),或 key 缺失的动作被错误显示。
 */
import { act, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { PermissionProvider } from "../permission/permission";
import { toastBus } from "../toast";
import { UiLocaleProvider } from "../ui-locale";
import { ActionMenu, MenuButton, SplitButton, type ActionMenuItem } from "./action-menu";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
  toastBus.clear();
});

async function render(node: ReactNode) {
  view = await mount(node);
  return view.host;
}

async function key(target: Element, keyName: string) {
  await act(async () => {
    target.dispatchEvent(new KeyboardEvent("keydown", { key: keyName, bubbles: true }));
  });
}

async function pointerDown(target: Element) {
  await act(async () => {
    target.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
  });
}

function menu(): HTMLElement | null {
  return document.querySelector<HTMLElement>("[data-test-id='row-menu']");
}

/** 只取当前菜单内的项:PopoverSurface 的退场克隆(inert、无 testId)会在 body 上短暂停留。 */
function items(): HTMLElement[] {
  return Array.from(menu()?.querySelectorAll<HTMLElement>("[role='menuitem']") ?? []);
}

function baseItems(onEdit = vi.fn()): ActionMenuItem[] {
  return [
    { key: "edit", label: "编辑", onSelect: onEdit },
    { key: "copy", label: "复制" },
    { key: "archive", label: "归档", action: { allowed: false, reason: "已结案的客户不能归档" } },
    { key: "secret", label: "导出", action: null },
    { key: "delete", label: "删除", danger: true },
  ];
}

describe("ActionMenu 触发器与文案", () => {
  it("默认是图标按钮,读屏名称来自双语目录(中文缺省)", async () => {
    const host = await render(<ActionMenu items={baseItems()} testId="row" />);
    const trigger = byTestId(host, "row");
    expect(trigger.getAttribute("aria-label")).toBe("更多操作");
    expect(trigger.getAttribute("aria-haspopup")).toBe("menu");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
  });

  it("跟随 UiLocaleProvider;labels 逐键覆盖", async () => {
    const host = await render(
      <UiLocaleProvider locale="en">
        <ActionMenu items={baseItems()} testId="row" />
        <ActionMenu items={baseItems()} testId="bulk" labels={{ more: "Bulk actions" }} />
      </UiLocaleProvider>,
    );
    expect(byTestId(host, "row").getAttribute("aria-label")).toBe("More actions");
    expect(byTestId(host, "bulk").getAttribute("aria-label")).toBe("Bulk actions");
  });

  it("所有项都是缺失的 key 时不渲染触发器", async () => {
    const host = await render(<ActionMenu items={[{ key: "a", label: "A", action: null }]} testId="row" />);
    expect(host.querySelector("[data-test-id='row']")).toBeNull();
  });

  it("renderTrigger 逃生口拿到 ARIA 与开合属性", async () => {
    const host = await render(
      <ActionMenu
        items={baseItems()}
        testId="row"
        renderTrigger={({ ref, props }) => (
          <span ref={ref} role="button" tabIndex={0} data-test-id="custom" {...props}>
            自定义
          </span>
        )}
      />,
    );
    await click(byTestId(host, "custom"));
    expect(menu()).not.toBeNull();
    expect(byTestId(host, "custom").getAttribute("aria-expanded")).toBe("true");
  });
});

describe("ActionMenu 菜单", () => {
  it("portal 到 body、role=menu,项按权限隐藏 / 置灰,testId 逐项", async () => {
    const host = await render(<ActionMenu items={baseItems()} testId="row" />);
    await click(byTestId(host, "row"));
    const panel = menu();
    expect(panel).not.toBeNull();
    expect(host.contains(panel)).toBe(false);
    expect(panel?.getAttribute("role")).toBe("menu");
    expect(items().map((item) => item.textContent)).toEqual(["编辑", "复制", "归档", "删除"]);
    const archive = byTestId(document.body, "row-item-archive");
    expect(archive.getAttribute("aria-disabled")).toBe("true");
    expect(archive.getAttribute("title")).toBe("已结案的客户不能归档");
    expect(byTestId(document.body, "row-item-delete").getAttribute("data-danger")).toBe("true");
  });

  it("打开即聚焦第一项;↑↓ 循环、Home/End、typeahead", async () => {
    const host = await render(<ActionMenu items={baseItems()} testId="row" />);
    await click(byTestId(host, "row"));
    const list = items();
    expect(document.activeElement).toBe(list[0]);
    await key(list[0] as HTMLElement, "ArrowUp");
    expect(document.activeElement).toBe(list[3]);
    await key(list[3] as HTMLElement, "Home");
    expect(document.activeElement).toBe(list[0]);
    await key(list[0] as HTMLElement, "End");
    expect(document.activeElement).toBe(list[3]);
    await key(list[3] as HTMLElement, "ArrowDown");
    expect(document.activeElement).toBe(list[0]);
    await key(list[0] as HTMLElement, "归");
    expect(document.activeElement).toBe(list[2]);
  });

  it("typeahead 忽略输入法按键(组字中 / keyCode 229)", async () => {
    const host = await render(<ActionMenu items={baseItems()} testId="row" />);
    await click(byTestId(host, "row"));
    const list = items();
    await act(async () => {
      list[0]?.dispatchEvent(new KeyboardEvent("keydown", { key: "归", isComposing: true, bubbles: true }));
    });
    expect(document.activeElement).toBe(list[0]);
    await act(async () => {
      list[0]?.dispatchEvent(new KeyboardEvent("keydown", { key: "删", keyCode: 229, bubbles: true }));
    });
    expect(document.activeElement).toBe(list[0]);
    await key(list[0] as HTMLElement, "删");
    expect(document.activeElement).toBe(list[3]);
  });

  it("触发器上 ↑ 打开并聚焦最后一项", async () => {
    const host = await render(<ActionMenu items={baseItems()} testId="row" />);
    await key(byTestId(host, "row"), "ArrowUp");
    const list = items();
    expect(document.activeElement).toBe(list[list.length - 1]);
  });

  it("选中命令项:关闭、回调、焦点回到触发器", async () => {
    const onEdit = vi.fn();
    const host = await render(<ActionMenu items={baseItems(onEdit)} testId="row" />);
    const trigger = byTestId(host, "row");
    await click(trigger);
    await click(byTestId(document.body, "row-item-edit"));
    expect(onEdit).toHaveBeenCalledTimes(1);
    expect(menu()).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it("置灰项:toast 说明原因,菜单不关", async () => {
    const host = await render(<ActionMenu items={baseItems()} testId="row" />);
    await click(byTestId(host, "row"));
    await click(byTestId(document.body, "row-item-archive"));
    expect(toastBus.getSnapshot().map((t) => `${t.variant}:${t.message}`)).toEqual(["warning:已结案的客户不能归档"]);
    expect(menu()).not.toBeNull();
  });

  it("Esc 关闭并还焦点;点外面关闭", async () => {
    const host = await render(
      <>
        <ActionMenu items={baseItems()} testId="row" />
        <span data-test-id="outside">外面</span>
      </>,
    );
    const trigger = byTestId(host, "row");
    await click(trigger);
    await key(items()[1] as HTMLElement, "Escape");
    expect(menu()).toBeNull();
    expect(document.activeElement).toBe(trigger);

    await click(trigger);
    await pointerDown(byTestId(host, "outside"));
    expect(menu()).toBeNull();
  });

  it("href 项渲染为链接(无 Router Provider 时原生 <a>)", async () => {
    const host = await render(<ActionMenu items={[{ key: "open", label: "查看详情", href: "/customers/7" }]} testId="row" />);
    await click(byTestId(host, "row"));
    const link = byTestId(document.body, "row-item-open");
    expect(link.tagName).toBe("A");
    expect(link.getAttribute("href")).toBe("/customers/7");
    expect(link.getAttribute("role")).toBe("menuitem");
  });

  it("客户端权限码:有原因置灰、无原因隐藏", async () => {
    const list: ActionMenuItem[] = [
      { key: "edit", label: "编辑", permission: "customer.edit" },
      { key: "delete", label: "删除", permission: "customer.delete" },
    ];
    const host = await render(
      <PermissionProvider has={(code) => code === "customer.edit"}>
        <ActionMenu items={list} testId="row" />
      </PermissionProvider>,
    );
    await click(byTestId(host, "row"));
    expect(items().map((item) => item.textContent)).toEqual(["编辑"]);
  });
});

describe("ActionMenu 视口适配", () => {
  it("面板限高并内部滚动(手机长菜单的下方项可达)", async () => {
    const host = await render(<ActionMenu items={baseItems()} testId="row" />);
    await click(byTestId(host, "row"));
    const panel = menu() as HTMLElement;
    expect(panel.style.overflowY).toBe("auto");
    expect(panel.style.maxHeight).toMatch(/px$/);
  });

  it("触发器完全滚出视口 → 菜单关闭", async () => {
    const host = await render(<ActionMenu items={baseItems()} testId="row" />);
    const trigger = byTestId(host, "row");
    await click(trigger);
    expect(menu()).not.toBeNull();
    trigger.getBoundingClientRect = () => ({ top: -80, bottom: -52, left: 10, right: 38, width: 28, height: 28, x: 10, y: -80, toJSON: () => ({}) }) as DOMRect;
    await act(async () => {
      window.dispatchEvent(new Event("scroll"));
      // 位置重算按帧合并
      await new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)));
    });
    expect(menu()).toBeNull();
  });
});

describe("MenuButton / SplitButton", () => {
  it("MenuButton:文字按钮 + 箭头,点开菜单", async () => {
    const host = await render(
      <MenuButton items={baseItems()} testId="export">
        导出
      </MenuButton>,
    );
    const trigger = byTestId(host, "export");
    expect(trigger.textContent).toBe("导出");
    expect(trigger.querySelector("svg[data-icon='chevronDown']")).not.toBeNull();
    await click(trigger);
    expect(document.querySelector("[data-test-id='export-menu']")).not.toBeNull();
  });

  it("SplitButton:两半同尺寸、相邻边去圆角;主动作与菜单各自工作", async () => {
    const onCreate = vi.fn();
    const host = await render(
      <SplitButton items={baseItems()} onClick={onCreate} size="sm" testId="create">
        新建
      </SplitButton>,
    );
    const primary = byTestId(host, "create");
    const toggle = byTestId(host, "create-more");
    expect(primary.className).toContain("rounded-r-none");
    expect(toggle.className).toContain("rounded-l-none");
    expect(primary.className).toContain("h-6");
    expect(toggle.className).toContain("h-6");
    expect(toggle.getAttribute("aria-label")).toBe("更多操作");
    await click(primary);
    expect(onCreate).toHaveBeenCalledTimes(1);
    await click(toggle);
    expect(document.querySelector("[data-test-id='create-more-menu']")).not.toBeNull();
  });

  it("SplitButton / MenuButton 支持 secondary:链接档浅底,下拉半边带淡分隔线", async () => {
    const host = await render(
      <>
        <SplitButton items={baseItems()} variant="secondary" testId="sec">
          保存
        </SplitButton>
        <MenuButton items={baseItems()} variant="secondary" testId="sec-menu">
          导出
        </MenuButton>
      </>,
    );
    for (const id of ["sec", "sec-more", "sec-menu"]) {
      expect(byTestId(host, id).className).toContain("bg-secondary-fill");
      expect(byTestId(host, id).className).toContain("text-secondary-ink");
    }
    expect(byTestId(host, "sec-more").className).toContain("border-l-secondary-ink/20");
  });

  it("SplitButton:主动作 key 缺失 → 渲染普通 MenuButton(outline、带文案,不是裸箭头)", async () => {
    const host = await render(
      <SplitButton items={baseItems()} action={null} testId="create" menuLabel="批量操作">
        新建
      </SplitButton>,
    );
    expect(host.querySelector("[data-test-id='create']")).toBeNull();
    const toggle = byTestId(host, "create-more");
    expect(toggle.className).not.toContain("rounded-l-none");
    expect(host.querySelector("[data-part='split-button']")).toBeNull();
    const plain = await mount(<MenuButton items={baseItems()} testId="plain">批量操作</MenuButton>);
    expect(toggle.className).toBe(byTestId(plain.host, "plain").className);
    await plain.unmount();
    expect(toggle.textContent).toBe("批量操作");
    expect(toggle.getAttribute("aria-label")).toBeNull();
    expect(toggle.querySelector("svg[data-icon='chevronDown']")).not.toBeNull();
    await click(toggle);
    expect(document.querySelector("[data-test-id='create-more-menu']")).not.toBeNull();
  });

  it("SplitButton:主动作隐藏时宿主显式传的 variant 照用", async () => {
    const host = await render(
      <SplitButton items={baseItems()} action={null} variant="primary" testId="create">
        新建
      </SplitButton>,
    );
    const plain = await mount(<MenuButton items={baseItems()} variant="primary" testId="plain">更多操作</MenuButton>);
    expect(byTestId(host, "create-more").className).toBe(byTestId(plain.host, "plain").className);
    await plain.unmount();
  });

  it("SplitButton:主动作隐藏且无 menuLabel → 菜单按钮文案缺省为「更多操作」", async () => {
    const host = await render(
      <SplitButton items={baseItems()} action={null} testId="create">
        新建
      </SplitButton>,
    );
    expect(byTestId(host, "create-more").textContent).toBe("更多操作");
  });

  it("SplitButton:menuLabel 作为下拉半边的可见文案,仍贴着主动作", async () => {
    const host = await render(
      <SplitButton items={baseItems()} onClick={vi.fn()} testId="create" menuLabel="批量操作">
        新建
      </SplitButton>,
    );
    const toggle = byTestId(host, "create-more");
    expect(toggle.textContent).toBe("批量操作");
    expect(toggle.className).toContain("rounded-l-none");
    expect(toggle.getAttribute("aria-label")).toBeNull();
  });

  it("SplitButton:menuTestId 覆盖下拉半边与菜单的 testId", async () => {
    const host = await render(
      <SplitButton items={baseItems()} onClick={vi.fn()} testId="create" menuTestId="bulk">
        新建
      </SplitButton>,
    );
    expect(host.querySelector("[data-test-id='create-more']")).toBeNull();
    await click(byTestId(host, "bulk"));
    expect(document.querySelector("[data-test-id='bulk-menu']")).not.toBeNull();
  });
});
