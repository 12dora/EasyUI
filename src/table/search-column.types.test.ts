/**
 * 类型回归:`searchColumn` 的 `param` 与 `suggest` 至少给一个 —— 不带 `suggest` 必须给 `param`(关键词列);
 * 带 `suggest` 可省略 `param`(只选实体的列),但此时不能带 `facet`(分面要跟关键词一起写)。
 * 真正的检查在类型检查阶段(`tsc -p tsconfig.type-tests.json`),运行期是空操作;调用包在从不执行的函数里。
 */
import { describe, expect, it } from "vitest";

import type { SearchSuggest } from "./search-suggest";
import { searchColumn } from "./table-columns";
import type { TableQuery, TableQueryState } from "./table-query";

interface Row {
  name: string;
}

declare const query: TableQueryState;
declare const suggest: SearchSuggest<{ id: string; name: string }>;
declare const table: TableQuery;

describe("searchColumn 选项类型", () => {
  it("关键词列必须给 param;只带 suggest 时可省略 param,但不能带 facet", () => {
    const typeOnly = () => {
      searchColumn<Row>({ title: "名称" }, { param: "q", query });
      searchColumn<Row, { id: string; name: string }>({ title: "客户" }, { param: "q", query, suggest });
      searchColumn<Row, { id: string; name: string }>({ title: "客户" }, { query, suggest });
      // @ts-expect-error 既没有 param 也没有 suggest:不知道这一列检索什么
      searchColumn<Row>({ title: "名称" }, { query });
      // @ts-expect-error 只选实体的列不带分面(分面与关键词一起写)
      searchColumn<Row, { id: string; name: string }>({ title: "客户" }, { query, suggest, facet: { param: "scope", options: [], label: "范围", table } });
    };
    expect(typeof typeOnly).toBe("function");
  });
});
