/**
 * 类型回归:行动作(列表行 / 表格行)的强调由位置决定 —— `RowAction` / `ListRowAction` 没有 `variant`,写了就编译不过;
 * 标题带动作(`CardHeaderAction`)只有 link / outline。表格 `actions` 与 `actionsColumn` 只有 `items`(+ 字符串 `note`),没有宿主 `render`。
 * 真正的检查在类型检查阶段(`pnpm exec tsc --noEmit -p tsconfig.type-tests.json`),运行期是空操作。
 */
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";

import { actionsColumn } from "../table/column-preset-actions";
import type { DataTableActions } from "../table/data-table-actions";
import type { CardHeaderAction } from "./card-header-actions";
import type { ListRowAction, RowAction } from "./list-row";

describe("行动作的类型约束", () => {
  it("RowAction / ListRowAction 不接受 variant;danger / loading / href 照常", () => {
    const ok: RowAction = { key: "a", label: "办理", onSelect: () => undefined, danger: false, loading: true, href: "/x", disabled: false, testId: "a" };
    const alias: ListRowAction = ok;
    // onSelect 收到触发的点击事件(露出按钮与「⋯」菜单项同一类型);ariaLabel 作读屏名
    const withEvent: RowAction = { key: "f", label: "跟进", ariaLabel: "跟进 甲客户", onSelect: (event) => void event.metaKey };
    const noArgs: RowAction = { key: "g", label: "查看", onSelect: () => undefined };
    expect([withEvent, noArgs]).toHaveLength(2);
    // @ts-expect-error 行动作没有 primary
    const primary: RowAction = { key: "p", label: "确认出库", variant: "primary" };
    // @ts-expect-error 行动作没有 outline
    const outline: ListRowAction = { key: "o", label: "关联", variant: "outline" };
    // @ts-expect-error 行动作连 link 也不写(位置决定)
    const link: RowAction = { key: "l", label: "查看", variant: "link" };
    expect([ok, alias, primary, outline, link]).toHaveLength(5);
  });

  it("CardHeaderAction 只有 link / outline", () => {
    const command: CardHeaderAction = { key: "n", label: "新建", variant: "outline" };
    // @ts-expect-error 标题带没有填充主按钮
    const primary: CardHeaderAction = { key: "p", label: "提交", variant: "primary" };
    expect([command, primary]).toHaveLength(2);
  });

  it("表格 actions / actionsColumn:只有 items,note 只收字符串", () => {
    const items: DataTableActions<{ id: string }> = { title: "操作", items: (row) => [{ key: "v", label: row.id }], note: () => "已锁定" };
    // @ts-expect-error 表格 actions 没有 render
    const render: DataTableActions<{ id: string }> = { title: "操作", items: () => [], render: (row: { id: string }): ReactNode => row.id };
    // @ts-expect-error items 必给
    const missing: DataTableActions<{ id: string }> = { title: "操作" };
    // @ts-expect-error note 放不进按钮(只收字符串)
    const node: DataTableActions<{ id: string }> = { title: "操作", items: () => [], note: (): ReactNode => null as unknown as ReactNode };
    // @ts-expect-error 表格行动作同样没有 variant
    const variant: DataTableActions<{ id: string }> = { title: "操作", items: () => [{ key: "a", label: "审核", variant: "primary" }] };
    const column = actionsColumn<{ id: string }>({ title: "操作" }, { items: () => [] });
    // @ts-expect-error actionsColumn 的列定义没有 render
    const withRender = actionsColumn<{ id: string }>({ title: "操作", render: () => null }, { items: () => [] });
    // 只做类型检查,不调用(运行期缺 options 会抛错)
    // @ts-expect-error actionsColumn 必须给 items
    const noItems = () => actionsColumn<{ id: string }>({ title: "操作" });
    expect([items, render, missing, node, variant, column, withRender, noItems]).toHaveLength(8);
  });
});
