// @vitest-environment happy-dom
/**
 * 用户风险:拖拽排序被停用(无权限、保存中、按列排序中)时拖柄只是变灰,键盘 / 读屏 / 触屏用户不知道为什么拖不动;
 * 或者停用后仍能拿起、吞掉按键,切换开关时整张表重挂。
 */
import type { ColumnsType } from "antd/es/table";
import { act } from "react";
import { describe, expect, it } from "vitest";

import { byTestId, click } from "../enterprise/behavior-test-utils";
import { CompactLayoutProvider } from "../primitives/use-compact-layout";
import { EasyRouterProvider } from "../router";
import { sortableDisabled } from "./table-sortable";
import { TABLE_SORT_LABELS_EN } from "./table-sortable-model";
import {
  fire,
  handleOf,
  installSortableHooks,
  key,
  layoutRows,
  navigate,
  pointer,
  reasonOf,
  render,
  reorder,
  rowOf,
  table,
  view,
  type Row,
} from "./table-sortable-test-utils";

installSortableHooks();

describe("sortable — disabled", () => {
  it("disabled:拖柄 aria-disabled 置灰、拿不起;切换开关不重挂表体", async () => {
    const host = await render(table({ sortable: { onReorder: reorder, disabled: true } }));
    const tbody = host.querySelector("tbody");
    const handle = handleOf(host, "a");
    expect(handle.getAttribute("aria-disabled")).toBe("true");
    await key(handle, " ");
    expect(handle.getAttribute("aria-pressed")).toBe("false");
    await view?.rerender(
      <EasyRouterProvider router={{ navigate }}>
        <CompactLayoutProvider compact={false}>{table({ sortable: { onReorder: reorder, disabled: false } })}</CompactLayoutProvider>
      </EasyRouterProvider>,
    );
    expect(host.querySelector("tbody")).toBe(tbody);
    expect(handleOf(host, "a").hasAttribute("aria-disabled")).toBe(false);
  });

  it("ClientTable 表头排序生效时自动停用", async () => {
    const columns: ColumnsType<Row> = [{ title: "名称", dataIndex: "name", key: "name", sorter: (a, b) => a.name.localeCompare(b.name) }];
    const host = await render(table({ columns }));
    expect(handleOf(host, "a").hasAttribute("aria-disabled")).toBe(false);
    const header = host.querySelector("th.ant-table-column-has-sorters");
    expect(header).not.toBeNull();
    await click(header as Element);
    expect(handleOf(host, "a").getAttribute("aria-disabled")).toBe("true");
  });

  it("列排序造成的停用:拖柄仍可聚焦,title + aria-describedby 说明原因,清掉排序后恢复", async () => {
    const columns: ColumnsType<Row> = [{ title: "名称", dataIndex: "name", key: "name", sorter: (a, b) => a.name.localeCompare(b.name) }];
    const host = await render(table({ columns, defaultSort: { key: "name", order: "asc" } }));
    const handle = handleOf(host, "a");
    expect(handle.getAttribute("aria-disabled")).toBe("true");
    expect(handle.hasAttribute("disabled")).toBe(false);
    await act(async () => handle.focus());
    expect(document.activeElement).toBe(handle);
    expect(handle.getAttribute("title")).toBe("按列排序时不能拖动");
    expect(reasonOf(handle)).toBe("按列排序时不能拖动");
    expect(handle.getAttribute("aria-label")).toBe("拖动排序");
    await view?.rerender(
      <EasyRouterProvider router={{ navigate }}>
        <CompactLayoutProvider compact={false}>{table({ columns, sort: null })}</CompactLayoutProvider>
      </EasyRouterProvider>,
    );
    expect(handleOf(host, "a").hasAttribute("aria-disabled")).toBe(false);
    expect(handleOf(host, "a").getAttribute("title")).toBe("拖动排序");
    expect(handleOf(host, "a").hasAttribute("aria-describedby")).toBe(false);
  });

  it("停用的拖柄:键盘拿不起、不吞键,指针拖不动", async () => {
    const host = await render(table({ sortable: { onReorder: reorder, disabled: true, disabledReason: "保存中" } }));
    layoutRows(host);
    const handle = handleOf(host, "a");
    const space = new KeyboardEvent("keydown", { key: " ", bubbles: true, cancelable: true });
    await fire(handle, space);
    expect(space.defaultPrevented).toBe(false);
    expect(handle.getAttribute("aria-pressed")).toBe("false");
    await key(handle, "ArrowDown");
    await fire(handle, pointer("pointerdown", 10));
    await fire(handle, pointer("pointermove", 90));
    await fire(handle, pointer("pointerup", 90));
    expect(reorder).not.toHaveBeenCalled();
    expect(rowOf(host, "a").hasAttribute("data-sort-state")).toBe(false);
  });

  it("排序 key 对不上任何可排序列:不算排序,拖拽照常", async () => {
    const columns: ColumnsType<Row> = [{ title: "名称", dataIndex: "name", key: "name", sorter: true }];
    const host = await render(table({ columns, sort: { key: "gone", order: "asc" } }));
    expect(handleOf(host, "a").hasAttribute("aria-disabled")).toBe(false);
  });

  it("原因可覆盖:宿主 disabledReason 优先,列排序文案走 labels.dragDisabledSorted;英文缺省同步", async () => {
    const own = await render(table({ sortable: { onReorder: reorder, disabled: true, disabledReason: "保存中" } }));
    expect(reasonOf(handleOf(own, "a"))).toBe("保存中");
    await view?.unmount();
    const columns: ColumnsType<Row> = [{ title: "名称", dataIndex: "name", key: "name", sorter: true }];
    const sorted = { key: "name", order: "asc" } as const;
    const relabeled = await render(table({ columns, sort: sorted, labels: { dragDisabledSorted: "先清除排序" } }));
    expect(handleOf(relabeled, "a").getAttribute("title")).toBe("先清除排序");
    await view?.unmount();
    const english = await render(table({ columns, sort: sorted, locale: "en" }));
    expect(reasonOf(handleOf(english, "a"))).toBe("Cannot reorder while sorted by a column");
  });

  it("sortableDisabled 只用传入的文案(无第二份中文兜底)", () => {
    const labels = { dragDisabledSorted: TABLE_SORT_LABELS_EN.dragDisabledSorted };
    expect(sortableDisabled({ onReorder: reorder }, true, labels)).toEqual({ disabled: true, reason: labels.dragDisabledSorted });
    expect(sortableDisabled({ onReorder: reorder }, false, labels)).toEqual({ disabled: false });
  });

  it("宿主停用但没给原因:不加 aria-describedby,title 仍是拖柄名", async () => {
    const host = await render(table({ sortable: { onReorder: reorder, disabled: true } }));
    expect(handleOf(host, "a").hasAttribute("aria-describedby")).toBe(false);
    expect(handleOf(host, "a").getAttribute("title")).toBe("拖动排序");
  });

  it("紧凑版式的上移 / 下移按钮同样带停用原因,且仍可聚焦(含组内首尾)", async () => {
    const host = await render(table({ sortable: { onReorder: reorder, disabled: true, disabledReason: "无权限" } }), true);
    const up = byTestId(host, "t-sort-up-a");
    expect(up.hasAttribute("disabled")).toBe(false);
    expect(up.getAttribute("aria-disabled")).toBe("true");
    expect(reasonOf(byTestId(host, "t-sort-down-a"))).toBe("无权限");
    expect(byTestId(host, "t-sort-down-a").getAttribute("title")).toBe("无权限");
    await click(byTestId(host, "t-sort-down-a"));
    expect(reorder).not.toHaveBeenCalled();
  });
});
