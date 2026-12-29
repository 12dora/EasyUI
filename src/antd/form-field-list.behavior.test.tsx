// @vitest-environment happy-dom
/**
 * 用户风险:Form.List 插行 / 移行 / 删行时,某行显示了别的行的错误,clear() 之后还留着一条「幽灵」红字;
 * 大表单每个字段渲染时都全表扫一遍错误,越大越卡。钉住 FormField 按字段实体自己的 meta 读:
 * 每个路径显示的文字 == `getFieldError(路径)`,clear 后全部消失(含 StrictMode、嵌套列表);
 * 200 个字段渲染 / 校验 / 重置时 FormField 不调用按路径查表的 API。
 */
import { Form, type FormInstance } from "antd";
import { StrictMode, act, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { byTestId, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { FieldInput } from "./field-adapter-input";
import { FormField } from "./form-field";
import { useServerErrors, type ServerErrorsController } from "./form-field-server-errors";
import { EasyAntdProviderZh } from "./provider-zh";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

beforeEach(() => installReducedMotion());

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

type Path = (string | number)[];

interface ListOps {
  add: (value?: unknown, index?: number) => void;
  remove: (index: number) => void;
  move: (from: number, to: number) => void;
}

interface Handles {
  form: FormInstance | null;
  server: ServerErrorsController | null;
  ops: Record<string, ListOps>;
}

const newHandles = (): Handles => ({ form: null, server: null, ops: {} });

function TestForm({ handles, children }: { handles: Handles; children: ReactNode }) {
  const [form] = Form.useForm();
  handles.form = form;
  handles.server = useServerErrors(form, { focus: false });
  return (
    <EasyAntdProviderZh layer={false}>
      <Form form={form}>{children}</Form>
    </EasyAntdProviderZh>
  );
}

interface RowsProps {
  handles: Handles;
  name: Path;
  opsKey: string;
  testPrefix: string;
  initialValue?: unknown[];
}

function Rows({ handles, name, opsKey, testPrefix, initialValue }: RowsProps) {
  return (
    <Form.List name={name} initialValue={initialValue}>
      {(fields, ops) => {
        handles.ops[opsKey] = ops;
        return fields.map((field) => (
          <FormField key={field.key} name={[field.name, "qty"]} label="数量" testId={`${testPrefix}-${field.name}`}>
            <FieldInput />
          </FormField>
        ));
      }}
    </Form.List>
  );
}

async function mountList(strict: boolean, initial: unknown[]): Promise<Handles> {
  const handles = newHandles();
  const tree = (
    <TestForm handles={handles}>
      <Rows handles={handles} name={["items"]} opsKey="items" testPrefix="qty" initialValue={initial} />
    </TestForm>
  );
  view = await mount(strict ? <StrictMode>{tree}</StrictMode> : tree);
  return handles;
}

function shown(testId: string): string | null {
  return byTestId(view!.host, testId).querySelector("[id$='-error']")?.textContent ?? null;
}

/** 每一行显示的错误 == 引擎在该路径上的错误。 */
function expectConsistent(handles: Handles, rows: number, path: (index: number) => Path, testId: (index: number) => string) {
  for (let index = 0; index < rows; index += 1) {
    const engine = handles.form?.getFieldError(path(index))[0] ?? null;
    expect(shown(testId(index)), `row ${index}`).toBe(engine);
  }
}

async function run(step: () => void): Promise<void> {
  await act(async () => step());
  await settle();
}

const qtyPath = (index: number): Path => ["items", index, "qty"];
const qtyId = (index: number) => `qty-${index}`;

describe.each([false, true])("Form.List 移动后错误仍跟着本行(StrictMode=%s)", (strict) => {
  it("在出错行前插入新行:新行不显示别人的错误,clear 后全部消失", async () => {
    const handles = await mountList(strict, [{ qty: "a" }]);
    await run(() => handles.server?.setErrors({ "items[0].qty": "A 超出库存" }));
    await run(() => handles.ops.items.add({ qty: "new" }, 0));
    expect(shown("qty-0")).toBeNull();
    expect(shown("qty-1")).toBe("A 超出库存");
    expectConsistent(handles, 2, qtyPath, qtyId);
    await run(() => handles.server?.clear());
    expectConsistent(handles, 2, qtyPath, qtyId);
    expect(shown("qty-0")).toBeNull();
    expect(shown("qty-1")).toBeNull();
  });

  it("在中间插入:后面各行的不同错误各归各行", async () => {
    const handles = await mountList(strict, [{ qty: "a" }, { qty: "b" }, { qty: "c" }]);
    await run(() => handles.server?.setErrors({ "items[1].qty": "B 错", "items[2].qty": "C 错" }));
    await run(() => handles.ops.items.add({ qty: "x" }, 1));
    expect([shown("qty-1"), shown("qty-2"), shown("qty-3")]).toEqual([null, "B 错", "C 错"]);
    expectConsistent(handles, 4, qtyPath, qtyId);
    await run(() => handles.server?.clear());
    expectConsistent(handles, 4, qtyPath, qtyId);
    expect([0, 1, 2, 3].map((index) => shown(qtyId(index)))).toEqual([null, null, null, null]);
  });

  it("move(2, 0):三行不同的错误跟着各自的行", async () => {
    const handles = await mountList(strict, [{ qty: "a" }, { qty: "b" }, { qty: "c" }]);
    await run(() => handles.server?.setErrors({ "items[0].qty": "A 错", "items[1].qty": "B 错", "items[2].qty": "C 错" }));
    await run(() => handles.ops.items.move(2, 0));
    expect([0, 1, 2].map((index) => shown(qtyId(index)))).toEqual(["C 错", "A 错", "B 错"]);
    expectConsistent(handles, 3, qtyPath, qtyId);
    await run(() => handles.server?.clear());
    expect([0, 1, 2].map((index) => shown(qtyId(index)))).toEqual([null, null, null]);
  });

  it("删掉中间一行:其余行的错误不串", async () => {
    const handles = await mountList(strict, [{ qty: "a" }, { qty: "b" }, { qty: "c" }]);
    await run(() => handles.server?.setErrors({ "items[0].qty": "A 错", "items[2].qty": "C 错" }));
    await run(() => handles.ops.items.remove(1));
    expect([shown("qty-0"), shown("qty-1")]).toEqual(["A 错", "C 错"]);
    expectConsistent(handles, 2, qtyPath, qtyId);
    await run(() => handles.server?.clear());
    expect([shown("qty-0"), shown("qty-1")]).toEqual([null, null]);
  });

  it("嵌套列表:内层与外层移动后错误跟着行", async () => {
    const handles = newHandles();
    const tree = (
      <TestForm handles={handles}>
        <Form.List name="groups" initialValue={[{ items: [{ qty: 1 }, { qty: 2 }] }, { items: [{ qty: 3 }] }]}>
          {(groups, ops) => {
            handles.ops.groups = ops;
            return groups.map((group) => (
              <Rows key={group.key} handles={handles} name={[group.name, "items"]} opsKey={`g${group.name}`} testPrefix={`qty-${group.name}`} />
            ));
          }}
        </Form.List>
      </TestForm>
    );
    view = await mount(strict ? <StrictMode>{tree}</StrictMode> : tree);
    const path = (g: number) => (index: number): Path => ["groups", g, "items", index, "qty"];
    const id = (g: number) => (index: number) => `qty-${g}-${index}`;
    await run(() => handles.server?.setErrors({ "groups[0].items[0].qty": "G0-0 错", "groups[0].items[1].qty": "G0-1 错", "groups[1].items[0].qty": "G1-0 错" }));
    await run(() => handles.ops.g0.move(1, 0));
    expect([shown("qty-0-0"), shown("qty-0-1")]).toEqual(["G0-1 错", "G0-0 错"]);
    await run(() => handles.ops.groups.move(1, 0));
    expect([shown("qty-0-0"), shown("qty-1-0"), shown("qty-1-1")]).toEqual(["G1-0 错", "G0-1 错", "G0-0 错"]);
    expectConsistent(handles, 1, path(0), id(0));
    expectConsistent(handles, 2, path(1), id(1));
    await run(() => handles.server?.clear());
    expect([shown("qty-0-0"), shown("qty-1-0"), shown("qty-1-1")]).toEqual([null, null, null]);
  });
});

describe("大表单不按路径全表查错误", () => {
  it("200 个字段渲染 / 校验 / 重置时 FormField 不调用按路径查表的 API", async () => {
    const calls = { count: 0 };
    const formRef: { current: FormInstance | null } = { current: null };
    function SpiedForm({ children }: { children: ReactNode }) {
      const [form] = Form.useForm();
      if (formRef.current !== form) {
        formRef.current = form;
        for (const key of ["getFieldsError", "getFieldError", "getFieldWarning", "isFieldValidating", "isFieldsValidating"] as const) {
          const original = form[key] as (...args: unknown[]) => unknown;
          (form as unknown as Record<string, unknown>)[key] = (...args: unknown[]) => {
            calls.count += 1;
            return original(...args);
          };
        }
      }
      return (
        <EasyAntdProviderZh layer={false}>
          <Form form={form}>{children}</Form>
        </EasyAntdProviderZh>
      );
    }
    const names = Array.from({ length: 200 }, (_, index) => `f${index}`);
    view = await mount(
      <SpiedForm>
        {names.map((name) => (
          <FormField key={name} name={name} label={name} rules={[{ required: true }]}>
            <FieldInput />
          </FormField>
        ))}
      </SpiedForm>,
    );
    expect(view.host.querySelectorAll("input")).toHaveLength(200);
    await act(async () => {
      await formRef.current?.validateFields().catch(() => undefined);
    });
    await settle();
    expect(view.host.querySelectorAll("[id$='-error']")).toHaveLength(200);
    await run(() => formRef.current?.resetFields());
    expect(view.host.querySelectorAll("[id$='-error']")).toHaveLength(0);
    expect(calls.count).toBe(0);
    // 契约是「调用次数 = 0」,不是耗时:200 个字段挂载 + 校验 + 重置单跑约 2s,整仓并行时会被拖过缺省 5s。
  }, 30_000);
});
