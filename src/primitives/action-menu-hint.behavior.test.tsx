// @vitest-environment happy-dom
/**
 * 用户风险:菜单项右侧的计数 / 快捷键挤占标签、参与 typeahead 导致按首字母跳错项。
 */
import { act } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, click, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { ActionMenu, type ActionMenuItem } from "./action-menu";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

async function press(target: Element | undefined, key: string) {
  await act(async () => {
    target?.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
  });
}

function items(): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>("[data-test-id='row-menu'] [role='menuitem']"));
}

const ITEMS: ActionMenuItem[] = [
  { key: "todo", label: "待办", hint: 12 },
  { key: "save", label: "保存", hint: "Ctrl+S" },
  { key: "archive", label: "归档", hint: 3, reason: "已结案" },
];

describe("ActionMenuItem hint", () => {
  it("在标签右侧渲染 muted、等宽数字的次要文字,置灰项也有", async () => {
    view = await mount(<ActionMenu items={ITEMS} testId="row" />);
    await click(byTestId(view.host, "row"));
    const [todo, , archive] = items();
    const hint = todo?.querySelector<HTMLElement>("[data-part='menu-item-hint']");
    expect(hint?.textContent).toBe("12");
    expect(hint?.className).toContain("tabular-nums");
    expect(hint?.className).toContain("ml-auto");
    expect(archive?.querySelector("[data-part='menu-item-hint']")?.textContent).toBe("3");
    expect(todo?.getAttribute("data-text")).toBe("待办");
  });

  it("href 项同样写 data-text:textValue 参与 typeahead", async () => {
    view = await mount(
      <ActionMenu items={[{ key: "x", label: "编辑" }, { key: "open", label: "打开", textValue: "Copy link", href: "#/a", hint: 2 }]} testId="row" />,
    );
    await click(byTestId(view.host, "row"));
    const list = items();
    expect(list[1]?.tagName).toBe("A");
    expect(list[1]?.getAttribute("data-text")).toBe("Copy link");
    await press(list[0], "C");
    expect(document.activeElement).toBe(list[1]);
  });

  it("非字符串标签退回标签部分的文本,不匹配 hint", async () => {
    const items2: ActionMenuItem[] = [
      { key: "x", label: "编辑" },
      { key: "icon", label: <span>{""}</span>, hint: "Ctrl+K" },
      { key: "copy", label: <span>Copy</span> },
    ];
    view = await mount(<ActionMenu items={items2} testId="row" />);
    await click(byTestId(view.host, "row"));
    const list = items();
    await press(list[0], "C");
    expect(document.activeElement).toBe(list[2]);
  });

  it("没有 hint 时不渲染该槽位", async () => {
    view = await mount(<ActionMenu items={[{ key: "a", label: "编辑" }]} testId="row" />);
    await click(byTestId(view.host, "row"));
    expect(items()[0]?.querySelector("[data-part='menu-item-hint']")).toBeNull();
  });

  it("typeahead 只匹配标签,不匹配 hint", async () => {
    view = await mount(<ActionMenu items={ITEMS} testId="row" />);
    await click(byTestId(view.host, "row"));
    const list = items();
    await act(async () => {
      list[0]?.dispatchEvent(new KeyboardEvent("keydown", { key: "C", bubbles: true }));
    });
    expect(document.activeElement).toBe(list[0]);
  });
});
