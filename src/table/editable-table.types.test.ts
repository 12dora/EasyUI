/**
 * 类型回归:目录模式(`catalog`)与明细模式的 props 互斥 —— `newRow` / `max` / `minRows` / `removeConfirm` / `sortable`
 * 与 `catalog` 同用是类型错误。真正的检查在类型检查阶段(`pnpm vitest run --typecheck src/table/editable-table.types.test.ts`),
 * 运行期是空操作;这些调用包在从不执行的函数里,不触发 hooks。
 */
import { describe, expect, it } from "vitest";

import { EditableTable } from "./editable-table";
import type { EditableColumn } from "./editable-table-types";

interface Row {
  sku?: string;
}

const COLUMNS: EditableColumn<Row>[] = [{ key: "sku", title: "物料" }];

describe("EditableTable props 类型", () => {
  it("目录模式不能带 newRow / max / minRows / removeConfirm / sortable", () => {
    const typeOnly = () => {
      EditableTable<Row>({ name: "rows", columns: COLUMNS, testId: "t", catalog: true });
      EditableTable<Row>({ name: "rows", columns: COLUMNS, testId: "t", catalog: true, mode: "row" });
      // @ts-expect-error 目录模式的行集合固定,没有「添加一行」
      EditableTable<Row>({ name: "rows", columns: COLUMNS, testId: "t", catalog: true, newRow: () => ({}) });
      // @ts-expect-error 目录模式没有行数上限
      EditableTable<Row>({ name: "rows", columns: COLUMNS, testId: "t", catalog: true, max: 3 });
      // @ts-expect-error 目录模式没有行数下限
      EditableTable<Row>({ name: "rows", columns: COLUMNS, testId: "t", catalog: true, minRows: 1 });
      // @ts-expect-error 目录模式没有删除
      EditableTable<Row>({ name: "rows", columns: COLUMNS, testId: "t", catalog: true, removeConfirm: true });
      // @ts-expect-error 目录模式行序固定,不能排序
      EditableTable<Row>({ name: "rows", columns: COLUMNS, testId: "t", catalog: true, sortable: true });
    };
    expect(typeof typeOnly).toBe("function");
  });

  it("明细模式(缺省)的 newRow / max / minRows / removeConfirm / sortable 照旧可用", () => {
    const typeOnly = () => {
      EditableTable<Row>({ name: "rows", columns: COLUMNS, testId: "t", newRow: () => ({}), max: 3, minRows: 1, removeConfirm: true, sortable: true });
      EditableTable<Row>({ name: "rows", columns: COLUMNS, testId: "t", catalog: false, max: 3 });
    };
    expect(typeof typeOnly).toBe("function");
  });
});
