// @vitest-environment happy-dom
/**
 * 用户风险:明细表格单元格 / 条件行里的校验错误、提示写在控件下方,长句折行把整行撑高,报错 / 消错时行高跳动;
 * 改成浮出后读屏听不到、错误消失浮层还挂着、浮层盖住控件自己的下拉、抢走焦点、Esc 先关掉外面的侧滑;
 * 紧凑区以外(表单栅格、详情清单编辑态、单字段行内编辑)的字段也被改成浮出,看不到错误。
 * 钉住 Field `errorDisplay`:紧凑行编辑区里没有可见标签的字段 → 消息不占版面、悬停 / 聚焦浮出、aria-describedby 仍指向含原文的节点;
 * 其余字段照旧在控件下方。
 */
import { act, useState } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { Field, Input } from "./field";
import { FieldErrorDisplayProvider } from "./field-context";
import { Cell, describedText, fieldOf, hover, inputOf, QtyCell, slotOf, tip, wait } from "./field-error-tip-test-support";
import { FormLayout } from "./form-layout";
import { pointer, pressEscape } from "./hover-card-test-support";
import { LayerBoundary } from "./layer-boundary";
import { RepeatableRows } from "./repeatable-rows";
import { SlideOver } from "./slide-over";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const LONG = "请填写大于 0 的数量，至多 6 位小数";

let view: MountedView | null = null;

beforeEach(() => installReducedMotion());

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});


describe("Field errorDisplay — 紧凑区里标签只给读屏(表格单元格)", () => {
  it("错误不占版面:不渲染消息行,错误节点视觉隐藏,aria-describedby 仍读到原文", async () => {
    view = await mount(<QtyCell error={LONG} />);
    const field = fieldOf();
    expect(field.querySelector("[data-part='field-messages']")).toBeNull();
    const node = field.querySelector<HTMLElement>("[data-part='field-error']");
    expect(node?.className).toBe("sr-only");
    expect(node?.getAttribute("data-error-display")).toBe("tooltip");
    expect(inputOf().getAttribute("aria-invalid")).toBe("true");
    expect(describedText(inputOf())).toContain(LONG);
    expect(tip()).toBeNull();
  });

  it("悬停控件浮出原文,移开后关闭", async () => {
    view = await mount(<QtyCell error={LONG} />);
    await hover(slotOf());
    expect(tip()?.textContent).toBe(LONG);
    // 浮层只是可见副本:读屏走 aria-describedby,不读两遍。
    expect(tip()?.getAttribute("aria-hidden")).toBe("true");
    await pointer(slotOf(), "pointerleave");
    await wait(200);
    expect(tip()).toBeNull();
  });

  it("键盘聚焦控件浮出,焦点留在控件上;错误消失时浮层随即关上", async () => {
    let clear: () => void = () => undefined;
    function Harness() {
      const [error, setError] = useState<string | undefined>(LONG);
      clear = () => setError(undefined);
      return <QtyCell error={error} />;
    }
    view = await mount(<Harness />);
    const input = inputOf();
    await act(async () => input.focus());
    expect(tip()?.textContent).toBe(LONG);
    expect(document.activeElement).toBe(input);
    await act(async () => clear());
    expect(tip()).toBeNull();
    expect(fieldOf().querySelector("[data-part='field-error']")).toBeNull();
    expect(inputOf()).toBe(input);
  });

  it("报错时焦点已在控件里(提交校验后):直接浮出", async () => {
    let fail: () => void = () => undefined;
    function Harness() {
      const [error, setError] = useState<string | undefined>(undefined);
      fail = () => setError(LONG);
      return <QtyCell error={error} />;
    }
    view = await mount(<Harness />);
    await act(async () => inputOf().focus());
    expect(tip()).toBeNull();
    await act(async () => fail());
    expect(tip()?.textContent).toBe(LONG);
  });

});

describe("Field errorDisplay — 浮层开合(紧凑区)", () => {
  it("触屏:点按控件浮出(再点不关),点外面收起", async () => {
    view = await mount(<QtyCell error={LONG} />);
    const slot = slotOf();
    await pointer(slot, "pointerdown", "touch");
    await act(async () => slot.click());
    expect(tip()?.textContent).toBe(LONG);
    await pointer(slot, "pointerdown", "touch");
    await act(async () => slot.click());
    expect(tip()?.textContent).toBe(LONG);
    await pointer(document.body, "pointerdown", "touch");
    expect(tip()).toBeNull();
  });

  it("鼠标扫过不闪:悬停不足 300ms 不浮出", async () => {
    view = await mount(<QtyCell error={LONG} />);
    await pointer(slotOf(), "pointerenter");
    await wait(100);
    expect(tip()).toBeNull();
    await pointer(slotOf(), "pointerleave");
    await wait(300);
    expect(tip()).toBeNull();
  });

  it("浮层不接指针:pointer-events none,指针移进浮层也不留住它", async () => {
    view = await mount(<QtyCell error={LONG} />);
    await hover(slotOf());
    const panel = tip() as HTMLElement;
    expect(panel.className.split(" ")).toContain("pointer-events-none");
    await pointer(slotOf(), "pointerleave");
    await pointer(panel, "pointerenter");
    await wait(200);
    expect(tip()).toBeNull();
  });

  it("只有警告:控件槽带警示描边,浮层里是警告;有错误时错误优先(无描边);中性提示 / 说明不描边", async () => {
    let state: (next: Messages) => void = () => undefined;
    function Harness() {
      const [props, setProps] = useState<Messages>({ warning: "超出可发 20 kg", hint: "吨" });
      state = setProps;
      return <QtyCell {...props} />;
    }
    view = await mount(<Harness />);
    expect(slotOf().getAttribute("data-tip")).toBe("warning");
    expect(slotOf().className).toContain("data-[tip=warning]:outline-[rgb(var(--status-pending))]");
    expect(describedText(inputOf())).toContain("超出可发 20 kg");
    expect(describedText(inputOf())).not.toContain("吨");
    expect(fieldOf().querySelector("[data-part='field-warning']")?.className).toBe("sr-only");
    await hover(slotOf());
    expect(tip()?.textContent).toBe("超出可发 20 kg");
    await act(async () => state({ warning: "超出可发 20 kg", error: "必填" }));
    expect(slotOf().getAttribute("data-tip")).toBeNull();
    expect(inputOf().getAttribute("aria-invalid")).toBe("true");
    await act(async () => state({ hint: "吨" }));
    expect(slotOf().getAttribute("data-tip")).toBeNull();
    await act(async () => state({ description: "按最小包装" }));
    expect(slotOf().getAttribute("data-tip")).toBeNull();
  });
});

describe("Field warning — 控件下方(inline)", () => {
  it("警告占提示位、警示色,挂进 aria-describedby;有错误时让位", async () => {
    let fail: () => void = () => undefined;
    function Harness() {
      const [error, setError] = useState<string | undefined>(undefined);
      fail = () => setError("必填");
      return (
        <Field label="数量" hint="吨" warning="超出可发 20 kg" error={error} testId="qty">
          <Input />
        </Field>
      );
    }
    view = await mount(<Harness />);
    const node = fieldOf().querySelector<HTMLElement>("[data-part='field-messages'] [data-part='field-warning']");
    expect(node?.textContent).toBe("超出可发 20 kg");
    expect(node?.className).toContain("text-[rgb(var(--status-pending-ink))]");
    expect(fieldOf().textContent).not.toContain("吨");
    expect(describedText(inputOf())).toContain("超出可发 20 kg");
    expect(slotOf().getAttribute("data-tip")).toBeNull();
    await act(async () => fail());
    expect(fieldOf().querySelector("[data-part='field-warning']")).toBeNull();
    expect(fieldOf().querySelector("[data-part='field-error']")?.textContent).toBe("必填");
  });
});

describe("Field errorDisplay — 紧凑区以外照旧在控件下方", () => {
  it("区外单独 labelPlacement=hidden(详情清单编辑态、单字段行内编辑):错误可见", async () => {
    view = await mount(
      <Field label="数量" labelPlacement="hidden" error="必填" testId="qty">
        <Input />
      </Field>,
    );
    const node = fieldOf().querySelector<HTMLElement>("[data-part='field-error']");
    expect(node?.className).not.toContain("sr-only");
    expect(node?.textContent).toBe("必填");
    await hover(slotOf());
    expect(tip()).toBeNull();
  });

  it("带可见标签:错误在控件下方的消息行里,即使在紧凑区", async () => {
    view = await mount(
      <Cell>
        <Field label="数量" error="必填" testId="qty">
          <Input />
        </Field>
      </Cell>,
    );
    const slot = fieldOf().querySelector("[data-part='field-messages']");
    const node = slot?.querySelector<HTMLElement>("[data-part='field-error']");
    expect(node?.textContent).toBe("必填");
    expect(node?.className).not.toContain("sr-only");
    expect(slot?.className).toContain("min-h-[1.125rem]");
    await hover(slotOf());
    expect(tip()).toBeNull();
  });

  it("无标签、不在紧凑区:照旧在控件下方", async () => {
    view = await mount(
      <Field error="必填" testId="qty">
        <Input aria-label="数量" />
      </Field>,
    );
    expect(fieldOf().querySelector("[data-part='field-messages'] [data-part='field-error']")?.textContent).toBe("必填");
  });

  it("紧凑区内的 FormLayout 不继承", async () => {
    view = await mount(
      <Cell>
        <FormLayout>
          <Field error="必填" testId="inner">
            <Input aria-label="备注" />
          </Field>
        </FormLayout>
      </Cell>,
    );
    expect(fieldOf("inner").querySelector("[data-part='field-messages'] [data-part='field-error']")?.textContent).toBe("必填");
  });

  it("紧凑区里打开的浮层(LayerBoundary:Dialog / Popover / 侧滑)不继承", async () => {
    view = await mount(
      <Cell>
        <LayerBoundary>
          <Field error="必填" testId="inner">
            <Input aria-label="备注" />
          </Field>
        </LayerBoundary>
      </Cell>,
    );
    expect(fieldOf("inner").querySelector("[data-part='field-messages'] [data-part='field-error']")?.textContent).toBe("必填");
  });
});

describe("RepeatableRows — 行内排版的无标签字段", () => {
  type Row = { id: string };
  const ITEMS: Row[] = [{ id: "a" }];

  function rows(layout: "inline" | "cards") {
    return (
      <RepeatableRows<Row>
        items={ITEMS}
        getKey={(item) => item.id}
        onChange={() => undefined}
        createItem={() => ({ id: "b" })}
        layout={layout}
        columnLabels={["数量"]}
        renderRow={() => (
          <Field error={LONG} testId="qty">
            <Input aria-label="数量" />
          </Field>
        )}
      />
    );
  }

  it("行内排版:错误浮出,不撑高本行", async () => {
    view = await mount(rows("inline"));
    expect(fieldOf().querySelector("[data-part='field-messages']")).toBeNull();
    expect(describedText(inputOf())).toContain(LONG);
    await hover(slotOf());
    expect(tip()?.textContent).toBe(LONG);
  });

  it("卡片排版:错误照旧在控件下方", async () => {
    view = await mount(rows("cards"));
    expect(fieldOf().querySelector("[data-part='field-messages'] [data-part='field-error']")?.textContent).toBe(LONG);
  });
});
