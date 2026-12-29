"use client";

import { Field } from "@easy-enterprise/ui";
import { EntityPicker, FieldSelect } from "@easy-enterprise/ui/antd";
import { useCallback, useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";
import { CUSTOMERS, type Customer } from "./entity-picker-parts";

/*
 * 父字段依赖(`parentValue`)与选择器底部「新建」入口(`createAction`)、只读展示(`readOnly`):
 * 先选区域,客户只列该区域;区域为空禁用;换区域清空客户;区域下只有一个客户时自动选中。
 */

const REGIONS = ["华东", "华南", "西北"].map((region) => ({ value: region, label: region }));

const getLabel = (item: Customer) => item.name;

function ParentCustomer() {
  const [region, setRegion] = useState<string | undefined>(undefined);
  const [customer, setCustomer] = useState<string | null>(null);
  const load = useCallback(async () => CUSTOMERS.filter((item) => item.region === region), [region]);
  return (
    <div className="ui-stack max-w-md">
      <Field label="区域">
        <FieldSelect testId="parent-region" value={region} options={REGIONS} onChange={(next: string | undefined) => setRegion(next)} allowClear />
      </Field>
      <Field label="客户">
        <EntityPicker<Customer>
          testId="parent-customer"
          load={load}
          getLabel={getLabel}
          parentValue={region}
          value={customer}
          onChange={(next) => setCustomer(next)}
          labels={{ placeholder: "搜索客户", parentPlaceholder: "请先选择区域" }}
        />
      </Field>
    </div>
  );
}

const SITES = [
  { value: "s1", label: "上海仓库" },
  { value: "s2", label: "苏州仓库" },
];

function CreateAction() {
  const [site, setSite] = useState<string | undefined>(undefined);
  const [created, setCreated] = useState(0);
  return (
    <div className="ui-stack max-w-md">
      <Field label="收货地点">
        <FieldSelect
          testId="create-site"
          value={site}
          options={SITES}
          onChange={(next: string | undefined) => setSite(next)}
          createAction={{ label: "新建收货地点", onClick: () => setCreated((count) => count + 1) }}
        />
      </Field>
      {created > 0 ? <span className="text-caption text-ink-faint">已新建 {created} 项</span> : null}
    </div>
  );
}

export function ParentScopeDemo() {
  return (
    <Demo title="联动、新建与只读">
      <StateGrid columns={2}>
        <Variant label="父字段联动">
          <ParentCustomer />
        </Variant>
        <Variant label="下拉底部新建">
          <CreateAction />
        </Variant>
        <Variant label="只读">
          <Field label="客户">
            <FieldSelect testId="readonly-customer" value="c-001" options={[{ value: "c-001", label: "星河物流" }]} readOnly />
          </Field>
        </Variant>
      </StateGrid>
    </Demo>
  );
}
