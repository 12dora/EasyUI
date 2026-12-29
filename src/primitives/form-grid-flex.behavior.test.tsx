// @vitest-environment happy-dom
/**
 * 用户风险:客户选择器(2 列)在抽屉变窄 / 对话框两列时把唯一剩下的字段挤到下一行;条件字段出现 / 消失后收窄状态不跟着变;
 * 收窄标记写在没有下限的格子上(把普通 2 列字段压窄)。真实 FormGrid,列数由测试替身给出(happy-dom 没有布局)。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { Field, Input } from "./field";
import { FormGrid, FormGridItem, formGridSpanClass } from "./form-grid";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
let columns = "200px 200px 200px 200px";
const resizeCallbacks: Array<() => void> = [];

class FakeResizeObserver {
  constructor(private readonly callback: () => void) {}
  observe() {
    resizeCallbacks.push(this.callback);
  }
  unobserve() {}
  disconnect() {
    const index = resizeCallbacks.indexOf(this.callback);
    if (index >= 0) resizeCallbacks.splice(index, 1);
  }
}

beforeEach(() => {
  columns = "200px 200px 200px 200px";
  vi.stubGlobal("ResizeObserver", FakeResizeObserver);
  const original = window.getComputedStyle.bind(window);
  vi.spyOn(window, "getComputedStyle").mockImplementation((element: Element) => {
    const style = original(element);
    if (!(element as HTMLElement).hasAttribute("data-form-grid-body")) return style;
    return new Proxy(style, { get: (target, key) => (key === "gridTemplateColumns" ? columns : Reflect.get(target, key)) });
  });
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  resizeCallbacks.length = 0;
});

const host = () => (view as MountedView).host;
const fieldOf = (id: string) => byTestId(host(), id).closest<HTMLElement>("[data-part='field']") as HTMLElement;
const shrunk = (id: string) => fieldOf(id).hasAttribute("data-form-span-shrunk");

async function resizeTo(template: string) {
  columns = template;
  for (const callback of [...resizeCallbacks]) callback();
  await settle(40);
}

function Contract({ withType = true, extra = false }: { withType?: boolean; extra?: boolean }) {
  return (
    <FormGrid testId="g">
      <Field label="客户" span={2} minSpan={1}><Input data-test-id="customer" /></Field>
      <Field label="合同号"><Input data-test-id="no" /></Field>
      <Field label="签订日"><Input data-test-id="signed" /></Field>
      {withType ? <Field label="业务类型"><Input data-test-id="type" /></Field> : null}
      {extra ? <Field label="币种"><Input data-test-id="currency" /></Field> : null}
    </FormGrid>
  );
}

describe("弹性跨度:DOM", () => {
  it("声明了下限的格子带 data-form-span-min 与收窄类;没声明的没有", async () => {
    view = await mount(
      <FormGrid>
        <Field label="客户" span={2} minSpan={1}><Input data-test-id="customer" /></Field>
        <Field label="区间" span={2}><Input data-test-id="range" /></Field>
        <Field label="数量" minSpan={1}><Input data-test-id="qty" /></Field>
        <FormGridItem span={2} minSpan={1} testId="item"><span /></FormGridItem>
      </FormGrid>,
    );
    expect(fieldOf("customer").getAttribute("data-form-span")).toBe("2");
    expect(fieldOf("customer").getAttribute("data-form-span-min")).toBe("1");
    expect(fieldOf("customer").className).toContain("@min-[30rem]/workspace:[[data-form-grid-body]>&[data-form-span-shrunk]]:col-span-1");
    expect(formGridSpanClass(2, 1)).toBe(`${formGridSpanClass(2)} @min-[30rem]/workspace:[[data-form-grid-body]>&[data-form-span-shrunk]]:col-span-1`);
    // 下限只对 2 列有意义
    expect(fieldOf("range").hasAttribute("data-form-span-min")).toBe(false);
    expect(fieldOf("range").className).not.toContain("data-form-span-shrunk");
    expect(fieldOf("qty").hasAttribute("data-form-span-min")).toBe(false);
    expect(byTestId(host(), "item").getAttribute("data-form-span-min")).toBe("1");
  });

  it("打开即收(layout effect,绘制前):4 列里客户 2 + 1 + 1 | 业务类型 → 客户收成 1 列", async () => {
    view = await mount(<Contract />);
    expect(shrunk("customer")).toBe(true);
    for (const id of ["no", "signed", "type"]) expect(shrunk(id), id).toBe(false);
  });

  it("列数变化时重排:3 列(客户 + 合同号 | 签订日 业务类型,下一行两个字段)不收,单列不收,回到 4 列再收", async () => {
    view = await mount(<Contract />);
    await resizeTo("200px 200px 200px");
    expect(shrunk("customer")).toBe(false);
    await resizeTo("1px");
    expect(shrunk("customer")).toBe(false);
    await resizeTo("200px 200px 200px 200px");
    expect(shrunk("customer")).toBe(true);
  });

  it("两列对话框:客户 2 + 函件日 1 → 客户收成 1 列", async () => {
    columns = "300px 300px";
    view = await mount(
      <FormGrid>
        <Field label="客户" span={2} minSpan={1}><Input data-test-id="customer" /></Field>
        <Field label="函件日"><Input data-test-id="date" /></Field>
      </FormGrid>,
    );
    expect(shrunk("customer")).toBe(true);
  });

  it("条件字段出现 / 消失重新规划:下一行变成两个字段时撤掉收窄,没有下一行也撤掉", async () => {
    view = await mount(<Contract />);
    expect(shrunk("customer")).toBe(true);
    await view.rerender(<Contract extra />);
    await settle();
    expect(shrunk("customer")).toBe(false);
    await view.rerender(<Contract withType={false} />);
    await settle();
    expect(shrunk("customer")).toBe(false);
    await view.rerender(<Contract />);
    await settle();
    expect(shrunk("customer")).toBe(true);
  });

  it("hidden 的格子不算一行里的字段", async () => {
    view = await mount(<Contract extra />);
    expect(shrunk("customer")).toBe(false);
    fieldOf("currency").hidden = true;
    await settle();
    expect(shrunk("customer")).toBe(true);
  });
});
