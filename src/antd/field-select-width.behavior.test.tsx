// @vitest-environment happy-dom
/**
 * 用户风险:筛选栏的期间 / 成员选择框被宿主写死的窄宽截成「2026 年第 3 季…」,读不全当前筛选;
 * 或者反过来,表单栅格 / 明细表格里的选择框随选项变宽、撑破列。渲染真实 antd Select(不 mock)。
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { ContentSizedScope } from "../primitives/content-sized";
import { Field } from "../primitives/field";
import { FieldLabelPlacementProvider } from "../primitives/field-context";
import { FilterBar } from "../primitives/filter-bar";
import { FormGrid } from "../primitives/form-grid";
import { FieldSelect } from "./field-adapter-select";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// 「2026 年第 3 季度（预估）」:8 个半角 + 8 个全角 → 24ch。
const PERIODS = [
  { value: "2026-Q3", label: "2026 年第 3 季度" },
  { value: "2026-Q4e", label: "2026 年第 4 季度（预估）" },
];

let view: MountedView | null = null;

beforeEach(() => installReducedMotion());

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

function root(): HTMLElement {
  const el = view?.host.querySelector<HTMLElement>(".ant-select");
  if (!el) throw new Error("missing .ant-select");
  return el;
}

describe("FieldSelect 栅格外按内容定宽", () => {
  it("筛选栏里:宽 = 最长选项(sm 档),选值前后不变,不超出容器", async () => {
    view = await mount(
      <FilterBar>
        <FieldSelect aria-label="期间" options={PERIODS} />
      </FilterBar>,
    );
    const before = root().style.width;
    expect(before).toBe("calc(24ch + 3rem)");
    expect(root().style.maxWidth).toBe("100%");
    // 桌面一行:控件不收缩(放不下换行),不被兄弟挤出省略号。
    expect(view.host.querySelector('[data-part="filter-controls"]')!.className).toContain("[&>:not([data-part=filter-trailing])]:shrink-0");
    await view.rerender(
      <FilterBar>
        <FieldSelect aria-label="期间" options={PERIODS} value="2026-Q3" />
      </FilterBar>,
    );
    expect(root().style.width).toBe(before);
  });

  it("占位比选项长时按占位;子节点写法同样生效", async () => {
    view = await mount(
      <ContentSizedScope value>
        <FieldSelect aria-label="状态" placeholder="请选择审批状态">
          <FieldSelect.Option value="a">通过</FieldSelect.Option>
        </FieldSelect>
      </ContentSizedScope>,
    );
    // 「请选择审批状态」7 个汉字 → 14ch;缺省 md 档。
    expect(root().style.width).toBe("calc(14ch + 3.25rem)");
  });

  it("不在按内容定宽的控件区里(堆叠布局、表格单元格、antd Form.Item):不定宽,宽度归容器", async () => {
    view = await mount(<FieldSelect aria-label="期间" options={PERIODS} />);
    expect(root().style.width).toBe("");
  });

  it("ReactNode 名字取字符串 title;拿不到文字时不定宽", async () => {
    const scoped = (node: React.ReactNode) => <ContentSizedScope value>{node}</ContentSizedScope>;
    view = await mount(scoped(<FieldSelect aria-label="成员" options={[{ value: "a", label: <b>王小明</b>, title: "王小明（销售一部）" }]} />));
    expect(root().style.width).toBe("calc(18ch + 3.25rem)");
    await view.rerender(scoped(<FieldSelect aria-label="成员" options={[{ value: "a", label: <b>王小明</b> }]} />));
    expect(root().style.width).toBe("");
  });

  it("宿主显式的宽优先:style.width / w-* 类名", async () => {
    view = await mount(<FieldSelect aria-label="期间" options={PERIODS} style={{ width: 300 }} />);
    expect(root().style.width).toBe("300px");
    await view.rerender(<FieldSelect aria-label="期间" options={PERIODS} className="md:w-48" />);
    expect(root().style.width).toBe("");
  });

  it("多选、加载中、远程搜索、父值联动:不定宽", async () => {
    view = await mount(<FieldSelect aria-label="期间" mode="multiple" options={PERIODS} />);
    expect(root().style.width).toBe("");
    await view.rerender(<FieldSelect aria-label="期间" loading options={PERIODS} />);
    expect(root().style.width).toBe("");
    await view.rerender(<FieldSelect aria-label="期间" showSearch={{ onSearch: () => {} }} options={PERIODS} />);
    expect(root().style.width).toBe("");
    await view.rerender(<FieldSelect aria-label="期间" parentValue="c1" options={PERIODS} />);
    expect(root().style.width).toBe("");
  });

  it("表单栅格的字段、明细表格单元格(标签隐藏的紧凑行)里:宽度归列", async () => {
    view = await mount(
      <FormGrid>
        <Field label="期间">
          <FieldSelect options={PERIODS} />
        </Field>
      </FormGrid>,
    );
    expect(root().style.width).toBe("");
    await view.rerender(
      <FieldLabelPlacementProvider value="hidden">
        <FieldSelect aria-label="期间" options={PERIODS} />
      </FieldLabelPlacementProvider>,
    );
    expect(root().style.width).toBe("");
  });
});

describe("FieldSelect 多选在控件区里的最小宽(0.70)", () => {
  it("筛选栏里的多选(无值、无宿主宽):不定宽,但 min-width = 占位宽,占位不被挤成一条缝", async () => {
    view = await mount(
      <FilterBar>
        <FieldSelect<string[]> mode="multiple" maxTagCount="responsive" placeholder="处理人" aria-label="处理人" options={PERIODS} />
      </FilterBar>,
    );
    // 「处理人」3 个汉字 → 6ch;FilterBar 控件行 sm 档。
    expect(root().style.width).toBe("");
    expect(root().style.minWidth).toBe("calc(6ch + 3rem)");
    expect(root().style.maxWidth).toBe("100%");
    // 宿主给了宽:不加。
    await view.rerender(
      <FilterBar>
        <FieldSelect<string[]> mode="multiple" placeholder="处理人" aria-label="处理人" options={PERIODS} className="w-64" />
      </FilterBar>,
    );
    expect(root().style.minWidth).toBe("");
  });

  it("多选:Latin 占位按 1.15 倍估宽;占位是节点时退回 aria-label;宿主 min-w-* / max-w-* 类不被行内值盖掉", async () => {
    view = await mount(
      <FilterBar>
        <FieldSelect<string[]> mode="multiple" placeholder="Status" aria-label="Status" options={PERIODS} />
      </FilterBar>,
    );
    // 6 个 Latin 字符 × 1.15 = 6.9ch
    expect(root().style.minWidth).toBe("calc(6.9ch + 3rem)");
    await view.rerender(
      <FilterBar>
        <FieldSelect<string[]> mode="multiple" placeholder={<span>处理人</span>} aria-label="处理人" options={PERIODS} />
      </FilterBar>,
    );
    expect(root().style.minWidth).toBe("calc(6ch + 3rem)");
    await view.rerender(
      <FilterBar>
        <FieldSelect<string[]> mode="multiple" placeholder="处理人" aria-label="处理人" options={PERIODS} className="max-w-40" />
      </FilterBar>,
    );
    expect(root().style.minWidth).toBe("calc(6ch + 3rem)");
    expect(root().style.maxWidth).toBe("");
    await view.rerender(
      <FilterBar>
        <FieldSelect<string[]> mode="multiple" placeholder="处理人" aria-label="处理人" options={PERIODS} className="md:min-w-48" />
      </FilterBar>,
    );
    expect(root().style.minWidth).toBe("");
    expect(root().style.maxWidth).toBe("");
  });

  it("多选不在控件区 / 在字段里:不加 min-width", async () => {
    view = await mount(<FieldSelect<string[]> mode="multiple" placeholder="处理人" aria-label="处理人" options={PERIODS} />);
    expect(root().style.minWidth).toBe("");
    await view.rerender(
      <FilterBar>
        <Field label="处理人">
          <FieldSelect<string[]> mode="multiple" placeholder="处理人" options={PERIODS} />
        </Field>
      </FilterBar>,
    );
    expect(root().style.minWidth).toBe("");
  });
});
