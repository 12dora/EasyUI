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
      <Demo title="基础增删" description="支持增删行与数量上下限控制。" testId="repeatable-rows-wide">
        <Card>
          <ConditionRows testId="repeatable-rows-demo" min={1} max={5} />
        </Card>
      </Demo>
      <Demo title="列标签模式" testId="repeatable-rows-labels">
        <div className="flex flex-col gap-4">
          {(
            [
              { mode: "always", label: "每行显示" },
              { mode: "first", label: "首行表头" },
              { mode: "narrow", label: "仅窄屏显示" },
            ] as const
          ).map(({ mode, label }) => (
            <Card key={mode}>
              <div className="mb-2 text-caption text-ink-faint">{label}</div>
              <ConditionRows testId={`repeatable-rows-labels-${mode}`} labelMode={mode} />
            </Card>
          ))}
        </div>
      </Demo>
      <Demo title="卡片排版" testId="repeatable-rows-cards">
        <div className="max-w-[24rem]">
          <ConditionRows testId="repeatable-rows-cards-demo" layout="cards" labelMode="always" min={1} />
        </div>
      </Demo>
      <Demo title="只读状态" testId="repeatable-rows-locked">
        <LockedRows />
      </Demo>
      <Demo title="关闭退场动效" testId="repeatable-rows-motion">
        <Card>
          <ConditionRows testId="repeatable-rows-motion-demo" rowMotion={{ exit: false }} />
        </Card>
      </Demo>
      <Demo title="换行宽度" description="面板变窄时可选择单行或折行。" testId="repeatable-rows-inspector">
        <div className="flex flex-wrap gap-4">
          {(
            [
              { wrapAt: "never", label: "不换行" },
              { wrapAt: "xs", label: "极窄换行" },
            ] as const
          ).map(({ wrapAt, label }) => (
            <div key={wrapAt} className="w-[20rem]">
              <Card>
                <div className="mb-2 text-caption text-ink-faint">{label}</div>
                <OptionRows testId={`repeatable-rows-inspector-${wrapAt}`} wrapAt={wrapAt} />
              </Card>
            </div>
          ))}
        </div>
      </Demo>
      <Demo title="最小行宽" description="宽度不足时自动改为单列。" testId="repeatable-rows-min-width">
        <div className="flex flex-wrap gap-4">
          {(
            [
              { width: "20rem", label: "较窄容器" },
              { width: "24rem", label: "较宽容器" },
            ] as const
          ).map(({ width, label }) => (
            <div key={width} style={{ width }}>
              <Card>
                <div className="mb-2 text-caption text-ink-faint">{label}</div>
                <OptionRows testId={`repeatable-rows-min-width-${width}`} wrapAt="never" columns="minmax(120px,2fr) minmax(160px,3fr)" minRowWidth={280} />
              </Card>
            </div>
          ))}
        </div>
      </Demo>
      <Demo title="窄容器自适应" testId="repeatable-rows-narrow">
        <div className="max-w-[24rem]">
          <Card>
            <ConditionRows testId="repeatable-rows-narrow-demo" />
          </Card>
        </div>
      </Demo>
    </div>
  );
}
