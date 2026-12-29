// @vitest-environment happy-dom
/**
 * 用户风险:自动补全输入框(`FieldAutoComplete`)放在普通块容器里,聚焦时整个框上下跳 4px:antd Select 根节点是 inline-flex,
 * 按文字基线排,聚焦后基线变了。钉住:库的选择类字段根节点都带 `data-field-block`(宿主改了 `className` 也在),
 * `theme.css` 据此画成块级;裸 antd Select 不带;车牌框也是块级盒。真实位置由视觉回归测试量。
 */
import { Select } from "antd";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { EntityPicker } from "./entity-picker";
import { FieldAutoComplete } from "./field-adapter-autocomplete";
import { FieldSelect } from "./field-adapter-select";
import { FieldTagInput } from "./field-adapters-more-tag";
import { PlateInput } from "./plate-input";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

const OPTIONS = [{ value: "a", label: "甲" }];

describe("选择类字段是块级盒", () => {
  it("每个字段的 antd 根节点带标记,裸 Select 不带", async () => {
    view = await mount(
      <div>
        <div data-test-id="select"><FieldSelect options={OPTIONS} className="w-48" /></div>
        <div data-test-id="auto"><FieldAutoComplete options={["甲"]} className="max-w-60" /></div>
        <div data-test-id="tags"><FieldTagInput value={[]} onChange={() => undefined} /></div>
        <div data-test-id="entity"><EntityPicker<{ id: string }> value={null} onChange={() => undefined} load={() => Promise.resolve([])} getLabel={(item) => item.id} /></div>
        <div data-test-id="bare"><Select options={OPTIONS} /></div>
      </div>,
    );
    const marked = (id: string) => byTestId(view!.host, id).querySelector(".ant-select")!.hasAttribute("data-field-block");
    expect(["select", "auto", "tags", "entity"].filter((id) => !marked(id))).toEqual([]);
    expect(marked("bare")).toBe(false);
  });

  it("theme.css 把带标记的选择类控件画成块级", () => {
    const css = readFileSync(join(__dirname, "../theme.css"), "utf8");
    expect(css).toMatch(/\.ant-select\[data-field-block\] \{\s*display: flex;/);
  });

  it("车牌框根节点是块级弹性盒", async () => {
    view = await mount(<PlateInput testId="plate" />);
    expect(byTestId(view.host, "plate").closest(".ant-input-affix-wrapper")!.className.split(" ")).toContain("flex");
  });
});
