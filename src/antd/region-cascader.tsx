"use client";

/**
 * `RegionCascader`:省 → 市(→ 区县)的地区选择(`FormField` 的直接子控件,接 `value` / `onChange` 与表单接线属性)。
 *
 * - 值是 GB/T 2260 代码数组:`[]` / `null` = 没选,`["320000"]` = 只选了省,`["320000", "320100"]` = 省 + 市,
 *   `levels={3}` 时再加一个选填的区县 `["320000", "320100", "320102"]`;名称(全称 / 简称)由库内数据集给出,宿主不用存名称;
 * - 并排的可搜索下拉(按名称 / 简称 / 代码过滤):选省后城市下拉只列该省的市,选市后区县下拉只列该市的区县,上级一换清掉下级;
 * - 单级地区(直辖市、香港、澳门、台湾,见 `isSingleLevelRegion`)只选省级:选中后城市自动等于它自己
 *   (`["310000", "310000"]`),城市下拉显示「上海市」并禁用;直辖市的区(浦东新区…)是第三级,挂在这个自动的城市下;
 * - 省直辖县级(济源、仙桃、海南各县等)作为「市」列在所属省下,它们没有区县;不设区的市(东莞、中山、儋州、嘉峪关)和台湾 / 香港 / 澳门
 *   同样没有区县可选,区县下拉禁用;
 * - 区县数据(约 2900 条)在单独的模块里,`levels={3}` 才懒加载,加载期间区县下拉显示加载中;
 * - 值里的代码不在数据集 / 下级不属于上级时,该部分按未选显示(不露出原始代码);
 * - 无障碍:根是 `role="group"`,名字经 `aria-labelledby` 取所在 Field 的标签;三个下拉各有自己的读屏名(省份 / 城市 / 区县),`<label for>` 指向省份下拉;
 * - `disabled` 只在为真时下发给下拉:不写时 `Form disabled`(FormOverlay 保存中 / 只读)照常生效。
 */

import { Select, type GetRef } from "antd";
import { useEffect, useMemo, useState, type FocusEventHandler, type Ref } from "react";

import { useOwnedInputAutoComplete } from "../autocomplete-default";
import type { UiLocale } from "../label-locale";
import { useFieldContext } from "../primitives/field-context";
import { partId } from "../primitives/test-id";
import { usePopupEscape } from "../primitives/use-popup-escape";
import { fold } from "../search/chinese-query";
import { useDefaultLabels } from "../use-default-labels";
import { useAntdFieldProps, type AntdFieldOwnProps } from "./field-adapters";
import { withFormFieldDefaultSpan } from "./form-field-traits";
import { findChinaCity, findChinaProvince, listChinaCities, listChinaProvinces } from "./region-data";
import { REGION_CASCADER_LABEL_CATALOG, type RegionCascaderLabels } from "./region-cascader-labels";

export type { RegionCascaderLabels } from "./region-cascader-labels";

/** `[]` 没选 · `[省]` · `[省, 市]` · `[省, 市, 区县]`;单级地区选中后是 `[省, 省]`(再加区县 `[省, 省, 区县]`)。 */
export type RegionValue = readonly string[];

type SelectRef = GetRef<typeof Select>;
type CountiesModule = typeof import("./region-counties");
type CountiesState = { status: "idle" | "loading" | "failed" } | { status: "ready"; module: CountiesModule };

export interface RegionCascaderProps extends AntdFieldOwnProps {
  value?: RegionValue | null;
  /** 选择变化;清空回调 `null`。`levels={2}` 时数组最多两项。 */
  onChange?: (value: string[] | null) => void;
  /** 层级:2 = 省 → 市(默认),3 = 再加选填的区县(区县数据懒加载)。 */
  levels?: 2 | 3;
  disabled?: boolean;
  /** 默认 true。 */
  allowClear?: boolean;
  /** 下拉里与已选项显示全称(默认)或简称(「江苏」「南京」)。 */
  nameStyle?: "full" | "short";
  className?: string;
  onBlur?: FocusEventHandler<HTMLElement>;
  /** 指向省份下拉(`FormField` 经它让 `form.focusField` 生效)。 */
  ref?: Ref<SelectRef>;
  /** 子部件:`${testId}-province`、`${testId}-city`、`${testId}-county`。 */
  testId?: string;
  labels?: Partial<RegionCascaderLabels>;
  locale?: UiLocale;
}

interface RegionOption {
  value: string;
  label: string;
  /** 过滤用:全称 + 简称 + 代码。 */
  search: string;
}

function toOption(region: { code: string; name: string; short: string }, style: "full" | "short"): RegionOption {
  return { value: region.code, label: style === "short" ? region.short : region.name, search: fold(`${region.name} ${region.short} ${region.code}`) };
}

function filterOption(input: string, option?: RegionOption): boolean {
  const key = fold(input);
  return !key || (option?.search.includes(key) ?? false);
}

interface Resolved {
  province: string | undefined;
  /** 单级地区取省级代码。 */
  city: string | undefined;
  county: string | undefined;
}

const NOTHING: Resolved = { province: undefined, city: undefined, county: undefined };

function resolveCity(province: { code: string; singleLevel: boolean }, value: RegionValue): string | undefined {
  const picked = findChinaCity(province.singleLevel ? province.code : value[1]);
  return picked?.provinceCode === province.code ? picked.code : undefined;
}

/** 值里能解析出来的省 / 市 / 区县代码(不认识的当没选;下级不属于上级也当没选)。 */
function resolveValue(value: RegionValue | null | undefined, counties: CountiesModule | null): Resolved {
  const province = findChinaProvince(value?.[0]);
  if (!province || !value) return NOTHING;
  const city = resolveCity(province, value);
  const county = city ? counties?.findChinaCounty(value[2]) : null;
  return { province: province.code, city, county: county?.cityCode === city ? county?.code : undefined };
}

/** 并排下拉共有的外观与行为;省份下拉另带 id / ref。 */
function useSharedProps(props: RegionCascaderProps, notFound: string) {
  const wired = useAntdFieldProps({ id: props.id, "aria-describedby": props["aria-describedby"], "aria-invalid": props["aria-invalid"], "aria-required": props["aria-required"], status: props.status, size: props.size });
  const { id, ...wiring } = wired;
  const shared = { ...wiring, virtual: false, className: "min-w-0 flex-1", disabled: props.disabled || undefined, allowClear: props.allowClear ?? true, showSearch: { filterOption }, notFoundContent: notFound, onBlur: props.onBlur } as const;
  return { id, shared };
}

/** 区县数据只在 `levels={3}` 时懒加载一次(加载失败区县下拉保持禁用,省 / 市照常可用)。 */
function useCounties(enabled: boolean): CountiesState {
  const [state, setState] = useState<CountiesState>({ status: "idle" });
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    setState((prev) => (prev.status === "ready" ? prev : { status: "loading" }));
    import("./region-counties").then(
      (module) => live && setState({ status: "ready", module }),
      () => live && setState({ status: "failed" }),
    );
    return () => {
      live = false;
    };
  }, [enabled]);
  return state;
}

/** 只在确实要禁用时给 `true`;`false` / 未写交给 antd(`Form disabled`)。 */
function disabledOf(...flags: ReadonlyArray<boolean | undefined>): true | undefined {
  return flags.some(Boolean) ? true : undefined;
}

function countyPlaceholder(t: RegionCascaderLabels, city: string | undefined, state: CountiesState, count: number): string {
  if (!city) return t.countyNeedCity;
  return state.status === "ready" && count === 0 ? t.countyNone : t.countyPlaceholder;
}

/** 三个下拉的选项、已解析的值和各级的选择回调。 */
function useRegionModel({ value, onChange, levels = 2, nameStyle = "full" }: RegionCascaderProps) {
  const countiesState = useCounties(levels === 3);
  const counties = countiesState.status === "ready" ? countiesState.module : null;
  const { province, city, county } = resolveValue(value, counties);
  const provinceOptions = useMemo(() => listChinaProvinces().map((p) => toOption(p, nameStyle)), [nameStyle]);
  const cityOptions = useMemo(() => (province ? listChinaCities(province).map((c) => toOption(c, nameStyle)) : []), [province, nameStyle]);
  const countyOptions = useMemo(() => (city && counties ? counties.listChinaCounties(city).map((c) => toOption(c, nameStyle)) : []), [city, counties, nameStyle]);
  const singleLevel = province !== undefined && findChinaProvince(province)?.singleLevel === true;
  return {
    province, city, county, provinceOptions, cityOptions, countyOptions, singleLevel,
    cityDisabled: singleLevel || !province,
    countyDisabled: !city || countyOptions.length === 0,
    countyLoading: countiesState.status === "loading" && city !== undefined,
    countyPlaceholder: (t: RegionCascaderLabels) => countyPlaceholder(t, city, countiesState, countyOptions.length),
    pickProvince: (code: string | undefined) => onChange?.(!code ? null : findChinaProvince(code)?.singleLevel ? [code, code] : [code]),
    pickCity: (code: string | undefined) => province && onChange?.(code ? [province, code] : [province]),
    pickCounty: (code: string | undefined) => province && city && onChange?.(code ? [province, city, code] : [province, city]),
  };
}

/** 省 / 市 / 区并排的三个下拉:在 `FormField` 里缺省跨 2 列(1 列放不下三个下拉)。 */
export const RegionCascader = /* @__PURE__ */ withFormFieldDefaultSpan(function RegionCascader(props: RegionCascaderProps) {
  const { levels = 2, className, ref, testId, labels, locale } = props;
  const t = useDefaultLabels(REGION_CASCADER_LABEL_CATALOG, labels, locale);
  const { id, shared } = useSharedProps(props, t.empty);
  const provinceOpener = usePopupEscape({});
  const cityOpener = usePopupEscape({});
  const countyOpener = usePopupEscape({});
  const m = useRegionModel(props);
  const labelId = useFieldContext()?.labelId;
  const provinceAc = useOwnedInputAutoComplete<SelectRef>({ hostRef: ref });
  const cityAc = useOwnedInputAutoComplete<SelectRef>();
  const countyAc = useOwnedInputAutoComplete<SelectRef>({ deps: [levels] });
  return (
    <div role="group" aria-labelledby={labelId} className={["flex w-full items-center gap-2", className].filter(Boolean).join(" ")} data-test-id={testId}>
      <Select<string, RegionOption>
        {...shared}
        {...provinceOpener}
        ref={provinceAc.ref}
        classNames={provinceAc.classNames}
        id={id}
        aria-label={t.provinceAria}
        data-test-id={partId(testId, "province")}
        options={m.provinceOptions}
        value={m.province}
        placeholder={t.provincePlaceholder}
        onChange={m.pickProvince}
      />
      <Select<string, RegionOption>
        {...shared}
        {...cityOpener}
        ref={cityAc.ref}
        classNames={cityAc.classNames}
        aria-label={t.cityAria}
        data-test-id={partId(testId, "city")}
        options={m.cityOptions}
        value={m.city}
        placeholder={m.province ? t.cityPlaceholder : t.cityNeedProvince}
        disabled={disabledOf(props.disabled, m.cityDisabled)}
        allowClear={shared.allowClear && !m.singleLevel}
        onChange={m.pickCity}
      />
      {levels === 3 ? (
        <Select<string, RegionOption>
          {...shared}
          {...countyOpener}
          ref={countyAc.ref}
          classNames={countyAc.classNames}
          aria-label={t.countyAria}
          data-test-id={partId(testId, "county")}
          options={m.countyOptions}
          value={m.county}
          placeholder={m.countyPlaceholder(t)}
          loading={m.countyLoading}
          disabled={disabledOf(props.disabled, m.countyDisabled)}
          onChange={m.pickCounty}
        />
      ) : null}
    </div>
  );
}, 2);
