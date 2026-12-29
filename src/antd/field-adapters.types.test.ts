/**
 * 类型回归:`withField` 包过的控件必须保留 antd 原控件的(泛型)签名。
 * 0.8.x 里 `FieldDatePicker` 的 onChange 日期参数、`FieldSelect` 的 value 都退化成了 `unknown`,
 * 宿主只能到处 `as Dayjs`。这里用 `expectTypeOf` 钉住;运行期是空操作,
 * `testId`(库统一约定)由 `WithTestId` 补充重载提供:原签名在前不动,所以没写 testId 时泛型推断照旧。
 * 真正的检查在类型检查阶段(`pnpm vitest run --typecheck src/antd/field-adapters.types.test.ts`)。
 *
 * 直接以函数形式「调用」组件,等价于 JSX 的泛型推断;这些调用包在从不执行的函数里,不触发 hooks。
 */
import { Input, Select } from "antd";
import type { Dayjs } from "dayjs";
import type { ComponentProps, ComponentType } from "react";
import { describe, expect, expectTypeOf, it } from "vitest";

import { FieldDatePicker, FieldRangePicker } from "./field-adapter-date";
import { FieldInput } from "./field-adapter-input";
import { FieldInputNumber } from "./field-adapter-number";
import { FieldSelect } from "./field-adapter-select";
import { withField } from "./field-adapters";
import type { FieldSelectProps } from "./field-adapter-types";

describe("withField 保留原控件类型", () => {
  it("withField 包过的控件仍是原控件类型;Field* 适配件保留静态成员", () => {
    expectTypeOf(withField(Select)).toExtend<typeof Select>();
    expectTypeOf(withField(Input)).toExtend<typeof Input>();
    expectTypeOf(FieldSelect.Option).toEqualTypeOf<typeof Select.Option>();
    expectTypeOf(FieldInput.Password).toBeFunction();
    expectTypeOf(FieldDatePicker.RangePicker).toBeFunction();
  });

  it("testId 有类型:字符串可写,别的类型报错,泛型控件的显式写法也接受", () => {
    const typeOnly = () => {
      FieldInput({ testId: "name" });
      FieldSelect({ testId: "kind", options: [] });
      FieldSelect<number>({ testId: "kind", value: 1 });
      FieldDatePicker({ testId: "day" });
      FieldRangePicker({ testId: "span" });
      FieldRangePicker({ testId: "span", quickRanges: ["thisMonth", "last12Months"], quickRangesPlacement: "inline", locale: "en" });
      // @ts-expect-error 快捷区间只接受 DatePresetId
      FieldRangePicker({ quickRanges: ["nextMonth"] });
      // @ts-expect-error testId 必须是字符串
      FieldInput({ testId: 1 });
    };
    expect(typeof typeOnly).toBe("function");
  });

  it("testId 与类型化的 value / onChange 同时使用:泛型不擦除", () => {
    const typeOnly = () => {
      FieldSelect<number>({
        testId: "kind",
        value: 1,
        onChange: (value) => {
          expectTypeOf(value).toEqualTypeOf<number>();
        },
      });
      // @ts-expect-error 带 testId 时 FieldSelect<number> 仍不接受字符串 value
      FieldSelect<number>({ testId: "kind", value: "a" });
      FieldDatePicker({
        testId: "day",
        onChange: (date, dateString) => {
          expectTypeOf(date).toEqualTypeOf<Dayjs | null>();
          expectTypeOf(dateString).toEqualTypeOf<string | null>();
        },
      });
      FieldInputNumber<number>({
        testId: "qty",
        onChange: (value) => {
          expectTypeOf(value).toEqualTypeOf<number | null>();
        },
      });
    };
    expect(typeof typeOnly).toBe("function");
  });

  it("输入控件型的静态成员同样有 testId(Input.Password / RangePicker)", () => {
    const typeOnly = () => {
      FieldInput.Password({ testId: "pw" });
      FieldDatePicker.RangePicker({ testId: "span" });
      // @ts-expect-error testId 必须是字符串
      FieldInput.Password({ testId: 1 });
    };
    expect(typeof typeOnly).toBe("function");
  });
});

describe("withField 保留原控件的泛型 props", () => {
  it("FieldDatePicker 的 onChange / value 是 Dayjs", () => {
    const typeOnly = () => {
      // 注意别写 `value: null`:antd 会据此把 ValueType 推成 never,date 只剩 null(裸 DatePicker 同样如此,与 withField 无关)。
      FieldDatePicker({
        onChange: (date, dateString) => {
          expectTypeOf(date).toEqualTypeOf<Dayjs | null>();
          expectTypeOf(dateString).toEqualTypeOf<string | null>();
        },
      });
      FieldDatePicker({
        defaultValue: {} as Dayjs,
        onOk: (date) => {
          expectTypeOf(date).toEqualTypeOf<Dayjs>();
        },
      });
    };
    expect(typeof typeOnly).toBe("function");
  });

  it("FieldSelect<number> 的 value / onChange 是 number", () => {
    const typeOnly = () => {
      FieldSelect<number>({
        value: 1,
        onChange: (value) => {
          expectTypeOf(value).toEqualTypeOf<number>();
        },
      });
      // @ts-expect-error FieldSelect<number> 不接受字符串 value
      FieldSelect<number>({ value: "a" });
    };
    expect(typeof typeOnly).toBe("function");
  });

  it("FieldRangePicker 的 value / onChange 是元组", () => {
    type RangeProps = ComponentProps<typeof FieldRangePicker>;
    expectTypeOf<NonNullable<RangeProps["value"]>>().toEqualTypeOf<
      [start: Dayjs | null | undefined, end: Dayjs | null | undefined]
    >();
    expectTypeOf<Parameters<NonNullable<RangeProps["onChange"]>>>().toEqualTypeOf<
      [dates: [start: Dayjs | null, end: Dayjs | null] | null, dateStrings: [string, string]]
    >();
  });

  it("withField<Props>(X) 返回 ComponentType<Props>(testId 不处理)", () => {
    const Legacy = withField<ComponentProps<typeof Input>>(Input);
    expectTypeOf(Legacy).toEqualTypeOf<ComponentType<ComponentProps<typeof Input>>>();
  });
});

describe("Field* 适配件的 size 只认 ControlSize", () => {
  it("2xs / sm / md / lg 可写,antd 的 small / middle / large 报错", () => {
    const typeOnly = () => {
      FieldInput({ size: "2xs" });
      FieldInput({ size: "md" });
      FieldSelect({ size: "lg", options: [] });
      FieldDatePicker({ size: "sm" });
      FieldRangePicker({ size: "sm" });
      FieldInputNumber({ size: "lg" });
      FieldInput.Password({ size: "sm" });
      // @ts-expect-error antd 取值不再接受
      FieldInput({ size: "small" });
      // @ts-expect-error antd 取值不再接受
      FieldSelect({ size: "middle", options: [] });
      // @ts-expect-error antd 取值不再接受
      FieldDatePicker({ size: "large" });
      // @ts-expect-error antd 取值不再接受
      FieldInputNumber({ size: "small" });
    };
    expect(typeof typeOnly).toBe("function");
  });

  it("withField(原 antd 控件)仍按 antd 自己的 size", () => {
    const Wrapped = withField(Input);
    const typeOnly = () => {
      Wrapped({ size: "small" });
    };
    expect(typeof typeOnly).toBe("function");
  });
});

describe("FieldSelect 的 props 是显式清单", () => {
  it("清单内的 antd 属性可写", () => {
    const typeOnly = () => {
      FieldSelect({ options: [], mode: "multiple", showSearch: true, allowClear: true, loading: false, optionFilterProp: "label", popupMatchSelectWidth: false, notFoundContent: null, maxTagCount: "responsive", virtual: false });
      FieldSelect({ options: [], labels: { placeholder: "选择" }, locale: "en", valueLabel: "名称", readOnly: true, parentValue: null });
    };
    expect(typeof typeOnly).toBe("function");
  });

  it("清单之外的 antd 属性报错(逃生口是 withField(Select))", () => {
    const typeOnly = () => {
      // @ts-expect-error popupRender 不在清单里
      FieldSelect({ options: [], popupRender: (menu: unknown) => menu });
      // @ts-expect-error variant 不在清单里
      FieldSelect({ options: [], variant: "borderless" });
      withField(Select)({ options: [], variant: "borderless" });
    };
    expect(typeof typeOnly).toBe("function");
  });

  it("FieldSelectProps 是对外的 props 类型(onChange 带 meta)", () => {
    type Props = FieldSelectProps<number>;
    expectTypeOf<NonNullable<Props["value"]>>().toEqualTypeOf<number>();
    expectTypeOf<NonNullable<Props["onChange"]>>().parameter(2).toHaveProperty("source");
  });
});
