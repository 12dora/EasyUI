// @vitest-environment happy-dom
/**
 * 用户风险:设置页一次挂上百个表单栅格时,逐个「读排版、写标记」让浏览器反复整页重排,页面卡住一秒以上。
 * 钉住:同一批栅格先全部读完再写;没有可收格子也没有空标签带的栅格不读排版;挂载后的尺寸首报(宽没变)不重算。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { Field, Input } from "./field";
import { FormGrid } from "./form-grid";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Callback = (entries: Array<{ contentRect: { width: number } }>) => void;
let view: MountedView | null = null;
let log: string[] = [];
let callbacks: Callback[] = [];

class FakeResizeObserver {
  constructor(private readonly callback: Callback) {}
  observe(target: Element) {
    if (target.hasAttribute("data-form-grid-body")) callbacks.push(this.callback);
  }
  unobserve() {}
  disconnect() {}
}

const isBody = (element: Element) => element.hasAttribute("data-form-grid-body");

beforeEach(() => {
  log = [];
  callbacks = [];
  vi.stubGlobal("ResizeObserver", FakeResizeObserver);
  Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get: () => 800 });
  const computed = window.getComputedStyle.bind(window);
  vi.spyOn(window, "getComputedStyle").mockImplementation((element: Element) => {
    const style = computed(element);
    if (!isBody(element)) return style;
    log.push("read");
    return new Proxy(style, { get: (target, key) => (key === "gridTemplateColumns" ? "200px 200px" : Reflect.get(target, key)) });
  });
  const set = Element.prototype.setAttribute;
  vi.spyOn(Element.prototype, "setAttribute").mockImplementation(function (this: Element, name: string, value: string) {
    if (name === "data-form-span-shrunk") log.push("write");
    set.call(this, name, value);
  });
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  delete (HTMLElement.prototype as { clientWidth?: number }).clientWidth;
});

function Flexible() {
  return (
    <FormGrid>
      <Field label="客户" span={2} minSpan={1}><Input /></Field>
      <Field label="日期"><Input /></Field>
    </FormGrid>
  );
}

describe("表单栅格测量合批", () => {
  it("三个栅格一起挂载:先读三次,再写三次", async () => {
    view = await mount(<><Flexible /><Flexible /><Flexible /></>);
    expect(log).toEqual(["read", "read", "read", "write", "write", "write"]);
  });

  it("没有可收的格子、没有空标签带:不读计算样式", async () => {
    view = await mount(<FormGrid><Field label="名称"><Input /></Field><Field label="编码"><Input /></Field></FormGrid>);
    expect(log).toEqual([]);
  });

  it("尺寸首报宽没变时跳过;之后变化照常重算", async () => {
    view = await mount(<Flexible />);
    log = [];
    for (const callback of callbacks) callback([{ contentRect: { width: 800 } }]);
    await settle(40);
    expect(log).toEqual([]);
    for (const callback of callbacks) callback([{ contentRect: { width: 500 } }]);
    await settle(40);
    expect(log).toEqual(["read"]);
  });
});
