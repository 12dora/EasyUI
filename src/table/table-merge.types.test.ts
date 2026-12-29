/**
 * 类型回归:列选项 `merge` / `mergeWithin` 只在只读表格的列(`MobileColumn`)上;`EditableTable` 的列不收它
 * (编辑行不能跨行合并)。真正的检查在类型检查阶段(`tsc -p tsconfig.type-tests.json`),运行期是空操作。
 */
import { describe, expect, it } from "vitest";

import type { EditableColumn } from "./editable-table-types";
import type { MobileColumn } from "./table-columns";

interface Row {
  id: string;
  customer: string;
}

describe("merge 列选项类型", () => {
  it("MobileColumn 收 merge;EditableColumn 不收", () => {
    const typeOnly = () => {
      const readOnly: MobileColumn<Row> = { dataIndex: "customer", merge: true, mergeWithin: "group" };
      const keyed: MobileColumn<Row> = { key: "customer", merge: (row) => row.customer };
      // @ts-expect-error EditableTable 的列不支持合并
      const editable: EditableColumn<Row> = { key: "customer", title: "客户", merge: true };
      return [readOnly, keyed, editable];
    };
    expect(typeof typeOnly).toBe("function");
  });
});
