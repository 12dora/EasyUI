// @vitest-environment happy-dom
/**
 * 用户风险:表单里的文本框不铺满字段;金额 / 数量框各表单自己拼(有的没单位、不右对齐、没有千分位);
 * 备注框有的单行有的多行、计数压住下一个字段;锁定的值渲染成灰掉的禁用框。渲染真实 antd(不 mock)逐条守住。
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { byTestId, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { Field } from "../primitives/field";
import { FieldInput, FieldTextArea, textAreaSizing } from "./field-adapter-input";
import { FieldInputNumber } from "./field-adapter-number";
import { groupDigits } from "./field-number-kind";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

beforeEach(() => installReducedMotion());

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

describe("FieldInput — 铺满与只读", () => {
  it("在 Field 里铺满控件槽(含带后缀的);不在 Field 里不加宽度类", async () => {
    view = await mount(
      <>
        <Field label="名称">
          <FieldInput data-test-id="plain" />
        </Field>
        <Field label="单价">
          <FieldInput suffix="元/千克" data-test-id="priced" />
        </Field>
        <FieldInput data-test-id="bare" />
      </>,
    );
    expect(byTestId(view.host, "plain").closest(".w-full")).not.toBeNull();
    expect(byTestId(view.host, "priced").closest(".w-full")).not.toBeNull();
    expect(byTestId(view.host, "bare").closest(".w-full")).toBeNull();
  });

  it("readOnly:显示值、不可编辑、无边框(不是灰掉的禁用态)", async () => {
    view = await mount(
      <Field label="编码">
        <FieldInput value="KH-001" readOnly onChange={() => undefined} data-test-id="code" />
      </Field>,
    );
    const input = byTestId(view.host, "code") as HTMLInputElement;
    expect(input.value).toBe("KH-001");
    expect(input.readOnly).toBe(true);
    expect(input.disabled).toBe(false);
    expect(view.host.querySelector(".ant-input-outlined")).toBeNull();
  });

  it("静态成员仍在:FieldInput.Password 接入 Field", async () => {
    view = await mount(
      <Field label="密码">
        <FieldInput.Password data-test-id="pw" />
      </Field>,
    );
    expect(byTestId(view.host, "pw").getAttribute("type")).toBe("password");
  });
});

describe("FieldInputNumber — kind 预设", () => {
  it("money:缺省后缀「元」、2 位小数、千分位、右对齐", async () => {
    view = await mount(
      <Field label="金额">
        <FieldInputNumber kind="money" value={1234567.5} data-test-id="amount" />
      </Field>,
    );
    const input = byTestId(view.host, "amount") as HTMLInputElement;
    expect(input.value).toBe("1,234,567.50");
    expect(view.host.querySelector(".ant-input-number-suffix")?.textContent).toBe("元");
    expect(view.host.querySelector("[class*='text-right']")).not.toBeNull();
  });

  it("money 给 currency 换后缀;显式 suffix / precision 优先", async () => {
    view = await mount(
      <>
        <FieldInputNumber kind="money" currency="美元" value={10} data-test-id="usd" />
        <FieldInputNumber kind="money" suffix="万元" precision={1} value={10} data-test-id="own" />
      </>,
    );
    const suffixes = Array.from(view.host.querySelectorAll(".ant-input-number-suffix")).map((el) => el.textContent);
    expect(suffixes).toEqual(["美元", "万元"]);
    expect((byTestId(view.host, "own") as HTMLInputElement).value).toBe("10.0");
  });

  it("quantity:后缀取 unit、千分位、右对齐;不强加小数位", async () => {
    view = await mount(<FieldInputNumber kind="quantity" unit="千克" value={12500} data-test-id="qty" />);
    expect((byTestId(view.host, "qty") as HTMLInputElement).value).toBe("12,500");
    expect(view.host.querySelector(".ant-input-number-suffix")?.textContent).toBe("千克");
    expect(view.host.querySelector("[class*='text-right']")).not.toBeNull();
  });

  it("percent:后缀「%」", async () => {
    view = await mount(<FieldInputNumber kind="percent" value={12} data-test-id="rate" />);
    expect(view.host.querySelector(".ant-input-number-suffix")?.textContent).toBe("%");
  });

  it("没有 kind 时与原来一致:无千分位、不右对齐", async () => {
    view = await mount(<FieldInputNumber value={12500} data-test-id="plain" />);
    expect((byTestId(view.host, "plain") as HTMLInputElement).value).toBe("12500");
    expect(view.host.querySelector("[class*='text-right']")).toBeNull();
  });

  it("groupDigits:只给整数部分加千分位,小数与输入中的小数点原样", () => {
    expect(groupDigits(1234567.891)).toBe("1,234,567.891");
    expect(groupDigits("1234.")).toBe("1,234.");
    expect(groupDigits("-1234567")).toBe("-1,234,567");
    expect(groupDigits(999)).toBe("999");
  });
});

describe("FieldTextArea — 备注 / 事由预设", () => {
  it("缺省随内容撑高(rows 作下限,缺省 2);autoSize={false} 固定行数", async () => {
    view = await mount(
      <>
        <FieldTextArea data-test-id="a" />
        <FieldTextArea rows={4} data-test-id="b" />
        <FieldTextArea autoSize={false} data-test-id="fixed" />
        <FieldTextArea autoSize={false} rows={3} data-test-id="fixed-3" />
      </>,
    );
    expect(byTestId(view.host, "a").getAttribute("rows")).toBe("2");
    expect(byTestId(view.host, "b").getAttribute("rows")).toBe("4");
    // 撑高由 antd autoSize 测量后写内联样式(resize: none);固定行数时没有。
    expect(byTestId(view.host, "a").style.resize).toBe("none");
    expect(byTestId(view.host, "b").style.resize).toBe("none");
    expect(byTestId(view.host, "fixed").style.resize).toBe("");
    expect(byTestId(view.host, "fixed").getAttribute("rows")).toBe("2");
    expect(byTestId(view.host, "fixed-3").getAttribute("rows")).toBe("3");
  });

  it("交给 antd 的行数:下限 rows(缺省 2),上限 Math.max(rows, 8);autoSize={false} 固定;宿主写法原样", () => {
    expect(textAreaSizing(undefined, undefined)).toEqual({ rows: 2, autoSize: { minRows: 2, maxRows: 8 } });
    expect(textAreaSizing(4, undefined)).toEqual({ rows: 4, autoSize: { minRows: 4, maxRows: 8 } });
    expect(textAreaSizing(12, undefined)).toEqual({ rows: 12, autoSize: { minRows: 12, maxRows: 12 } });
    expect(textAreaSizing(undefined, false)).toEqual({ rows: 2, autoSize: false });
    expect(textAreaSizing(3, false)).toEqual({ rows: 3, autoSize: false });
    expect(textAreaSizing(undefined, { minRows: 1, maxRows: 3 })).toEqual({ rows: 2, autoSize: { minRows: 1, maxRows: 3 } });
    expect(textAreaSizing(undefined, true)).toEqual({ rows: 2, autoSize: true });
  });

  it("autoSize={false}:不写内联高度(固定框,行数由 rows 决定)", async () => {
    view = await mount(<FieldTextArea autoSize={false} rows={3} defaultValue={"一\n二\n三\n四\n五"} data-test-id="fixed" />);
    const area = byTestId(view.host, "fixed");
    expect(area.getAttribute("rows")).toBe("3");
    expect(area.style.height).toBe("");
    expect(area.style.maxHeight).toBe("");
  });

  it("宿主写的 autoSize 原样生效", async () => {
    view = await mount(<FieldTextArea autoSize={{ minRows: 3, maxRows: 5 }} data-test-id="own" />);
    expect(byTestId(view.host, "own").style.resize).toBe("none");
  });

  it("给了 maxLength 缺省带计数(在文本框的外壳里,不另占一行);显式 showCount={false} 关掉", async () => {
    view = await mount(
      <>
        <div data-test-id="counted-row">
          <FieldTextArea maxLength={500} value="" onChange={() => undefined} data-test-id="counted" />
        </div>
        <div data-test-id="plain-row">
          <FieldTextArea maxLength={500} showCount={false} value="" onChange={() => undefined} data-test-id="plain" />
        </div>
        <div data-test-id="free-row">
          <FieldTextArea data-test-id="free" />
        </div>
      </>,
    );
    expect(byTestId(view.host, "counted-row").querySelector(".ant-input-data-count")?.textContent).toBe("0 / 500");
    expect(byTestId(view.host, "plain-row").querySelector(".ant-input-data-count")).toBeNull();
    expect(byTestId(view.host, "free-row").querySelector(".ant-input-data-count")).toBeNull();
  });
});
