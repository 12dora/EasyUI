"use client";

import { useRef, type ReactNode } from "react";

import {
  InlineActionButton,
  LazyInlineOverflowMenu,
  MAX_VISIBLE_INLINE_ACTIONS,
  splitInlineActions,
  useClearHandoffWhenIdle,
  type OverflowHandoff,
  type RowAction,
  type RowActionSelectEvent,
} from "../primitives/inline-actions";

export type { RowAction, RowActionSelectEvent };

/** 操作列最多露出的动作数:缺省 2,需要三个并列动作的表格写 3。 */
export type MaxInlineActions = 2 | 3;

export interface RowActionsProps {
  /** 行动作:一律 xs 文字链接(`danger` → `ghost-danger`),排第一个的就是主动作;超过 `maxInline` 个时其余收进「⋯」。 */
  items: readonly RowAction[];
  /** 最多露出几个(缺省 2),其余收进「⋯」。 */
  maxInline?: MaxInlineActions;
  /** 「⋯」入口为 `${testId}-more`;每个动作的 test id 写在动作项自己的 `testId`。 */
  testId?: string;
}

/**
 * 表格操作格里的结构化行动作(库内件,不导出:`actionsColumn` / `DataTable`·`ClientTable` 的 `actions.items` 生成的就是它):
 * 与 `ListRow actions` 同一契约、同一外观 —— xs 文字链接,最多露出 `maxInline`(缺省 2)个,其余进「⋯」(菜单按需加载,加载期间点「⋯」到达后展开)。
 * 表格的操作列按实测内容定宽(不会挤掉按钮),所以这里只按个数折叠,不按宽度。
 * 只画按钮本身(Fragment):外面的 `data-part="row-actions"` 容器由操作列给。宿主没有自画操作格的口子 —— 强调由位置决定。
 */
export function RowActions({ items, testId, maxInline = MAX_VISIBLE_INLINE_ACTIONS }: RowActionsProps) {
  const handoff = useRef<OverflowHandoff>({ open: false, focus: false }).current;
  const { visible, overflow } = splitInlineActions(items, maxInline, maxInline);
  useClearHandoffWhenIdle(handoff, overflow.length > 0);
  if (items.length === 0) return null;
  return (
    <>
      {visible.map((item) => (
        <InlineActionButton key={item.key} item={item} />
      ))}
      {overflow.length > 0 ? <LazyInlineOverflowMenu items={overflow} testId={testId ? `${testId}-more` : undefined} handoff={handoff} /> : null}
    </>
  );
}

/** 动作项 → 操作格内容;没有动作时为 `null`(操作列不包容器,手机卡片也不出空的动作行)。 */
export function rowActionsNode(items: readonly RowAction[] | null | undefined, testId?: string, maxInline?: MaxInlineActions): ReactNode {
  if (!items || items.length === 0) return null;
  return <RowActions items={items} testId={testId} maxInline={maxInline} />;
}
