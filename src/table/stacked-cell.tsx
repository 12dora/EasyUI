/**
 * 两行单元格(`StackedCell`):主行(名称)+ 次行(单号、说明等淡色小字),放在表格或卡片列表的一格里。
 *
 * 次行不参与列宽:带 `contain: inline-size`(内容的固有宽度按 0 计),列宽只由主行、列 `width` 与表头决定;
 * 次行在这个宽度里单行省略,`title` 给全文(悬停可见)。这样一行很长的说明不会把这一列撑宽、把相邻的产品列挤成一两个字一行。
 * 主行同样单行省略(`title` 给全文),但照常参与列宽 —— 名称短,应当看全。
 *
 * - `secondary` 为空(`null` / `undefined` / `""` / `false`)时只画主行;
 * - `title`:纯文本内容自动取文字;富节点取不到文字时可用 `primaryTitle` / `secondaryTitle` 显式给;
 * - testId:根 `testId`,主行 `${testId}-primary`,次行 `${testId}-secondary`。
 */
import type { ReactNode } from "react";

import { nodeText } from "./node-text";

export interface StackedCellProps {
  /** 主行(名称);单行省略,参与列宽。 */
  primary: ReactNode;
  /** 次行(单号 · 说明);单行省略,不参与列宽。 */
  secondary?: ReactNode;
  /** 主行悬停全文;缺省取 `primary` 的文字。 */
  primaryTitle?: string;
  /** 次行悬停全文;缺省取 `secondary` 的文字。 */
  secondaryTitle?: string;
  testId?: string;
}

function isEmpty(node: ReactNode): boolean {
  return node === null || node === undefined || node === "" || node === false;
}

function suffix(testId: string | undefined, part: string): string | undefined {
  return testId ? `${testId}-${part}` : undefined;
}

export function StackedCell({ primary, secondary, primaryTitle, secondaryTitle, testId }: StackedCellProps) {
  const hasSecondary = !isEmpty(secondary);
  return (
    <span data-part="stacked-cell" data-test-id={testId} className="flex min-w-0 max-w-full flex-col">
      <span data-part="stacked-cell-primary" data-test-id={suffix(testId, "primary")} className="block min-w-0 truncate" title={primaryTitle ?? nodeText(primary) ?? undefined}>
        {primary}
      </span>
      {hasSecondary ? (
        <span
          data-part="stacked-cell-secondary"
          data-test-id={suffix(testId, "secondary")}
          className="block min-w-0 truncate text-caption text-ink-faint [contain:inline-size]"
          title={secondaryTitle ?? nodeText(secondary) ?? undefined}
        >
          {secondary}
        </span>
      ) : null}
    </span>
  );
}
