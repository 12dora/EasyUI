import { CompactLayoutProvider, SegmentedToggle } from "@easy-enterprise/ui";
import { ClientTable, reorderKeys, type MobileColumn } from "@easy-enterprise/ui/table";
import { useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";
import { TABLE_LABELS } from "./data-table-parts";

/*
 * ClientTable 的行拖拽排序(`sortable`):平铺列表、树形表的同级排序(`constrain`)、停用、紧凑版式的上移 / 下移。
 */

interface Step {
  id: string;
  name: string;
  owner: string;
}

const STEPS: Step[] = [
  { id: "s1", name: "提交申请", owner: "申请人" },
  { id: "s2", name: "部门审批", owner: "部门经理" },
  { id: "s3", name: "财务复核", owner: "财务" },
  { id: "s4", name: "总经理审批", owner: "总经理" },
  { id: "s5", name: "归档", owner: "行政" },
];

const STEP_COLUMNS: MobileColumn<Step>[] = [
  { title: "步骤", dataIndex: "name", key: "name", width: 160 },
  { title: "处理人", dataIndex: "owner", key: "owner", width: 120 },
];

interface Point {
  id: string;
  name: string;
  children?: Point[];
}

const POINTS: Point[] = [
  { id: "p1", name: "会计基础", children: [{ id: "p1-1", name: "会计要素" }, { id: "p1-2", name: "会计等式" }, { id: "p1-3", name: "会计科目" }] },
  { id: "p2", name: "税法", children: [{ id: "p2-1", name: "增值税" }, { id: "p2-2", name: "企业所得税" }] },
  { id: "p3", name: "财务管理" },
];

const POINT_COLUMNS: MobileColumn<Point>[] = [{ title: "知识点", dataIndex: "name", key: "name", width: 200 }];

/** 行 id → 父 id(顶层为 null):`constrain` 只放行兄弟。 */
function parentsOf(points: readonly Point[], parent: string | null = null, map = new Map<string, string | null>()) {
  for (const point of points) {
    map.set(point.id, parent);
    if (point.children) parentsOf(point.children, point.id, map);
  }
  return map;
}

/** 按 `onReorder(fromKey, toKey)` 重排一组行。 */
function reorderRows<R extends { id: string }>(rows: readonly R[], fromKey: string, toKey: string): R[] {
  const byId = new Map(rows.map((row) => [row.id, row]));
  return reorderKeys(rows.map((row) => row.id), fromKey, toKey).map((id) => byId.get(id) as R);
}

/** 在 `parentId` 那一组兄弟里按 `onReorder` 换位。 */
function movePoint(points: Point[], parentId: string | null, fromKey: string, toKey: string, current: string | null = null): Point[] {
  if (current === parentId) return reorderRows(points, fromKey, toKey);
  return points.map((point) => (point.children ? { ...point, children: movePoint(point.children, parentId, fromKey, toKey, point.id) } : point));
}

const MODE_OPTIONS = [
  { value: "on", label: "可排序" },
  { value: "off", label: "停用" },
] as const satisfies ReadonlyArray<{ value: "on" | "off"; label: string }>;

function FlatDemo({ compact }: { compact: boolean }) {
  const [steps, setSteps] = useState(STEPS);
  const [mode, setMode] = useState<"on" | "off">("on");
  const table = (
    <ClientTable<Step>
      testId={compact ? "steps-sortable-cards" : "steps-sortable"}
      rowKey="id"
      columns={STEP_COLUMNS}
      rows={steps}
      labels={TABLE_LABELS}
      pagination={false}
      sortable={{
        disabled: mode === "off",
        onReorder: (fromKey, toKey) => setSteps((rows) => reorderRows(rows, fromKey, toKey)),
      }}
    />
  );
  return (
    <div className="flex flex-col gap-2">
      <SegmentedToggle<"on" | "off">
        value={mode}
        options={MODE_OPTIONS}
        onChange={setMode}
        aria-label="拖拽排序"
        testId={compact ? "steps-sortable-cards-mode" : "steps-sortable-mode"}
      />
      {compact ? <CompactLayoutProvider compact>{table}</CompactLayoutProvider> : table}
    </div>
  );
}

function TreeDemo() {
  const [points, setPoints] = useState(POINTS);
  const parents = parentsOf(points);
  return (
    <ClientTable<Point>
      testId="points-sortable"
      rowKey="id"
      columns={POINT_COLUMNS}
      rows={points}
      labels={TABLE_LABELS}
      pagination={false}
      mobile="table"
      expandable={{ defaultExpandAllRows: true }}
      sortable={{
        constrain: (fromKey, toKey) => parents.get(fromKey) === parents.get(toKey),
        onReorder: (fromKey, toKey) => setPoints((rows) => movePoint(rows, parentsOf(rows).get(fromKey) ?? null, fromKey, toKey)),
      }}
    />
  );
}

export function SortableDemo() {
  return (
    <Demo
      title="拖拽排序"
      description="sortable：拖动行首拖柄，或聚焦拖柄后空格拿起、↑↓ 移动、空格放下、Esc 取消；紧凑版式换成上移 / 下移。树形表用 constrain 限定在同级之间。"
    >
      <StateGrid columns={3}>
        <Variant label="平铺（可停用）">
          <FlatDemo compact={false} />
        </Variant>
        <Variant label="树形 + constrain（同级排序）">
          <TreeDemo />
        </Variant>
        <Variant label="卡片（紧凑版式）">
          <FlatDemo compact />
        </Variant>
      </StateGrid>
    </Demo>
  );
}
