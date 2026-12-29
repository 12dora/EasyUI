import type { ReactNode } from "react";

import type { IconGlyph } from "../icons/glyphs";
import type { UiLocale } from "../label-locale";
import type { ActionMenuItem } from "../primitives/action-menu";
import type { FlowTreeLabels } from "./flow-tree-labels";

/** 流程树中的单个步骤;带 `branches` 时渲染为分叉标签及其下方并排分支,无步骤卡片。 */
export interface FlowTreeStep {
  id: string;
  /** 纯文本名称,用于无障碍名称;分叉节点同时作为分叉标签的可见文字(如「条件分支」)。 */
  label: string;
  /** 固定节点不可删除。 */
  pinned?: boolean;
  /** 终结节点:无出线,其后不可再插入步骤。 */
  terminal?: boolean;
  /** 存在即视为分叉节点。 */
  branches?: readonly FlowTreeBranch[];
  /** 仅用于分叉:分支按从左到右的顺位依次判定;非固定分支表头显示 1、2、… 顺位号。 */
  ordered?: boolean;
  /** 卡片标题左侧的装饰性图标:图标包的字形名,由画布统一尺寸与颜色。 */
  icon?: IconGlyph;
  /** 卡片标题右侧的简短类型说明。 */
  typeLabel?: string;
}

/** 分叉下的一条分支。 */
export interface FlowTreeBranch {
  id: string;
  label: string;
  /** 固定分支不可移动、不可删除;相邻分支也不能跨过它。 */
  pinned?: boolean;
  steps: readonly FlowTreeStep[];
}

/** 新步骤的插入位置:`branchId` 为 `null` 表示主干序列,否则为对应分支内的第 `index` 位。 */
export interface FlowTreeSlot {
  branchId: string | null;
  index: number;
}

/** 节点或分支上的校验问题(错误或警告)。 */
export interface FlowTreeIssue {
  tone: "error" | "warning";
  message: string;
}

/** 传给 `renderStep` / `renderBranch` 的只读展示态。 */
export interface FlowTreeItemState {
  selected: boolean;
  dimmed: boolean;
  highlighted: boolean;
  issue: FlowTreeIssue | null;
  /** 画布当前不可编辑时为 `true`(只读、紧凑版式或高亮模式)。 */
  readOnly: boolean;
}

export interface FlowTreeCanvasProps {
  steps: readonly FlowTreeStep[];
  "aria-label": string;
  /**
   * 渲染步骤卡片正文(位于标题区下方)。按契约内容必须是非交互元素(不得放置按钮、链接、输入框等),
   * 选择、聚焦与编辑操作统一由画布外框承担;不传或返回空内容时卡片仅显示标题区。
   */
  renderStep?: (step: FlowTreeStep, state: FlowTreeItemState) => ReactNode;
  /**
   * 渲染分支表头内容;不传时显示 `branch.label`。
   * 按契约内容必须是非交互元素(不得放置按钮、链接、输入框等)。
   */
  renderBranch?: (branch: FlowTreeBranch, state: FlowTreeItemState) => ReactNode;
  /** 流程终点标记文案(如「结束」),显示在主干末步之后与每个终结卡片下方;缺省时不绘制。 */
  endLabel?: string;
  selectedId?: string | null;
  onSelect?: (id: string | null) => void;
  /** 按步骤 / 分叉 / 分支 id 索引的校验问题。 */
  issues?: Readonly<Record<string, FlowTreeIssue>>;
  /**
   * 处于高亮路径上的步骤与分支 id(分叉随其分支自动高亮);`null` 或未传表示非高亮模式。
   * 非 `null` 时隐藏全部编辑控件(与只读一致,`FlowTreeItemState.readOnly` 为 `true`)。
   */
  highlightedIds?: ReadonlySet<string> | null;
  readOnly?: boolean;
  /** 返回该插入位「⊕」菜单的动作列表;返回空列表时隐藏该「⊕」。缺失回调时隐藏全部「⊕」。 */
  insertItems?: (slot: FlowTreeSlot) => readonly ActionMenuItem[];
  onAddBranch?: (forkId: string) => void;
  onMoveBranch?: (branchId: string, delta: -1 | 1) => void;
  /** 删除步骤、整组分叉或单条分支;由宿主负责确认或撤销。 */
  onRemove?: (id: string) => void;
  /** 卡片与分支表头的固定宽度(px),默认 220。 */
  stepWidth?: number;
  labels?: Partial<FlowTreeLabels>;
  locale?: UiLocale;
  className?: string;
  testId?: string;
}
