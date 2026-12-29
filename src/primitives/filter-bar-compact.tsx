"use client";

/**
 * 非折叠筛选栏(`FilterBar` 不带 `collapsible`)的紧凑版式(手机 / 窄工作区):
 * 第一个控件(范围 / 未完成)留在行首,其余控件收进「筛选」折叠开关(与可折叠筛选栏、表格卡片工具条同一个
 * `FilterDisclosure`),开关上的数字 = 收起的控件里生效中的条件数(按 `activeKeys` / 胶囊 key 与格键对上才算,
 * 对不上就不显示数字)。`trailing`(业务线、显示方式、列设置)不折叠,留在同一行靠右;一行放不下时整组换到
 * 下一行、仍靠右。收起的控件始终挂载(惰性 + aria-hidden),受控值、草稿与 test id 不受开关影响。
 * 列表表面里的卡片列筛选并进同一个折叠区(filter-merge.tsx),数字两边相加;这时只有一格也出开关。
 * 绑定 form(FormField 标签在控件上方)时这一行底对齐,开关与查询 / 重置落在输入框的底线上。
 *
 * 桌面 ↔ 紧凑切换时(含水合后第一次判定为紧凑:首屏先按桌面一行画,再收起)控件换了父节点,会重新挂载 ——
 * 第一个控件也一样:绑定 Form 的字段值在 Form 里不丢,非受控输入框的值与正在输入的焦点会丢,宿主请用受控值或 FormField
 * (与可折叠筛选栏同一约定)。
 */

import type { ReactNode } from "react";
import type { MotionProp } from "../motion-policy";
import { FilterActionsCell } from "./filter-bar-actions";
import { Cells, useCollapsedState, type CollapseStateOptions } from "./filter-bar-collapse";
import { FilterDisclosure } from "./filter-bar-disclosure";
import type { FilterBarLabels } from "./filter-bar-labels";
import { splitFilterCells, type FilterCell } from "./filter-bar-layout";
import type { MergedFilters } from "./filter-merge";
import { partId } from "./test-id";

export interface CompactInlineControlsProps extends CollapseStateOptions {
  /** 已拆好的格(至少两格,或有并入的列筛选)。 */
  cells: readonly FilterCell[];
  activeKeys: readonly string[];
  /** 查询 / 重置 + 宿主 trailing(已组装好);都没有时为 null。 */
  actions: ReactNode;
  /** 并进折叠区的表格列筛选。 */
  merged: MergedFilters;
  /** 绑定了 antd Form:行底对齐。 */
  formBound: boolean;
  text: FilterBarLabels;
  motion?: MotionProp;
  testId?: string;
}

export function CompactInlineControls({ cells, activeKeys, actions, merged, formBound, text, motion, testId, ...state }: CompactInlineControlsProps) {
  const split = splitFilterCells(cells, 1, activeKeys);
  const activeCount = split.activeHidden + merged.count;
  const [collapsed, toggle] = useCollapsedState(state, activeCount, merged.settled, merged.arrivals);
  return (
    <div className="flex w-full flex-col" data-part="filter-collapse" data-columns={1} data-collapsed={collapsed} data-compact="true">
      <FilterDisclosure
        label={text.filters}
        activeCount={activeCount}
        open={!collapsed}
        onOpenChange={toggle}
        align={formBound ? "end" : "center"}
        leading={<Cells cells={split.shown} />}
        aside={actions ? <FilterActionsCell className="ml-auto">{actions}</FilterActionsCell> : null}
        motion={motion}
        testId={partId(testId, "filters")}
      >
        <Cells cells={split.hidden} />
        {merged.slot}
      </FilterDisclosure>
    </div>
  );
}
