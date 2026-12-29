"use client";

import { Field } from "@easy-enterprise/ui";
import { AddressPicker, RegionCascader, chinaRegionPathNames, findChinaCity, findChinaCounty, findChinaProvince, isSingleLevelRegion, type RegionValue } from "@easy-enterprise/ui/antd";
import { useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";
import { fakeSearch } from "./address-picker-parts";

/*
 * RegionCascader 陈列页:省 → 市两级选择(`levels={3}` 再加选填的区县;值是 GB/T 2260 代码),直辖市 / 香港 / 澳门 / 台湾只选省级、城市自动等于它自己;
 * 与 AddressPicker 联用时,把所选的市(没有市传省)作为 `region` 交给地址搜索,建议限定在该区域内。
 */

const search = fakeSearch();

function valueText(value: RegionValue | null): string {
  return value ? JSON.stringify(value) : "未选择";
}

/** 所选的区县,没有取市,再没有取省:地址搜索的范围。 */
function scopeOf(value: RegionValue | null) {
  const region = findChinaCounty(value?.[2]) ?? findChinaCity(value?.[1]) ?? findChinaProvince(value?.[0]);
  return region ? { code: region.code, name: region.name } : undefined;
}

function BasicDemo() {
  const [value, setValue] = useState<RegionValue | null>(null);
  return (
    <Demo title="省 → 市" description="选省后城市只列该省的市;换省清掉已选的市;可按名称、简称或代码搜索(试试「内蒙」「南京」)。直辖市、香港、澳门、台湾选省级后城市自动等于它自己并禁用。">
      <div className="ui-stack max-w-md">
        <Field label="所在地区">
          <RegionCascader value={value} onChange={setValue} testId="region-cascader-basic" />
        </Field>
        <span className="text-caption text-ink-faint" data-test-id="region-cascader-value">
          {valueText(value)}{value ? ` · ${chinaRegionPathNames(value).join(" / ")}${isSingleLevelRegion(value[0]) ? "(单级地区)" : ""}` : ""}
        </span>
      </div>
    </Demo>
  );
}

function ScopedAddressDemo() {
  const [region, setRegion] = useState<RegionValue | null>(["320000", "320100"]);
  const [address, setAddress] = useState("");
  return (
    <Demo title="限定地址搜索范围" description="地址选择器的 region 取所选的市(没有市取省),原样交给 search;输入框占位写明范围。下例搜「示例」,换市后建议随之变化。">
      <div className="ui-stack max-w-md">
        <Field label="所在地区">
          <RegionCascader value={region} onChange={(next) => { setRegion(next); setAddress(""); }} nameStyle="short" testId="region-cascader-scoped" />
        </Field>
        <Field label="客户地址">
          <AddressPicker mode="address" value={address} onChange={setAddress} search={search} region={scopeOf(region)} testId="region-cascader-address" />
        </Field>
      </div>
    </Demo>
  );
}

function WaybillDemo() {
  const [value, setValue] = useState<RegionValue | null>(["310000", "310000", "310115"]);
  return (
    <Demo title="三级:省 → 市 → 区县(levels=3)" description="区县选填,数据在单独的模块里,用到时才加载。直辖市的区就是第三级(上海 → 浦东新区);东莞、中山等不设区的市和省直辖县级没有区县可选。">
      <div className="ui-stack max-w-xl">
        <Field label="运单目的地">
          <RegionCascader levels={3} value={value} onChange={setValue} testId="region-cascader-levels3" />
        </Field>
        <span className="text-caption text-ink-faint" data-test-id="region-cascader-levels3-value">
          {valueText(value)}{value ? ` · ${chinaRegionPathNames(value).join(" / ")}` : ""}
        </span>
      </div>
    </Demo>
  );
}

function StatesDemo() {
  return (
    <Demo title="状态">
      <StateGrid columns={2}>
        <Variant label="已选(省 + 市)">
          <RegionCascader value={["320000", "320100"]} testId="region-cascader-filled" />
        </Variant>
        <Variant label="直辖市(城市自动等于省级,禁用)">
          <RegionCascader value={["310000"]} testId="region-cascader-municipality" />
        </Variant>
        <Variant label="省直辖县级(济源市在河南省下)">
          <RegionCascader value={["410000", "419001"]} testId="region-cascader-county-city" />
        </Variant>
        <Variant label="三级:不设区的市(东莞,区县禁用)">
          <RegionCascader levels={3} value={["440000", "441900"]} testId="region-cascader-no-county" />
        </Variant>
        <Variant label="禁用">
          <RegionCascader value={["320000", "320100"]} disabled testId="region-cascader-disabled" />
        </Variant>
        <Variant label="校验错误">
          <Field label="所在地区" error="请选择所在地区">
            <RegionCascader testId="region-cascader-error" />
          </Field>
        </Variant>
        <Variant label="英文">
          <RegionCascader locale="en" testId="region-cascader-en" />
        </Variant>
      </StateGrid>
    </Demo>
  );
}

export default function RegionCascaderPage() {
  return (
    <div data-gallery-page="region-cascader" className="flex flex-col gap-8">
      <BasicDemo />
      <WaybillDemo />
      <ScopedAddressDemo />
      <StatesDemo />
    </div>
  );
}
