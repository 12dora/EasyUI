import { MotionPolicy, SegmentedToggle } from "@easy-enterprise/ui";
import { SortableList, SortableScope, SortHandle, SortMoveButtons, SORT_HANDLE_CLASS, reorderKeys, useSortableRow } from "@easy-enterprise/ui/sortable";
import { Icon } from "@easy-enterprise/ui/icons";
import { useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";

/*
 * SortableList / useSortableRow:纵向拖动排序(与表格 `sortable` 同一套拖柄、键盘、读屏播报)。
 */

interface Field {
  id: string;
  name: string;
  hint: string;
}

const FIELDS: Field[] = [
  { id: "f1", name: "名称", hint: "必填" },
  { id: "f2", name: "负责人", hint: "成员" },
  { id: "f3", name: "截止日期", hint: "日期" },
  { id: "f4", name: "备注", hint: "多行文本" },
];

function reorderById<R extends { id: string }>(rows: readonly R[], fromKey: string, toKey: string): R[] {
  const byId = new Map(rows.map((row) => [row.id, row]));
  return reorderKeys(rows.map((row) => row.id), fromKey, toKey).map((id) => byId.get(id) as R);
}

function FieldText({ field }: { field: Field }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="truncate">{field.name}</span>
      <span className="text-caption text-ink-faint">{field.hint}</span>
    </div>
  );
}

const MODE_OPTIONS = [
  { value: "on", label: "可排序" },
  { value: "off", label: "保存中" },
] as const satisfies ReadonlyArray<{ value: "on" | "off"; label: string }>;

function ListDemo({ testId, compact = false }: { testId: string; compact?: boolean }) {
  const [fields, setFields] = useState(FIELDS);
  const [mode, setMode] = useState<"on" | "off">("on");
  return (
    <div className="flex flex-col gap-2">
      <SegmentedToggle<"on" | "off"> value={mode} options={MODE_OPTIONS} onChange={setMode} aria-label="排序状态" testId={`${testId}-mode`} />
      <SortableList<Field>
        testId={testId}
        aria-label="字段顺序"
        items={fields}
        itemKey={(field) => field.id}
        compact={compact}
        disabled={mode === "off"}
        disabledReason="保存中，稍后再排序"
        onReorder={(fromKey, toKey) => setFields((rows) => reorderById(rows, fromKey, toKey))}
        renderItem={(field) => <FieldText field={field} />}
      />
    </div>
  );
}

function CustomRow({ field }: { field: Field }) {
  const row = useSortableRow(field.id);
  return (
    <div {...row.rowProps} className="flex items-center gap-2 border-b border-hairline py-2 text-body">
      <button type="button" className={SORT_HANDLE_CLASS} {...row.handleProps}>
        <Icon glyph="gripVertical" size={14} />
      </button>
      <span className="min-w-0 flex-1 truncate">{field.name}</span>
      <SortMoveButtons rowKey={field.id} />
    </div>
  );
}

function CustomDemo() {
  const [fields, setFields] = useState(FIELDS);
  return (
    <SortableScope testId="sortable-custom" onReorder={(fromKey, toKey) => setFields((rows) => reorderById(rows, fromKey, toKey))}>
      <div className="flex flex-col">
        {fields.map((field) => (
          <CustomRow key={field.id} field={field} />
        ))}
      </div>
    </SortableScope>
  );
}

function HandleDemo() {
  const [fields, setFields] = useState(FIELDS.slice(0, 3));
  return (
    <SortableScope testId="sortable-handle" onReorder={(fromKey, toKey) => setFields((rows) => reorderById(rows, fromKey, toKey))}>
      <ol className="flex flex-col gap-1">
        {fields.map((field) => (
          <HandleRow key={field.id} field={field} />
        ))}
      </ol>
    </SortableScope>
  );
}

function HandleRow({ field }: { field: Field }) {
  const { rowProps } = useSortableRow(field.id);
  return (
    <li {...rowProps} className="flex items-center gap-2 text-body">
      <SortHandle rowKey={field.id} />
      {field.name}
    </li>
  );
}

export default function SortableListPage() {
  return (
    <div className="flex flex-col gap-8">
      <Demo
        title="纵向排序列表"
        description="SortableList：拖动拖柄，或聚焦拖柄后空格拿起、↑↓ 移动、空格放下、Esc 取消；紧凑版式换成上移 / 下移。动效全开时其余项让位，减弱动效只画插入线。"
      >
        <StateGrid columns={3}>
          <Variant label="默认（可停用）">
            <ListDemo testId="sortable-list" />
          </Variant>
          <Variant label="减弱动效（不位移）">
            <MotionPolicy level="subtle" mirrorToDocument={false}>
              <ListDemo testId="sortable-list-subtle" />
            </MotionPolicy>
          </Variant>
          <Variant label="紧凑版式">
            <ListDemo testId="sortable-list-compact" compact />
          </Variant>
        </StateGrid>
      </Demo>
      <Demo title="自绘行" description="useSortableRow：行元素铺 rowProps、拖柄元素铺 handleProps，放在 SortableScope 内；SortHandle / SortMoveButtons 可直接复用。">
        <StateGrid columns={2}>
          <Variant label="自绘行 + 上移下移">
            <CustomDemo />
          </Variant>
          <Variant label="SortHandle">
            <HandleDemo />
          </Variant>
        </StateGrid>
      </Demo>
    </div>
  );
}
