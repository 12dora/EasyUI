/**
 * EditableTable 行为测试的共用夹具:两列必填的明细(物料 / 数量)、带 `useServerErrors` 的宿主表单、
 * 卡片形态开关、提交与取错误文字的助手。
 */
import { Form, type FormInstance } from "antd";
import { act, useState, type ReactNode } from "react";
import { afterEach, beforeEach } from "vitest";

import { byTestId, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { FieldInput } from "../antd/field-adapter-input";
import { FormField } from "../antd/form-field";
import { useServerErrors, type ServerErrorsController } from "../antd/form-field-server-errors";
import { EasyAntdProviderZh } from "../antd/provider-zh";
import { CompactLayoutProvider } from "../primitives/use-compact-layout";
import { EditableTable } from "./editable-table";
import type { EditableColumn, EditableTableCatalogProps, EditableTableListProps, EditableTableProps } from "./editable-table-types";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

export interface Line {
  sku?: string;
  qty?: string;
}

export const COLUMNS: EditableColumn<Line>[] = [
  {
    key: "sku",
    title: "物料",
    editor: (field) => (
      <FormField name={[field.name, "sku"]} label="物料" rules={[{ required: true }]}>
        <FieldInput testId={`sku-${field.name}`} />
      </FormField>
    ),
  },
  {
    key: "qty",
    title: "数量",
    editor: (field) => (
      <FormField name={[field.name, "qty"]} label="数量" rules={[{ required: true }]}>
        <FieldInput testId={`qty-${field.name}`} />
      </FormField>
    ),
  },
];

export const TWO: Line[] = [
  { sku: "A", qty: "1" },
  { sku: "B", qty: "2" },
];

interface Handles {
  form: FormInstance | null;
  server: ServerErrorsController | null;
  /** 切换紧凑版式(表格 ↔ 卡片)。 */
  setCompact: (compact: boolean) => void;
}

const NO_HANDLES: Handles = { form: null, server: null, setCompact: () => undefined };

let view: MountedView | null = null;
export let handles: Handles = NO_HANDLES;

/** 每个测试文件调用一次:装好减少动态(`motion` 为真时不装,走退场动画)与清理。 */
export function setupEditableTableTests(motion = false): void {
  beforeEach(() => {
    if (!motion) installReducedMotion();
    handles = { ...NO_HANDLES };
  });
  afterEach(cleanup);
}

async function cleanup() {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
}

export type Extra = Partial<EditableTableListProps<Line>> | Partial<EditableTableCatalogProps<Line>>;

export interface HarnessOptions {
  compact?: boolean;
  /** Form 的 `preserve`;缺省 antd 的 true。 */
  preserve?: boolean;
}

function Harness({ initial, extra, options }: { initial: Line[]; extra: Extra; options: HarnessOptions }) {
  const [form] = Form.useForm();
  const [compact, setCompact] = useState(Boolean(options.compact));
  handles.form = form;
  handles.server = useServerErrors(form, { focus: false });
  handles.setCompact = setCompact;
  // 目录模式与明细模式是两种 props 形状:测试夹具按宿主写法合并后整体交给 EditableTable。
  const tableProps = { name: "lines", columns: COLUMNS, testId: "lines", locale: "zh-CN", ...extra } as EditableTableProps<Line>;
  return (
    <CompactLayoutProvider compact={compact}>
      <EasyAntdProviderZh layer={false}>
        <Form form={form} name="order" initialValues={{ lines: initial }} preserve={options.preserve}>
          <EditableTable<Line> {...tableProps} />
          <button type="submit" data-test-id="submit">
            提交
          </button>
        </Form>
      </EasyAntdProviderZh>
    </CompactLayoutProvider>
  );
}

export async function render(initial: Line[] = TWO, extra: Extra = {}, options: boolean | HarnessOptions = {}): Promise<HTMLElement> {
  const resolved = typeof options === "boolean" ? { compact: options } : options;
  view = await mount(<Harness initial={initial} extra={extra} options={resolved} />);
  return view.host;
}

/** 交给测试自己挂载的节点(如外层 Form.List)也走同一套清理。 */
export async function mountView(node: ReactNode): Promise<HTMLElement> {
  view = await mount(node);
  return view.host;
}

export const lines = () => handles.form?.getFieldValue("lines") as Line[];
export const inputOf = (testId: string) => byTestId(document.body, testId) as HTMLInputElement;
/**
 * 格内 Field 的错误原文:表格形态是浮出式错误的读屏节点(视觉隐藏,控件 aria-describedby 指向它),
 * 卡片 / 手机编辑面板是控件下方的错误行 —— 两者都是 `data-part="field-error"`。
 */
export const errorIn = (element: HTMLElement) => element.querySelector("[data-part='field-error']")?.textContent ?? null;
/** 格内错误是否以浮出方式显示(不占版面)。 */
export const errorIsTip = (element: HTMLElement) => element.querySelector("[data-part='field-error']")?.getAttribute("data-error-display") === "tooltip";

export async function submit(host: HTMLElement) {
  const form = host.querySelector("form");
  await act(async () => {
    form?.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  });
  await settle(20);
}

