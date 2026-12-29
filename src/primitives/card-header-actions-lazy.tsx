"use client";

import { useRef, type ReactNode } from "react";

import type { CardHeaderAction, CardHeaderActionsProps } from "./card-header-actions";
import { InlineActionButton, OverflowTrigger } from "./inline-action-parts";
import type { OverflowHandoff } from "./inline-actions";
import { lazyPart } from "./lazy-part";

/**
 * 标题带结构化动作槽的轻量入口(`CardHeader` / `Section` 只引这个):按标题行剩余宽度折叠的测宽与「⋯」溢出菜单在 `card-header-actions.tsx`,
 * 只有真给了 `actions` 才按需加载 —— 没有动作的标题带不带上行内动作的代码。
 * 分包到达前画的是**真按钮**:前 2 个动作(超出的进「⋯」活占位,点了记下、成品到达后菜单直接展开),
 * 点击、`href`、禁用 / 进行中、testId 都照常生效,加载期间不丢交互;结构同成品(`data-part="header-actions"`),到达后按剩余宽度再折叠。
 */

/** 未测宽时最多露出的动作数(同成品的首帧)。 */
const MAX_VISIBLE_BEFORE_MEASURE = 2;

/** `actions` 是结构化动作列表(不是 React 元素数组)时走溢出菜单。 */
export function isCardHeaderActionList(value: unknown): value is readonly CardHeaderAction[] {
  if (!Array.isArray(value)) return false;
  const first = value[0] as { key?: unknown; label?: unknown } | undefined;
  return value.length === 0 || (typeof first === "object" && first !== null && "key" in first && "label" in first);
}

type SlotProps = CardHeaderActionsProps & { handoff: OverflowHandoff };

function PendingHeaderActions({ items, testId, handoff }: SlotProps): ReactNode {
  if (items.length === 0) return null;
  const visible = items.slice(0, MAX_VISIBLE_BEFORE_MEASURE);
  const hasOverflow = items.length > visible.length;
  return (
    <div className="relative min-w-0 overflow-hidden">
      <div className="flex flex-nowrap items-center justify-end gap-2" data-part="header-actions" data-visible={visible.length} data-pending="true" data-test-id={testId}>
        {visible.map((item) => (
          <InlineActionButton key={item.key} item={item} />
        ))}
        {hasOverflow ? <OverflowTrigger testId={testId ? `${testId}-more` : undefined} handoff={handoff} /> : null}
      </div>
    </div>
  );
}

const LazyHeaderActions = /* @__PURE__ */ lazyPart<SlotProps>(
  () => import("./card-header-actions").then((module) => module.CardHeaderActions),
  { fallback: (props) => <PendingHeaderActions {...props} /> },
);

/** 按需加载的标题带动作槽(同 `CardHeaderActions` 的 props);占位与成品共用一份「⋯」交接记录。 */
export function LazyCardHeaderActions({ items, testId }: CardHeaderActionsProps) {
  const handoff = useRef<OverflowHandoff>({ open: false, focus: false }).current;
  return <LazyHeaderActions items={items} testId={testId} handoff={handoff} />;
}
