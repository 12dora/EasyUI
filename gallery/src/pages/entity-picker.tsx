"use client";

import { Field, HighlightText, SearchInput, Switch } from "@easy-enterprise/ui";
import { EntityPicker, type EntityPickerLabels, type EntityPickerOptionContext } from "@easy-enterprise/ui/antd";
import { rankChineseHits } from "@easy-enterprise/ui/search";
import { useMemo, useRef, useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";
import { ParentScopeDemo } from "./entity-picker-parent-demo";
import { PersonPickerDemo } from "./entity-picker-people-demo";
import { CUSTOMERS, createCustomerLoad, customerSubject, type Customer } from "./entity-picker-parts";

/*
 * EntityPicker 陈列页:远程搜索(防抖 + 中止旧请求)、拼音 / 首字母 / 简称检索、
 * 简称命中优先排序、多选上限、最近使用、加载失败与禁用、查无记录、自由文本、下拉底部「新建」入口、关键词高亮(含拼音 / 首字母命中)。
 */

const LABELS: EntityPickerLabels = {
  placeholder: "搜索客户名称、简称、拼音或编码",
  loading: "加载中",
  empty: "无匹配客户",
  failed: "加载失败,请稍后重试",
  unknown: "已删除或无权限",
  recent: "最近使用",
};

// 选项对象必须稳定:放在模块作用域,避免每次渲染重读本地存储。
const RECENT = { storageKey: "gallery.entity-recent", max: 5 } as const;

const getLabel = (item: Customer) => item.name;

function renderOption(item: Customer, { query }: EntityPickerOptionContext) {
  return (
    <span className="flex min-w-0 items-center justify-between gap-3">
      <HighlightText className="min-w-0 truncate" text={item.name} query={query} subject={customerSubject(item)} />
      <span className="shrink-0 text-caption text-ink-faint">
        <HighlightText text={item.code} query={query} /> · {item.region}
      </span>
    </span>
  );
}

function useCustomerLoad() {
  const failing = useRef(false);
  const [failed, setFailed] = useState(false);
  const load = useMemo(() => createCustomerLoad(() => failing.current), []);
  const toggle = (next: boolean) => {
    failing.current = next;
    setFailed(next);
  };
  return { load, failed, toggle };
}

function selectedText(items: readonly Customer[]): string {
  return items.length ? items.map((item) => `${item.name}(${item.code})`).join("、") : "未选择";
}

function SingleDemo() {
  const { load, failed, toggle } = useCustomerLoad();
  const [value, setValue] = useState<string | null>(null);
  const [items, setItems] = useState<Customer[]>([]);
  return (
    <Demo title="单选" description="200ms 内存加载;试试「东精」(简称命中优先)、「xhwl」「yuanhang」「KH1012」。">
      <div className="ui-stack max-w-md">
        <Field label="客户">
          <EntityPicker<Customer>
            testId="customer-picker"
            load={load}
            getLabel={getLabel}
            getSubject={customerSubject}
            renderOption={renderOption}
            value={value}
            onChange={(next, picked) => {
              setValue(next);
              setItems(picked);
            }}
            recent={RECENT}
            labels={LABELS}
          />
        </Field>
        <span className="text-caption text-ink-faint">已选:{selectedText(items)}</span>
        <Switch label="模拟加载失败" checked={failed} onChange={toggle} />
      </div>
    </Demo>
  );
}

function MultipleDemo() {
  const { load } = useCustomerLoad();
  const [value, setValue] = useState<string[]>([]);
  return (
    <Demo title="多选" description="最多选 3 家;选中后下拉保持打开,关键字清空。">
      <div className="ui-stack max-w-md">
        <Field label="协同客户">
          <EntityPicker<Customer>
            multiple
            maxCount={3}
            load={load}
            getLabel={getLabel}
            getSubject={customerSubject}
            value={value}
            onChange={(next) => setValue(next)}
            recent={RECENT}
            labels={LABELS}
          />
        </Field>
        <span className="text-caption text-ink-faint">已选 {value.length} / 3</span>
      </div>
    </Demo>
  );
}

function CreateActionDemo() {
  const { load } = useCustomerLoad();
  const [value, setValue] = useState<string | null>(null);
  const [created, setCreated] = useState(0);
  return (
    <Demo title="新建入口" description="createAction:下拉底部钉「新建客户」,点击关下拉并回调,不选中任何选项;搜不到时与空态同屏。">
      <div className="ui-stack max-w-md">
        <Field label="客户">
          <EntityPicker<Customer>
            testId="customer-create-picker"
            load={load}
            getLabel={getLabel}
            getSubject={customerSubject}
            value={value}
            onChange={(next) => setValue(next)}
            createAction={{ label: "新建客户", onClick: () => setCreated((count) => count + 1) }}
            labels={LABELS}
          />
        </Field>
        <span className="text-caption text-ink-faint">已点击「新建客户」{created} 次</span>
      </div>
    </Demo>
  );
}

const PRESET = CUSTOMERS[8];

function FreeTextPicker() {
  const { load } = useCustomerLoad();
  const [value, setValue] = useState<string | null>(null);
  return <EntityPicker<Customer> load={load} getLabel={getLabel} value={value} onChange={(next) => setValue(next)} allowText labels={LABELS} />;
}

function StatesDemo() {
  const { load } = useCustomerLoad();
  return (
    <Demo title="状态">
      <StateGrid columns={2}>
        <Variant label="禁用(带既有值)">
          <EntityPicker<Customer>
            load={load}
            getLabel={getLabel}
            value={PRESET?.id ?? null}
            selectedItems={PRESET ? [PRESET] : []}
            onChange={() => undefined}
            disabled
            labels={LABELS}
          />
        </Variant>
        <Variant label="校验错误">
          <EntityPicker<Customer> load={load} getLabel={getLabel} value={null} onChange={() => undefined} error="请选择客户" labels={LABELS} />
        </Variant>
        <Variant label="查无记录(不显示 id)">
          <EntityPicker<Customer> load={load} getLabel={getLabel} value="unresolved-id" onChange={() => undefined} labels={LABELS} />
        </Variant>
        <Variant label="允许自由文本">
          <FreeTextPicker />
        </Variant>
      </StateGrid>
    </Demo>
  );
}

/** 搜索结果列表:SearchInput + rankChineseHits + HighlightText,拼音 / 首字母命中也标到字上。 */
function HighlightDemo() {
  const [keyword, setKeyword] = useState("hd");
  const hits = keyword.trim() ? rankChineseHits(keyword, CUSTOMERS, customerSubject).slice(0, 6) : [];
  return (
    <Demo title="关键词高亮" description="HighlightText:试试「hd」(首字母)、「jingmi」(全拼)、「ＫＨ10」(全角编码)、「东精」(简称)。">
      <div className="ui-stack max-w-md">
        <SearchInput value={keyword} onChange={setKeyword} placeholder="名称、拼音、首字母或编码" testId="highlight-search" />
        <ul data-test-id="highlight-results" className="flex flex-col gap-1 text-body">
          {hits.map((item) => (
            <li key={item.id} className="flex justify-between gap-3">
              <HighlightText text={item.name} query={keyword} subject={customerSubject(item)} testId={`highlight-${item.id}`} />
              <HighlightText className="text-caption text-ink-faint" text={item.code} query={keyword} />
            </li>
          ))}
        </ul>
      </div>
    </Demo>
  );
}

export default function EntityPickerPage() {
  return (
    <div data-gallery-page="entity-picker" className="flex flex-col gap-8">
      <SingleDemo />
      <MultipleDemo />
      <CreateActionDemo />
      <StatesDemo />
      <ParentScopeDemo />
      <PersonPickerDemo />
      <HighlightDemo />
    </div>
  );
}
