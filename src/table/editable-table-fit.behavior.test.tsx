// @vitest-environment happy-dom
/**
 * 用户风险:明细表里「产品」(短名字)占了大半行,「对外型号」下拉被 124px 截断看不全;首帧按旧宽画出再跳宽;
 * 宿主换了选项列宽不跟着变;手机卡片切回表格后列宽丢了。
 * 钉住 `fit` / `grow`:下拉列宽 = 最宽选项 + 控件内边距、夹在上限内;只读列按渲染出的文字;按权重分余量;选项变化重量。
 * happy-dom 不排版:文字宽按估算字宽(`textWidthUnits` × 7px)模拟 Range 的量值,容器宽模拟 `clientWidth`。
 */
import { act, createContext, useContext, useState, type ReactNode } from "react";
import { Form } from "antd";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, click } from "../enterprise/behavior-test-utils";
import { FieldInput } from "../antd/field-adapter-input";
import { FieldSelect } from "../antd/field-adapter-select";
import { FormField } from "../antd/form-field";
import { EasyAntdProviderZh } from "../antd/provider-zh";
import { textWidthUnits } from "../primitives/content-width";
import { minWidthOfKind } from "../value-kind";
import { EditableTable } from "./editable-table";
import { FIT_MAX_WIDTH } from "./editable-table-fit";
import { handles, mountView, render, setupEditableTableTests, type Line } from "./editable-table-test-support";
import type { EditableColumn } from "./editable-table-types";

setupEditableTableTests();

const UNIT_PX = 7;
/** md 下拉的内边距 + 箭头位(同 `controlContentWidth` 的 3.25rem)。 */
const SELECT_CHROME = 52;

const textPx = (text: string) => textWidthUnits(text) * UNIT_PX;

const originalCreateRange = document.createRange.bind(document);

function rect(width: number): DOMRect {
  return { left: 0, top: 0, right: width, bottom: 20, width, height: 20, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
}

beforeEach(() => {
  document.createRange = () => {
    const range = originalCreateRange();
    range.getBoundingClientRect = () => rect(textPx(range.startContainer.textContent ?? ""));
    return range;
  };
});

afterEach(() => {
  document.createRange = originalCreateRange;
  delete (HTMLElement.prototype as { clientWidth?: number }).clientWidth;
});

/** 表格根节点(`.eui-editable-table`)的容器宽。 */
function mockContainer(width: number): void {
  Object.defineProperty(HTMLElement.prototype, "clientWidth", {
    configurable: true,
    get(this: HTMLElement) {
      return this.classList.contains("eui-editable-table") ? width : 0;
    },
  });
}

function colWidths(host: HTMLElement): number[] {
  const table = host.querySelector("[data-test-id='lines-table'] table") as HTMLTableElement;
  return Array.from(table.querySelectorAll("col"), (col) => Number.parseFloat(col.style.width) || 0);
}

/** 单元格左右内边距(happy-dom 按注入的样式算;与实现同口径)。 */
function cellPadding(host: HTMLElement, key: string): number {
  const td = byTestId(host, `lines-row-0-cell-${key}`).closest("td") as HTMLElement;
  const style = getComputedStyle(td);
  return (Number.parseFloat(style.paddingLeft) || 0) + (Number.parseFloat(style.paddingRight) || 0);
}

const LONG_MODEL = "示例长型号 ABC-1234";

const SKU: EditableColumn<Line> = {
  key: "sku",
  title: "产品",
  kind: "picker",
  editor: (field) => (
    <FormField name={[field.name, "sku"]} label="产品">
      <FieldInput testId={`sku-${field.name}`} />
    </FormField>
  ),
};

function modelColumn(options: { value: string; label: string }[]): EditableColumn<Line> {
  return {
    key: "qty",
    title: "对外型号",
    kind: "select",
    fit: true,
    editor: (field) => (
      <FormField name={[field.name, "qty"]} label="对外型号">
        <FieldSelect options={options} />
      </FormField>
    ),
  };
}

describe("EditableTable — fit 按内容定宽", () => {
  it("下拉列:宽 = 最宽选项 + 控件内边距与箭头位 + 单元格内边距;测量盒量完即移除", async () => {
    const host = await render([{ sku: "A", qty: "a" }], { columns: [SKU, modelColumn([{ value: "a", label: "短" }, { value: "b", label: LONG_MODEL }])] });
    expect(colWidths(host)[1]).toBe(Math.ceil(textPx(LONG_MODEL) + SELECT_CHROME + cellPadding(host, "qty")));
    expect(host.querySelector("[data-part='fit-measure']")).toBeNull();
  });

  it("超长选项:夹在上限(缺省 320px)", async () => {
    const long = "示例超长型号名称".repeat(6);
    const host = await render([{ sku: "A" }], { columns: [SKU, modelColumn([{ value: "a", label: long }])] });
    expect(colWidths(host)[1]).toBe(FIT_MAX_WIDTH);
  });

  it("只读列:按渲染出的文字定宽;grow: 0 时不分余量", async () => {
    const text = "很长的只读说明文字示例内容";
    const column: EditableColumn<Line> = { key: "qty", title: "说明", kind: "text", fit: true, grow: 0 };
    const host = await render([{ sku: "A", qty: text }, { sku: "B", qty: "短" }], { columns: [SKU, column] });
    expect(colWidths(host)[1]).toBe(Math.ceil(textPx(text) + cellPadding(host, "qty")));
  });

  it("手机卡片切回表格:重新量宽", async () => {
    const columns = [SKU, modelColumn([{ value: "b", label: LONG_MODEL }])];
    const host = await render([{ sku: "A" }], { columns }, true);
    await act(async () => handles.setCompact(false));
    expect(colWidths(host)[1]).toBe(Math.ceil(textPx(LONG_MODEL) + SELECT_CHROME + cellPadding(host, "qty")));
  });
});

const ModelOptions = createContext<{ value: string; label: string }[]>([]);

function ModelSelect() {
  return <FieldSelect options={useContext(ModelOptions)} />;
}

/** 列定义稳定(编辑器从 context 读选项):选项变了只经控件的回报重量。 */
const CONTEXT_COLUMNS: EditableColumn<Line>[] = [
  SKU,
  {
    key: "qty",
    title: "对外型号",
    kind: "select",
    fit: true,
    editor: (field) => (
      <FormField name={[field.name, "qty"]} label="对外型号">
        <ModelSelect />
      </FormField>
    ),
  },
];

function OptionsHarness({ children }: { children: (swap: () => void) => ReactNode }) {
  const [options, setOptions] = useState([{ value: "a", label: "短" }]);
  return <ModelOptions.Provider value={options}>{children(() => setOptions([{ value: "a", label: "短" }, { value: "b", label: LONG_MODEL }]))}</ModelOptions.Provider>;
}

describe("EditableTable — fit 随选项重量", () => {
  it("宿主换了选项(列定义不变):列宽跟着变宽", async () => {
    const host = await mountView(
      <EasyAntdProviderZh layer={false}>
        <OptionsHarness>
          {(swap) => (
            <Form name="order" initialValues={{ lines: [{ sku: "A" }] }}>
              <EditableTable<Line> name="lines" columns={CONTEXT_COLUMNS} testId="lines" locale="zh-CN" />
              <button type="button" data-test-id="swap" onClick={swap}>
                换选项
              </button>
            </Form>
          )}
        </OptionsHarness>
      </EasyAntdProviderZh>,
    );
    // 只有「短」与占位「请选择」:不到定宽,停在下限。
    expect(colWidths(host)[1]).toBe(124);
    await click(byTestId(host, "swap"));
    expect(colWidths(host)[1]).toBe(Math.ceil(textPx(LONG_MODEL) + SELECT_CHROME + cellPadding(host, "qty")));
  });
});

describe("EditableTable — grow 按权重分余量", () => {
  it("余量按 1 : 2 分;最后一个可伸展列吸收剩下的(不写数字宽)", async () => {
    mockContainer(1000);
    const textMin = minWidthOfKind("text") ?? 0;
    const remark: EditableColumn<Line> = {
      key: "qty",
      title: "备注",
      kind: "text",
      grow: 2,
      editor: (field) => (
        <FormField name={[field.name, "qty"]} label="备注">
          <FieldInput testId={`qty-${field.name}`} />
        </FormField>
      ),
    };
    const host = await render([{ sku: "A", qty: "x" }], { columns: [{ ...SKU, kind: "text" }, remark] });
    // 容器 1000 − 动作列 72 − 余地 24 − 两列下限。
    const leftover = 1000 - 72 - 24 - textMin * 2;
    expect(colWidths(host)).toEqual([textMin + Math.floor(leftover / 3), 0, 72]);
  });
});

class FakeResizeObserver {
  static instances: FakeResizeObserver[] = [];
  readonly targets: Element[] = [];
  constructor(readonly callback: ResizeObserverCallback) {
    FakeResizeObserver.instances.push(this);
  }
  observe(target: Element): void {
    this.targets.push(target);
  }
  unobserve(): void {}
  disconnect(): void {}
}

/** 根节点(`.eui-editable-table`)从隐藏变为显示:`checkVisibility` 变真,ResizeObserver 报上宽度。 */
async function reveal(host: HTMLElement, width: number) {
  const root = byTestId(host, "lines");
  visible = true;
  await act(async () => {
    for (const observer of FakeResizeObserver.instances.filter((candidate) => candidate.targets.includes(root))) {
      observer.callback([{ target: root, contentRect: { width, height: 0 } } as unknown as ResizeObserverEntry], observer as unknown as ResizeObserver);
    }
  });
}

let visible = true;

describe("EditableTable — fit 在隐藏的容器里", () => {
  beforeEach(() => {
    FakeResizeObserver.instances = [];
    vi.stubGlobal("ResizeObserver", FakeResizeObserver);
    visible = false;
    Object.defineProperty(HTMLElement.prototype, "checkVisibility", {
      configurable: true,
      value(this: HTMLElement) {
        return this.classList.contains("eui-editable-table") ? visible : true;
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    delete (HTMLElement.prototype as { checkVisibility?: unknown }).checkVisibility;
  });

  it("挂在隐藏的分步 / 页签里时不量(停在下限),显示出来后量到内容宽", async () => {
    const host = await render([{ sku: "A", qty: "a" }], { columns: [SKU, modelColumn([{ value: "a", label: LONG_MODEL }])] });
    expect(colWidths(host)[1]).toBe(124);
    await reveal(host, 800);
    expect(colWidths(host)[1]).toBe(Math.ceil(textPx(LONG_MODEL) + SELECT_CHROME + cellPadding(host, "qty")));
  });
});

describe("EditableTable — fit 计入包装的内边距", () => {
  it("显示格:文字跨度 + 文字外各层的左右内边距(如 ControlText 自己的内边距)", async () => {
    const text = "已登记的客户型号示例";
    const column: EditableColumn<Line> = {
      key: "qty",
      title: "型号",
      kind: "text",
      fit: true,
      grow: 0,
      cell: "display",
      editor: () => <span style={{ paddingLeft: "11px", paddingRight: "11px" }}>{text}</span>,
    };
    const host = await render([{ sku: "A" }], { columns: [SKU, column] });
    expect(colWidths(host)[1]).toBe(Math.ceil(textPx(text) + 22 + cellPadding(host, "qty")));
  });
});
