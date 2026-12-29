// @vitest-environment happy-dom
/**
 * 用户风险:同一列表里一排同名动作(「跟进」)读屏分不清;动作收进「⋯」后与露出时行为不同(修饰键点击丢了事件、进行中仍可点)。
 * 钉住 `ListRow actions` 的「⋯」溢出:超过 2 个时收进菜单、键盘可展开、进行中项置灰;`ariaLabel` 作露出按钮与菜单项的读屏名;
 * 行动作 `onSelect` 在露出按钮与菜单项上都收到触发的点击事件(菜单走 `ActionMenuItem.onSelectEvent`,通用 `onSelect` 仍是无参回调)。
 */
import { act, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { click, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { List, ListRow, type ListRowAction } from "./list-row";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.restoreAllMocks();
  document.body.querySelectorAll("[role='menu']").forEach((node) => node.remove());
});

/** 挂载并等操作格分包到达。 */
async function mountList(node: ReactNode): Promise<MountedView> {
  const mounted = await mount(node);
  for (let attempt = 0; attempt < 150 && mounted.host.querySelector("[data-part='list-row-actions'][data-pending]"); attempt++) await settle(15);
  return mounted;
}

async function waitForMenu(): Promise<HTMLElement> {
  for (let i = 0; i < 80; i++) {
    const menu = document.body.querySelector<HTMLElement>("[role='menu']");
    if (menu) return menu;
    await settle(15);
  }
  throw new Error("溢出菜单未打开");
}

async function pressKey(element: Element, key: string): Promise<void> {
  await act(async () => {
    element.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
  });
}

describe("ListRow actions — 溢出菜单与键盘操作", () => {
  it("超过 2 个操作时露出前 2 个，其余进「⋯」菜单，支持点击与键盘展开", async () => {
    const onThird = vi.fn();
    const actions: ListRowAction[] = [
      { key: "erp", label: "已在 ERP 处理", testId: "act-1" },
      { key: "link", label: "关联出库单", testId: "act-2" },
      { key: "out", label: "出库", onSelect: onThird, testId: "act-3" },
      { key: "busy-item", label: "处理中", loading: true, onSelect: onThird, testId: "act-4" },
    ];
    view = await mountList(
      <List>
        <ListRow testId="multi" title="待出库领用" actions={actions} />
      </List>,
    );

    const bar = view.host.querySelector<HTMLElement>("[data-test-id='multi-actions']")!;
    expect(bar.getAttribute("data-visible")).toBe("2");
    expect(view.host.querySelector("[data-test-id='act-1']")).not.toBeNull();
    expect(view.host.querySelector("[data-test-id='act-2']")).not.toBeNull();
    expect(view.host.querySelector("[data-test-id='act-3']")).toBeNull();

    const more = view.host.querySelector<HTMLButtonElement>("[data-test-id='multi-actions-more']")!;
    expect(more).not.toBeNull();
    // 键盘 ArrowDown 展开溢出菜单
    await pressKey(more, "ArrowDown");
    const menu = await waitForMenu();
    const item3 = menu.querySelector<HTMLElement>("[data-test-id='act-3']")!;
    const item4 = menu.querySelector<HTMLElement>("[data-test-id='act-4']")!;
    expect(item3).not.toBeNull();
    expect(item4.getAttribute("aria-disabled")).toBe("true");

    await click(item3);
    expect(onThird).toHaveBeenCalledTimes(1);
  });

  it("ariaLabel 作露出按钮与「⋯」菜单项的读屏名;onSelect 两处都收到触发的点击事件(可看修饰键)", async () => {
    const seen: { key: string; type: string; meta: boolean }[] = [];
    const record = (key: string) => (event: { type: string; metaKey: boolean }) => seen.push({ key, type: event.type, meta: event.metaKey });
    const actions: ListRowAction[] = [
      { key: "a", label: "跟进", ariaLabel: "跟进 甲客户", onSelect: record("a"), testId: "fu-1" },
      { key: "b", label: "跟进", ariaLabel: "跟进 乙客户", onSelect: record("b"), testId: "fu-2" },
      { key: "c", label: "跟进", ariaLabel: "跟进 丙客户", onSelect: record("c"), testId: "fu-3" },
    ];
    view = await mountList(
      <List>
        <ListRow testId="fu" title="跟进队列" actions={actions} />
      </List>,
    );
    const visible = view.host.querySelector<HTMLElement>("[data-test-id='fu-1']")!;
    expect(visible.getAttribute("aria-label")).toBe("跟进 甲客户");
    await act(async () => {
      visible.dispatchEvent(new MouseEvent("click", { bubbles: true, metaKey: true }));
    });
    expect(seen.at(-1)).toEqual({ key: "a", type: "click", meta: true });

    await pressKey(view.host.querySelector("[data-test-id='fu-actions-more']")!, "ArrowDown");
    const menu = await waitForMenu();
    const item = menu.querySelector<HTMLElement>("[data-test-id='fu-3']")!;
    expect(item.getAttribute("role")).toBe("menuitem");
    expect(item.getAttribute("aria-label")).toBe("跟进 丙客户");
    await act(async () => {
      item.dispatchEvent(new MouseEvent("click", { bubbles: true, metaKey: true }));
    });
    expect(seen.at(-1)).toEqual({ key: "c", type: "click", meta: true });
  });

  it("外部链接写 target / rel:露出的链接与收进「⋯」的菜单项都在新窗口打开", async () => {
    const external = { href: "https://example.com/c", target: "_blank", rel: "noopener noreferrer" };
    const actions: ListRowAction[] = [
      { key: "a", label: "确认订阅", ...external, testId: "ext-a" },
      { key: "b", label: "查看", testId: "ext-b" },
      { key: "c", label: "帮助", ...external, testId: "ext-c" },
    ];
    view = await mountList(
      <List>
        <ListRow testId="ext" title="外部链接" actions={actions} />
      </List>,
    );
    const shown = view.host.querySelector("[data-test-id='ext-a']");
    expect([shown?.getAttribute("target"), shown?.getAttribute("rel")]).toEqual(["_blank", "noopener noreferrer"]);
    await click(view.host.querySelector("[aria-haspopup='menu']"));
    const item = (await waitForMenu()).querySelector("[data-test-id='ext-c']");
    const link = item?.closest("a") ?? item?.querySelector("a") ?? item;
    expect([link?.getAttribute("target"), link?.getAttribute("rel")]).toEqual(["_blank", "noopener noreferrer"]);
  });
});

