"use client";

import { useState } from "react";
import {
  Card,
  Input,
  RepeatableRows,
  Select,
  Switch,
  type RepeatableRowRender,
  type RepeatableRowsLabelMode,
  type RepeatableRowsLayout,
  type RepeatableRowsMotion,
  type RepeatableRowsWrap,
} from "@easy-enterprise/ui";

import { Demo } from "../demo";

/* RepeatableRows 陈列页:可增删的条件行。宽卡片里一行排开,窄卡片里字段叠成单列;删除收起、新行入场。 */

interface Condition {
  id: string;
  field: string;
  operator: string;
  value: string;
}

let nextId = 3;
const createCondition = (): Condition => ({ id: `c${nextId++}`, field: "name", operator: "contains", value: "" });

const INITIAL: Condition[] = [
  { id: "c1", field: "name", operator: "contains", value: "螺栓" },
  { id: "c2", field: "owner", operator: "equals", value: "王小明" },
];

const FIELDS = [
  { value: "name", label: "名称" },
  { value: "owner", label: "负责人" },
  { value: "region", label: "区域" },
];
const OPERATORS = [
  { value: "contains", label: "包含" },
  { value: "equals", label: "等于" },
  { value: "excludes", label: "不包含" },
];

const COLUMN_LABELS = ["字段", "条件", "值"];

interface ConditionRowsProps {
  testId: string;
  max?: number;
  min?: number;
  layout?: RepeatableRowsLayout;
  /** 给了就加列标签(按此模式显示)。 */
  labelMode?: RepeatableRowsLabelMode;
  disabled?: boolean;
  rowMotion?: RepeatableRowsMotion;
}

function ConditionRows({ testId, max, min, layout, labelMode, disabled, rowMotion }: ConditionRowsProps) {
  const [items, setItems] = useState(INITIAL);
  const patch = (id: string, next: Partial<Condition>) => setItems((rows) => rows.map((row) => (row.id === id ? { ...row, ...next } : row)));
  return (
    <RepeatableRows
      items={items}
      getKey={(item) => item.id}
      onChange={setItems}
      createItem={createCondition}
      max={max}
      min={min}
      layout={layout}
      columnLabels={labelMode ? COLUMN_LABELS : undefined}
      labelMode={labelMode}
      disabled={disabled}
      rowMotion={rowMotion}
      columns="8rem 7rem minmax(0,1fr)"
      testId={testId}
      renderRow={(row) => <ConditionFields row={row} patch={patch} labeled={Boolean(labelMode)} />}
    />
  );
}

/** 有列标签时控件用 aria-labelledby 取标签当名称,没有时用自己的 aria-label。 */
function ConditionFields({ row, patch, labeled }: { row: RepeatableRowRender<Condition>; patch: (id: string, next: Partial<Condition>) => void; labeled: boolean }) {
  const { item, testId: rowTestId, disabled } = row;
  const name = (column: number) => (labeled ? { "aria-labelledby": row.columnLabelId?.(column) } : { "aria-label": COLUMN_LABELS[column] });
  return (
    <>
      <Select {...name(0)} disabled={disabled} value={item.field} onChange={(event) => patch(item.id, { field: event.target.value })} testId={`${rowTestId}-field`}>
        {FIELDS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </Select>
      <Select {...name(1)} disabled={disabled} value={item.operator} onChange={(event) => patch(item.id, { operator: event.target.value })} testId={`${rowTestId}-operator`}>
        {OPERATORS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </Select>
      <Input {...name(2)} disabled={disabled} placeholder="输入值" value={item.value} onChange={(event) => patch(item.id, { value: event.target.value })} testId={`${rowTestId}-value`} />
    </>
  );
}

/** 只读开关:详情 / 预览 / 保存中时不渲染添加与删除,行内控件经 row.disabled 一起禁用;卡片排版只剩「第 N 行」。 */
function LockedRows() {
  const [locked, setLocked] = useState(true);
  return (
    <Card>
      <div className="mb-2">
        <Switch checked={locked} onChange={setLocked} label="只读" testId="repeatable-rows-locked-switch" />
      </div>
      <div className="flex flex-col gap-4">
        <ConditionRows testId="repeatable-rows-locked-demo" min={1} max={5} disabled={locked} />
        <div className="max-w-[24rem]">
          <ConditionRows testId="repeatable-rows-locked-cards" layout="cards" labelMode="always" min={1} disabled={locked} />
        </div>
      </div>
    </Card>
  );
}

interface OptionPair {
  id: string;
  value: string;
  label: string;
}

let nextOption = 3;
const OPTION_LABELS = ["值", "显示名"];

/** 检查器里的选项编辑:两个短字段,窄面板里也排一行(wrapAt="never" / "xs")。 */
function OptionRows({ testId, wrapAt, columns = "minmax(0,2fr) minmax(0,3fr)", minRowWidth }: { testId: string; wrapAt: RepeatableRowsWrap; columns?: string; minRowWidth?: number }) {
  const [items, setItems] = useState<OptionPair[]>([
    { id: "o1", value: "1", label: "选项 1" },
    { id: "o2", value: "2", label: "选项 2" },
  ]);
  const patch = (id: string, next: Partial<OptionPair>) => setItems((rows) => rows.map((row) => (row.id === id ? { ...row, ...next } : row)));
  return (
    <RepeatableRows
      items={items}
      getKey={(item) => item.id}
      onChange={setItems}
      createItem={() => ({ id: `o${nextOption}`, value: String(nextOption), label: `选项 ${nextOption++}` })}
      columns={columns}
      wrapAt={wrapAt}
      minRowWidth={minRowWidth}
      columnLabels={OPTION_LABELS}
      labelMode="first"
      testId={testId}
      renderRow={(row) => (
        <>
          <Input aria-labelledby={row.columnLabelId?.(0)} value={row.item.value} onChange={(event) => patch(row.item.id, { value: event.target.value })} testId={`${row.testId}-value`} />
          <Input aria-labelledby={row.columnLabelId?.(1)} value={row.item.label} onChange={(event) => patch(row.item.id, { label: event.target.value })} testId={`${row.testId}-label`} />
        </>
      )}
    />
  );
}

export default function RepeatableRowsPage() {
  return (
    <div data-gallery-page="repeatable-rows" className="flex flex-col gap-8">
      <Demo title="筛选条件" description="1 至 5 行；删除后焦点落到下一行;只剩 1 行时不显示删除钮(留同宽空位)。" testId="repeatable-rows-wide">
        <Card>
          <ConditionRows testId="repeatable-rows-demo" min={1} max={5} />
        </Card>
      </Demo>
      <Demo title="列标签" description="labelMode:always 每行显示;first 首行当表头、叠成单列时逐行显示;narrow 只在叠成单列时显示、宽时只给读屏。" testId="repeatable-rows-labels">
        <div className="flex flex-col gap-4">
          {(["always", "first", "narrow"] as const).map((mode) => (
            <Card key={mode}>
              <div className="mb-2 text-caption text-ink-faint">{mode}</div>
              <ConditionRows testId={`repeatable-rows-labels-${mode}`} labelMode={mode} />
            </Card>
          ))}
        </div>
      </Demo>
      <Demo title="卡片排版" description="layout=cards:每行一张卡片,标题行放行号与删除钮;适合字段多或手机宽度。" testId="repeatable-rows-cards">
        <div className="max-w-[24rem]">
          <ConditionRows testId="repeatable-rows-cards-demo" layout="cards" labelMode="always" min={1} />
        </div>
      </Demo>
      <Demo title="只读" description="disabled:不渲染添加钮与删除钮(也不留空位),行内控件经 row.disabled 禁用;卡片排版只剩「第 N 行」标题与字段。" testId="repeatable-rows-locked">
        <LockedRows />
      </Demo>
      <Demo title="只关退场" description="rowMotion={{ exit: false }}:删除立即移除,新行仍播入场。" testId="repeatable-rows-motion">
        <Card>
          <ConditionRows testId="repeatable-rows-motion-demo" rowMotion={{ exit: false }} />
        </Card>
      </Demo>
      <Demo title="检查器宽度" description="wrapAt「never」任何宽度都排一行;wrapAt「xs」窄于 20rem 才叠成单列。容器 20rem(检查器 320px)。" testId="repeatable-rows-inspector">
        <div className="flex flex-wrap gap-4">
          {(["never", "xs"] as const).map((wrapAt) => (
            <div key={wrapAt} className="w-[20rem]">
              <Card>
                <div className="mb-2 text-caption text-ink-faint">{wrapAt}</div>
                <OptionRows testId={`repeatable-rows-inspector-${wrapAt}`} wrapAt={wrapAt} />
              </Card>
            </div>
          ))}
        </div>
      </Demo>
      <Demo
        title="最小行宽"
        description="minRowWidth:列有下限(120px + 160px = 280px)时,字段区窄于它 + 列间距(12px)就叠成单列,不论 wrapAt 档(这里 never);列间距与行尾删除位由组件自己扣。左 20rem 叠放,右 24rem 一排。"
        testId="repeatable-rows-min-width"
      >
        <div className="flex flex-wrap gap-4">
          {(["20rem", "24rem"] as const).map((width) => (
            <div key={width} style={{ width }}>
              <Card>
                <div className="mb-2 text-caption text-ink-faint">{width}</div>
                <OptionRows testId={`repeatable-rows-min-width-${width}`} wrapAt="never" columns="minmax(120px,2fr) minmax(160px,3fr)" minRowWidth={280} />
              </Card>
            </div>
          ))}
        </div>
      </Demo>
      <Demo title="窄容器" description="按组件自身宽度换行：窄于 44rem 时字段叠成单列。" testId="repeatable-rows-narrow">
        <div className="max-w-[24rem]">
          <Card>
            <ConditionRows testId="repeatable-rows-narrow-demo" />
          </Card>
        </div>
      </Demo>
    </div>
  );
}
