"use client";

import { Field, SegmentedToggle, type SegmentedToggleOption } from "@easy-enterprise/ui";
import { AddressPicker, type GeoPlace, type MapProjection, type PlaceValue } from "@easy-enterprise/ui/antd";
import { useMemo, useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";
import { fakeReverse, fakeSearch, fakeStaticMap, fakeToWgs84 } from "./address-picker-parts";

/*
 * AddressPicker 陈列页:`place`(搜索定位 + 静态地图点选微调,换地图服务 = 换投影)、`address`(填地址文字并回传省市区)、
 * `city`(只建议城市 / 区县),以及未配置、地图加载慢、没有图、已存非 WGS-84 定位、校验错误等状态。
 * 搜索 / 反查 / 静态图都是页面里的假函数;真实宿主把它们换成自己的接口。
 */

const PROJECTIONS: readonly SegmentedToggleOption<MapProjection>[] = [
  { value: "equirectangular", label: "经纬度投影" },
  { value: "web_mercator", label: "墨卡托(带署名)" },
];

const search = fakeSearch();
const unconfigured = fakeSearch({ configured: false });
const EMPTY_PLACE: PlaceValue | null = null;

function PlaceDemo() {
  const [projection, setProjection] = useState<MapProjection>("equirectangular");
  const [value, setValue] = useState<PlaceValue | null>(EMPTY_PLACE);
  const staticMap = useMemo(() => fakeStaticMap({ projection, attribution: projection === "web_mercator" ? "© OpenStreetMap" : undefined }), [projection]);
  return (
    <Demo title="地点选择" description="搜「文三路」或点地图微调，可获取当前位置。">
      <div className="ui-stack max-w-md">
        <SegmentedToggle value={projection} options={PROJECTIONS} onChange={setProjection} aria-label="地图服务投影" testId="address-picker-projection" />
        <Field label="办公地点">
          <AddressPicker mode="place" value={value} onChange={setValue} search={search} reverse={fakeReverse} staticMap={staticMap} toWgs84={fakeToWgs84} testId="address-picker-place" />
        </Field>
      </div>
    </Demo>
  );
}

function AddressDemo() {
  const [value, setValue] = useState("");
  const [picked, setPicked] = useState<GeoPlace | null>(null);
  return (
    <Demo title="门牌地址" description="选建议填入地址并回传省市区，支持手填。">
      <div className="ui-stack max-w-md">
        <Field label="客户地址">
          <AddressPicker mode="address" value={value} onChange={setValue} onPick={setPicked} search={search} reverse={fakeReverse} testId="address-picker-address" />
        </Field>
        {picked ? (
          <span className="text-caption text-ink-faint" data-test-id="address-picker-address-region">
            {`${picked.province ?? "—"} / ${picked.city ?? "—"} / ${picked.county ?? "—"}`}
          </span>
        ) : null}
      </div>
    </Demo>
  );
}

function CityDemo() {
  const [value, setValue] = useState("");
  return (
    <Demo title="城市选择">
      <div className="ui-stack max-w-md">
        <Field label="目的城市">
          <AddressPicker mode="city" value={value} onChange={setValue} search={search} cityTexts={(place) => [(place.city ?? place.province ?? "").replace(/市$/, "")]} testId="address-picker-city" />
        </Field>
      </div>
    </Demo>
  );
}

const STORED_GCJ: PlaceValue = { address: "示例总部", lat: 39.9164, lng: 116.4102, coord_system: "gcj02" };

function StatesDemo() {
  const [slow, setSlow] = useState<PlaceValue | null>({ address: "示例科技园", lat: 30.277861, lng: 120.130652, coord_system: "wgs84" });
  const slowMap = useMemo(() => fakeStaticMap({ projection: "equirectangular", delayMs: 4000 }), []);
  const noImage = useMemo(() => fakeStaticMap({ projection: "equirectangular", empty: true }), []);
  const normal = useMemo(() => fakeStaticMap({ projection: "equirectangular" }), []);
  return (
    <Demo title="状态">
      <StateGrid columns={2}>
        <Variant label="未配置服务">
          <AddressPicker mode="address" search={unconfigured} testId="address-picker-unconfigured" />
        </Variant>
        <Variant label="地图加载中">
          <AddressPicker mode="place" value={slow} onChange={setSlow} search={search} staticMap={slowMap} testId="address-picker-slow" />
        </Variant>
        <Variant label="无地图图片">
          <AddressPicker mode="place" value={slow} onChange={setSlow} search={search} staticMap={noImage} testId="address-picker-no-image" />
        </Variant>
        <Variant label="坐标转换">
          <AddressPicker mode="place" value={STORED_GCJ} onChange={() => undefined} search={search} staticMap={normal} toWgs84={fakeToWgs84} testId="address-picker-gcj" />
        </Variant>
        <Variant label="校验错误">
          <Field label="办公地点" error="请选择办公地点">
            <AddressPicker mode="place" value={EMPTY_PLACE} search={search} testId="address-picker-error" />
          </Field>
        </Variant>
        <Variant label="英文">
          <AddressPicker mode="place" value={EMPTY_PLACE} search={search} locale="en" testId="address-picker-en" />
        </Variant>
      </StateGrid>
    </Demo>
  );
}

export default function AddressPickerPage() {
  return (
    <div data-gallery-page="address-picker" className="flex flex-col gap-8">
      <PlaceDemo />
      <AddressDemo />
      <CityDemo />
      <StatesDemo />
    </div>
  );
}
