// @vitest-environment happy-dom
/**
 * 用户风险:「合同」(2 列)后面跟一个条件出现的整行勾选,把无标签勾选「无合同发货」挤到独占一行,
 * 它仍留一条空标签带,两个勾选之间空出约 50px;反过来,与带标签输入框同行的无标签勾选不能丢带(顶边对齐)。
 * 钉住:栅格按格子实际顶边分行,无标签行的格子带 `data-form-row-unlabeled`、空带类据此隐藏;列数变化 / 条件字段出现后重算;
 * 没有 ResizeObserver(SSR / 无布局)时不写标记、不报错。happy-dom 没有布局:格子顶边由测试替身给出,标签行不在 hidden 祖先里就有盒子。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { Field, Input } from "./field";
import { FormGrid, FormGridItem } from "./form-grid";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
/** 控件 test id → 所在格子的顶边(px);不在表里的格子当作没有盒子。 */
let tops: Record<string, number> = {};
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

/** 栅格节点的直接子项,或直接子项里 `display: contents` 包装层的子项。 */
const isGridCell = (el: Element): boolean => {
  const parent = el.parentElement;
  if (!parent) return false;
  if (parent.hasAttribute("data-form-grid-body")) return true;
  return parent.style.display === "contents" && Boolean(parent.parentElement?.hasAttribute("data-form-grid-body"));
};

const rect = (top: number, height: number) => ({ top, bottom: top + height, left: 0, right: 100, width: height ? 100 : 0, height, x: 0, y: top, toJSON: () => ({}) }) as DOMRect;

beforeEach(() => {
  tops = {};
  vi.stubGlobal("ResizeObserver", FakeResizeObserver);
  const original = Element.prototype.getBoundingClientRect;
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    // 标签行:不在 hidden 祖先里就有盒子
    if (this.matches("[data-part='field-label']")) return this.closest("[hidden]") ? rect(0, 0) : rect(0, 24);
    if (!isGridCell(this)) return original.call(this);
    if ((this as HTMLElement).style.display === "contents") return rect(0, 0);
    const id = this.querySelector("[data-test-id]")?.getAttribute("data-test-id") ?? "";
    return id in tops ? rect(tops[id], 56) : rect(0, 0);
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
const cellOf = (id: string) => byTestId(host(), id).closest<HTMLElement>("[data-part='field']") as HTMLElement;
const unlabeled = (id: string) => cellOf(id).hasAttribute("data-form-row-unlabeled");
const bandOf = (id: string) => Array.from(cellOf(id).children).find((child) => child.getAttribute("data-part") === "field-label-band") ?? null;
/** 空带被隐藏类选中:类里有父属性变体,且 `[data-form-row-unlabeled] > 带` 命中。 */
const bandHidden = (id: string) => {
  const band = bandOf(id);
  return Boolean(band?.className.split(" ").includes("[[data-form-row-unlabeled]>&]:hidden") && band.matches("[data-form-row-unlabeled] > *"));
};

async function relayout(next: Record<string, number>) {
  tops = next;
  for (const callback of [...resizeCallbacks]) callback();
  await settle(40);
}

/** 发货申请:合同(2 列)+ 条件整行勾选 + 无标签勾选;`date` 让第一行有带标签的格子。 */
function Shipment({ unsigned = true }: { unsigned?: boolean }) {
  return (
    <FormGrid>
      <Field label="合同" span={2}><Input data-test-id="contract" /></Field>
      <Field label="发货日期"><Input data-test-id="date" /></Field>
      {unsigned ? <Field span="full"><input type="checkbox" aria-label="合同未回传双签，确认继续发货" data-test-id="unsigned" /></Field> : null}
      <Field><input type="checkbox" aria-label="无合同发货" data-test-id="no-contract" /></Field>
    </FormGrid>
  );
}

describe("无标签行:空标签带收起", () => {
  it("无标签 1 列字段被整行项挤到独占一行 → 写标记、空带隐藏(打开即是,layout effect)", async () => {
    tops = { contract: 0, date: 0, unsigned: 70, "no-contract": 140 };
    view = await mount(<Shipment />);
    expect(unlabeled("no-contract")).toBe(true);
    expect(bandHidden("no-contract")).toBe(true);
    // 整行勾选本来就不渲染带;它那一行也没有标签,同样标记
    expect(bandOf("unsigned")).toBeNull();
    expect(unlabeled("unsigned")).toBe(true);
    expect(unlabeled("contract")).toBe(false);
    expect(unlabeled("date")).toBe(false);
  });

  it("与带标签字段同一视觉行 → 不写标记,空带照留(控件顶边对齐)", async () => {
    tops = { contract: 0, date: 0, "no-contract": 0 };
    view = await mount(<Shipment unsigned={false} />);
    expect(unlabeled("no-contract")).toBe(false);
    expect(bandOf("no-contract")).not.toBeNull();
    expect(bandHidden("no-contract")).toBe(false);
  });

  it("列数变化(ResizeObserver)后按新分行重算:挤到下一行 → 收带;回到同行 → 撤标记", async () => {
    tops = { contract: 0, date: 0, "no-contract": 0 };
    view = await mount(<Shipment unsigned={false} />);
    expect(unlabeled("no-contract")).toBe(false);
    await relayout({ contract: 0, date: 70, "no-contract": 70 });
    expect(unlabeled("no-contract")).toBe(false);
    await relayout({ contract: 0, date: 70, "no-contract": 140 });
    expect(unlabeled("no-contract")).toBe(true);
    await relayout({ contract: 0, date: 0, "no-contract": 0 });
    expect(unlabeled("no-contract")).toBe(false);
  });

  it("条件整行项出现 / 消失(子项增删)后重算", async () => {
    tops = { contract: 0, date: 0, "no-contract": 0 };
    view = await mount(<Shipment unsigned={false} />);
    expect(unlabeled("no-contract")).toBe(false);
    tops = { contract: 0, date: 0, unsigned: 70, "no-contract": 140 };
    await view.rerender(<Shipment />);
    await settle(40);
    expect(unlabeled("no-contract")).toBe(true);
    tops = { contract: 0, date: 0, "no-contract": 0 };
    await view.rerender(<Shipment unsigned={false} />);
    await settle(40);
    expect(unlabeled("no-contract")).toBe(false);
  });

  it("嵌在控件里的字段标签不算格子自己的标签", async () => {
    tops = { outer: 0, lone: 0 };
    view = await mount(
      <FormGrid>
        <Field>
          <div data-test-id="outer">
            <FormGrid><Field label="内层"><Input data-test-id="inner" /></Field></FormGrid>
          </div>
        </Field>
        <Field><input type="checkbox" aria-label="独立" data-test-id="lone" /></Field>
      </FormGrid>,
    );
    expect(unlabeled("lone")).toBe(true);
  });

  it("没有 ResizeObserver(SSR / 无布局环境):不写标记、不报错,带照留", async () => {
    vi.stubGlobal("ResizeObserver", undefined);
    tops = { contract: 0, date: 0, unsigned: 70, "no-contract": 140 };
    view = await mount(<Shipment />);
    expect(unlabeled("no-contract")).toBe(false);
    expect(bandOf("no-contract")).not.toBeNull();
    expect(bandHidden("no-contract")).toBe(false);
  });

  it("量不到布局(格子盒子全为空)时不写标记", async () => {
    view = await mount(<Shipment />);
    expect(unlabeled("no-contract")).toBe(false);
    expect(unlabeled("unsigned")).toBe(false);
  });
});

/** 同行两格:`memo` 的标签可切换(React 复用标签行节点,只改属性),`lone` 是无标签勾选。 */
function Toggle({ label }: { label: boolean }) {
  return (
    <FormGrid>
      <Field label={label ? "备注" : undefined}><Input data-test-id="memo" /></Field>
      <Field><input type="checkbox" aria-label="独立" data-test-id="lone" /></Field>
    </FormGrid>
  );
}

const LONE = <Field><input type="checkbox" aria-label="独立" data-test-id="lone" /></Field>;
const itemOf = (id: string) => byTestId(host(), id).closest<HTMLElement>("[data-part='form-grid-item']") as HTMLElement;

describe("无标签行:同行格子算不算「显示上方标签」(与巡检同口径)", () => {
  it("已有兄弟字段的标签开 / 关(只改属性的变更路径)后重算", async () => {
    tops = { memo: 0, lone: 0 };
    view = await mount(<Toggle label />);
    expect(unlabeled("lone")).toBe(false);
    const row = cellOf("memo").firstElementChild;
    await view.rerender(<Toggle label={false} />);
    await settle(40);
    expect(cellOf("memo").firstElementChild).toBe(row);
    expect(row?.getAttribute("data-part")).toBe("field-label-band");
    expect(unlabeled("lone")).toBe(true);
    expect(unlabeled("memo")).toBe(true);
    await view.rerender(<Toggle label />);
    await settle(40);
    expect(unlabeled("lone")).toBe(false);
  });

  it("labelPlacement=\"hidden\" 的兄弟(只有读屏标签)不算", async () => {
    tops = { quiet: 0, lone: 0 };
    view = await mount(
      <FormGrid>
        <Field label="静默" labelPlacement="hidden"><Input data-test-id="quiet" /></Field>
        {LONE}
      </FormGrid>,
    );
    expect(unlabeled("lone")).toBe(true);
  });

  it("FormGridItem 兄弟:里面有可见的带标签字段才算;隐藏的不算", async () => {
    tops = { inside: 0, lone: 0 };
    view = await mount(
      <FormGrid>
        <FormGridItem span={2}><Field label="内含"><Input data-test-id="inside" /></Field></FormGridItem>
        {LONE}
      </FormGrid>,
    );
    expect(unlabeled("lone")).toBe(false);
    expect(itemOf("inside").hasAttribute("data-form-row-unlabeled")).toBe(false);
    await view.unmount();
    view = await mount(
      <FormGrid>
        <FormGridItem span={2}><div hidden><Field label="隐藏项"><Input data-test-id="inside" /></Field></div></FormGridItem>
        {LONE}
      </FormGrid>,
    );
    expect(unlabeled("lone")).toBe(true);
  });

  it("绝对定位的直接子项不参与分行", async () => {
    tops = { float: 0, lone: 0 };
    view = await mount(
      <FormGrid>
        <div data-floating="" style={{ position: "absolute" }}><Field label="浮层"><Input data-test-id="float" /></Field></div>
        {LONE}
      </FormGrid>,
    );
    expect(unlabeled("lone")).toBe(true);
    expect(host().querySelector("[data-floating]")?.hasAttribute("data-form-row-unlabeled")).toBe(false);
  });

  it("display: contents 的包装层往里展开:里面的格子参与分行、按格子写标记", async () => {
    tops = { name: 0, lone: 0, "wrapped-lone": 70 };
    view = await mount(
      <FormGrid>
        <div data-wrapper="" style={{ display: "contents" }}>
          <Field label="名称"><Input data-test-id="name" /></Field>
          <Field><input type="checkbox" aria-label="包内独立" data-test-id="wrapped-lone" /></Field>
        </div>
        {LONE}
      </FormGrid>,
    );
    expect(unlabeled("lone")).toBe(false);
    expect(unlabeled("name")).toBe(false);
    expect(unlabeled("wrapped-lone")).toBe(true);
    expect(bandHidden("wrapped-lone")).toBe(true);
    expect(host().querySelector("[data-wrapper]")?.hasAttribute("data-form-row-unlabeled")).toBe(false);
  });

  it("整行的非 Field 格子不扫描、不观察子树", async () => {
    const observe = vi.spyOn(window.MutationObserver.prototype, "observe");
    tops = { table: 0, lone: 70 };
    view = await mount(
      <FormGrid>
        <FormGridItem span="full"><Field label="明细"><Input data-test-id="table" /></Field></FormGridItem>
        {LONE}
      </FormGrid>,
    );
    const item = itemOf("table");
    const scan = vi.spyOn(item, "querySelectorAll");
    await relayout({ table: 0, lone: 70 });
    expect(unlabeled("lone")).toBe(true);
    expect(scan.mock.calls.filter(([selector]) => String(selector).includes("field-label"))).toEqual([]);
    const watched = observe.mock.calls.filter(([target, options]) => item.contains(target) && (target !== item || options?.subtree));
    expect(watched).toEqual([]);
  });
});
