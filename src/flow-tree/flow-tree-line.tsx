"use client";

/**
 * 流程树连线、横轨、终点标记与「⊕」插入槽。
 * 常规连线 1px `bg-hairline-strong`,高亮路径 2px `bg-action`。
 */
import { Icon } from "../icons/icon";
import { useGuardDecider } from "../permission/permission";
import { ActionMenu, hasMenuItems, type ActionMenuItem, type ActionMenuTriggerArgs } from "../primitives/action-menu";
import { flowTreeTestId, useFlowTreeView } from "./flow-tree-context";
import { EMPTY_CANVAS_OWNER_ID } from "./flow-tree-focus";
import type { FlowTreeRail } from "./flow-tree-model";
import type { FlowTreeSlot } from "./flow-tree-types";

const INSERT_BUTTON_BASE =
  "easy-hit relative inline-flex size-5 shrink-0 items-center justify-center rounded-full border bg-paper transition-[color,border-color,background-color,opacity] duration-[var(--duration-fast)] ease-[var(--ease-out-paper)] before:absolute before:-inset-1 before:content-['']";
const INSERT_BUTTON_IDLE =
  "border-hairline text-ink-faint hover:border-amber hover:text-amber focus:border-amber focus:text-amber";
const INSERT_BUTTON_OPEN = "border-amber text-amber";
/** 正聚焦的那一个保持可见,否则浏览器会把焦点丢到页面上;移开后即隐藏。 */
const INSERT_BUTTON_HIDDEN = "invisible pointer-events-none focus:visible";

/** 纵线片段;`grow` 用于较短分支自动拉伸直达汇合轨。 */
export function FlowTreeVerticalLine({
  highlighted,
  grow,
  short,
  hidden,
}: {
  highlighted: boolean;
  grow?: boolean;
  short?: boolean;
  hidden?: boolean;
}) {
  const thickness = highlighted ? "w-0.5 bg-action" : "w-px bg-hairline-strong";
  const height = grow ? "min-h-4 flex-1" : short ? "h-3" : "h-5";
  return (
    <span
      aria-hidden="true"
      data-highlighted={highlighted ? "true" : undefined}
      className={`block shrink-0 ${thickness} ${height} ${hidden ? "invisible" : ""}`.trim()}
    />
  );
}

/** 流程终点标记:细框胶囊内的小号中性文字,不可聚焦、非树条目,随进线同步高亮,不在高亮路径上时一并变淡。 */
export function FlowTreeEndMark({ label, highlighted }: { label: string; highlighted: boolean }) {
  const ctx = useFlowTreeView();
  const tone = highlighted ? "border-action text-action font-medium" : "border-hairline-strong text-ink-soft";
  const dimmed = ctx.highlightedIds !== null && !highlighted;
  return (
    <div
      data-part="flow-tree-end"
      data-highlighted={highlighted ? "true" : undefined}
      className={`inline-flex shrink-0 items-center rounded-full border bg-paper px-3 py-0.5 text-caption ${tone} ${dimmed ? "opacity-45" : ""}`.trim()}
    >
      {label}
    </div>
  );
}

/** 分叉轨或汇合轨:显式像素位置与宽度,高亮段以 2px `bg-action` 覆盖。 */
export function FlowTreeRailBar({
  rail,
  width,
  part,
}: {
  rail: FlowTreeRail;
  width: number;
  part: "flow-tree-split-rail" | "flow-tree-join-rail";
}) {
  return (
    <div className="relative h-px shrink-0" style={{ width }} aria-hidden="true">
      <div
        data-part={part}
        className="absolute top-0 h-px bg-hairline-strong"
        style={{ left: rail.left, width: rail.width }}
      />
      {rail.highlight ? (
        <div
          data-part={`${part}-highlight`}
          data-highlighted="true"
          className="absolute top-0 h-0.5 bg-action"
          style={{ left: rail.highlight.left, width: rail.highlight.width }}
        />
      ) : null}
    </div>
  );
}

export interface FlowTreeSlotConnectorProps {
  slot: FlowTreeSlot;
  /** 归属条目 id(用于 roving tabindex 与焦点恢复;空画布用 `EMPTY_CANVAS_OWNER_ID`)。 */
  ownerId: string;
  controlName: string;
  label: string;
  highlighted: boolean;
  /** 紧接其后是否还有下一步骤或终点标记(决定插入按钮下方是否再画一段连线)。 */
  hasNext: boolean;
  /** 位于分支末尾且会汇合时,底部纵线自动撑满到汇合轨。 */
  growAfter?: boolean;
  /** 无插入项时是否省略整段连接器(例如主干首步之前、主干末尾无终点标记)。 */
  omitWhenEmpty?: boolean;
  /** 是否跳过插入按钮上方的连线(主干首步之前或空画布)。 */
  omitLineBefore?: boolean;
}

function slotTestIdSuffix(slot: FlowTreeSlot): string {
  return slot.branchId ? `insert-${slot.branchId}-${slot.index}` : `insert-root-${slot.index}`;
}

interface InsertMenuSlotProps {
  items: readonly ActionMenuItem[];
  slot: FlowTreeSlot;
  ownerId: string;
  controlName: string;
  label: string;
  highlighted: boolean;
  hasNext: boolean;
  growAfter: boolean;
  omitLineBefore: boolean;
}

function insertButtonClass(open: boolean, hidden: boolean): string {
  const state = open ? INSERT_BUTTON_OPEN : INSERT_BUTTON_IDLE;
  return `${INSERT_BUTTON_BASE} ${state} ${hidden ? INSERT_BUTTON_HIDDEN : ""}`.trim();
}

function InsertSpanLine({ highlighted }: { highlighted: boolean }) {
  const tone = highlighted ? "w-0.5 bg-action" : "w-px bg-hairline-strong";
  return (
    <span
      aria-hidden="true"
      data-highlighted={highlighted ? "true" : undefined}
      className={`pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 ${tone}`}
    />
  );
}

function isInsertTabbable(hidden: boolean, ownerId: string, activeId: string | null): boolean {
  return !hidden && (ownerId === EMPTY_CANVAS_OWNER_ID || activeId === ownerId);
}

function InsertMenuSlot(props: InsertMenuSlotProps) {
  const { items, slot, ownerId, controlName, label, highlighted, hasNext, growAfter, omitLineBefore } = props;
  const ctx = useFlowTreeView();
  const hidden = ctx.insertsHidden;
  const inTabOrder = isInsertTabbable(hidden, ownerId, ctx.activeId);
  const triggerTestId = flowTreeTestId(ctx.testId, slotTestIdSuffix(slot));
  const hasBefore = !omitLineBefore;
  const hasAfter = hasNext || growAfter;

  const renderTrigger = (args: ActionMenuTriggerArgs) => (
    <button
      {...args.props}
      ref={args.ref}
      type="button"
      tabIndex={inTabOrder ? 0 : -1}
      aria-hidden={hidden || undefined}
      aria-label={label}
      title={label}
      data-part="flow-tree-insert"
      data-control-owner={ownerId}
      data-control-name={controlName}
      data-slot-branch={slot.branchId ?? ""}
      data-slot-index={slot.index}
      data-test-id={triggerTestId}
      className={insertButtonClass(args.open, hidden)}
    >
      <Icon glyph="plus" size={14} />
    </button>
  );

  return (
    <div className={`relative flex flex-col items-center ${growAfter ? "flex-1" : "shrink-0"}`}>
      {hidden && hasBefore && hasAfter ? <InsertSpanLine highlighted={highlighted} /> : null}
      {hasBefore ? <FlowTreeVerticalLine highlighted={highlighted} short hidden={hidden && !hasAfter} /> : null}
      <ActionMenu items={items} placement="bottom-start" locale={ctx.locale} renderTrigger={renderTrigger} testId={triggerTestId} />
      {hasAfter ? <FlowTreeVerticalLine highlighted={highlighted} short={!growAfter} grow={growAfter} hidden={hidden && !hasBefore} /> : null}
    </div>
  );
}

/** 纵线 + 可选「⊕」插入菜单;无可用动作或只读时仅渲染干净连线。 */
export function FlowTreeSlotConnector(props: FlowTreeSlotConnectorProps) {
  const ctx = useFlowTreeView();
  const decide = useGuardDecider();
  const items = ctx.editable && ctx.insertItems ? ctx.insertItems(props.slot) : [];
  const showInsert = items.length > 0 && hasMenuItems(items, decide);

  if (!showInsert) {
    if (props.omitWhenEmpty) return null;
    return <FlowTreeVerticalLine highlighted={props.highlighted} grow={Boolean(props.growAfter)} />;
  }

  return (
    <InsertMenuSlot
      items={items}
      slot={props.slot}
      ownerId={props.ownerId}
      controlName={props.controlName}
      label={props.label}
      highlighted={props.highlighted}
      hasNext={props.hasNext}
      growAfter={Boolean(props.growAfter)}
      omitLineBefore={Boolean(props.omitLineBefore)}
    />
  );
}
