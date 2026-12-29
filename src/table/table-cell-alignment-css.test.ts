/**
 * 用户风险:可编辑表格里一个单元格因 hint / 错误变高时,antd 的 `td { vertical-align: middle }` 把同一行的其他输入框
 * 压到行中线,同行输入框顶边对不齐。规则要钉成「只管可编辑表格的表体数据格」:表头与只读表格保持居中。
 * happy-dom 不算样式,这里钉规则本身:用它的选择器在典型表格 DOM 上查命中谁。
 */
// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const css = readFileSync(join(__dirname, "table.css"), "utf8");
const rule = /(\.eui-editable-table \.eui-table \.ant-table-tbody > tr > td)\s*\{([^}]*)\}/.exec(css.slice(css.indexOf("Editable-table body cells align to the top")));

afterEach(() => {
  document.body.innerHTML = "";
});

describe("table.css 可编辑表格表体数据格顶对齐", () => {
  it("声明 vertical-align: top,只命中 EditableTable 里 tbody 的 td,只读表格不受影响", () => {
    expect(rule).not.toBeNull();
    expect(rule![2]).toContain("vertical-align: top;");
    document.body.innerHTML =
      '<div class="eui-editable-table"><div class="eui-table"><table><thead class="ant-table-thead"><tr><th id="h">名称</th></tr></thead>' +
      '<tbody class="ant-table-tbody"><tr class="ant-table-row"><td id="b1"></td><td id="b2" class="ant-table-row-expand-icon-cell"></td></tr></tbody></table></div></div>' +
      '<div class="eui-table"><table><tbody class="ant-table-tbody"><tr><td id="readonly"></td></tr></tbody></table></div>' +
      '<div id="host"><table><tbody class="ant-table-tbody"><tr><td id="other"></td></tr></tbody></table></div>';
    const hit = Array.from(document.querySelectorAll<HTMLElement>(rule![1]!)).map((el) => el.id);
    expect(hit).toEqual(["b1", "b2"]);
  });

  it("拖柄格:逐格编辑时按钮落在第一行控件高里居中((32 − 24) / 2 的上下边距);行模式与只读表格不动", () => {
    const block = css.slice(css.indexOf("Editable-table body cells align to the top"));
    const handle = /(\.eui-editable-table\[data-editable-mode="cell"\] \.eui-table \.ant-table-tbody > tr > td\[data-part="sort-column"\] > button)\s*\{([^}]*)\}/.exec(block);
    expect(handle).not.toBeNull();
    expect(handle![2]).toContain("display: flex;");
    expect(handle![2]).toContain("margin: calc((2rem - 1.5rem) / 2) auto;");
    document.body.innerHTML =
      '<div class="eui-editable-table" data-editable-mode="cell"><div class="eui-table"><table><tbody class="ant-table-tbody"><tr><td data-part="sort-column"><button id="h1"></button></td></tr></tbody></table></div></div>' +
      '<div class="eui-editable-table" data-editable-mode="row"><div class="eui-table"><table><tbody class="ant-table-tbody"><tr><td data-part="sort-column"><button id="h3"></button></td></tr></tbody></table></div></div>' +
      '<div class="eui-table"><table><tbody class="ant-table-tbody"><tr><td data-part="sort-column"><button id="h2"></button></td></tr></tbody></table></div>';
    expect(Array.from(document.querySelectorAll(handle![1]!)).map((el) => el.id)).toEqual(["h1"]);
  });
});
