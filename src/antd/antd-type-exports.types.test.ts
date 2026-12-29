/**
 * 类型回归:宿主只从 `@easy-enterprise/ui/antd` / `/table` 取 antd 的表单、表格、选择类类型,不必为类型单独依赖 `antd`。
 * 再导出必须与 antd 原类型同一个类型(不是副本)。真正的检查在类型检查阶段
 * (`pnpm exec tsc --noEmit -p tsconfig.type-tests.json`),运行期是空操作。
 */
import type { FormListOperation as AntdFormListOperation, FormProps as AntdFormProps, TableProps as AntdTableProps } from "antd";
import type { ColumnGroupType as AntdColumnGroupType, ColumnType as AntdColumnType, ColumnsType as AntdColumnsType } from "antd/es/table";
import type { ExpandableConfig as AntdExpandableConfig } from "antd/es/table/interface";
import type { TextAreaRef as AntdTextAreaRef } from "antd/es/input/TextArea";
import type { DefaultOptionType as AntdDefaultOptionType } from "antd/es/select";
import { describe, expect, expectTypeOf, it } from "vitest";

import type { ColumnGroupType, ColumnsType, ColumnType, ExpandableConfig, TableProps } from "../table";
import type { DefaultOptionType, FormListOperation, FormProps, TextAreaRef } from "./index";

describe("antd 类型再导出", () => {
  it("表单、输入、选择类类型与 antd 原类型一致", () => {
    expectTypeOf<FormListOperation>().toEqualTypeOf<AntdFormListOperation>();
    expectTypeOf<FormProps<{ name: string }>>().toEqualTypeOf<AntdFormProps<{ name: string }>>();
    expectTypeOf<TextAreaRef>().toEqualTypeOf<AntdTextAreaRef>();
    expectTypeOf<DefaultOptionType>().toEqualTypeOf<AntdDefaultOptionType>();
    expect(true).toBe(true);
  });

  it("表格类型与 antd 原类型一致", () => {
    expectTypeOf<ColumnsType<{ id: string }>>().toEqualTypeOf<AntdColumnsType<{ id: string }>>();
    expectTypeOf<ColumnType<{ id: string }>>().toEqualTypeOf<AntdColumnType<{ id: string }>>();
    expectTypeOf<ColumnGroupType<{ id: string }>>().toEqualTypeOf<AntdColumnGroupType<{ id: string }>>();
    expectTypeOf<ExpandableConfig<{ id: string }>>().toEqualTypeOf<AntdExpandableConfig<{ id: string }>>();
    expectTypeOf<TableProps<{ id: string }>>().toEqualTypeOf<AntdTableProps<{ id: string }>>();
    expect(true).toBe(true);
  });
});
