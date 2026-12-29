"use client";

/**
 * 卡片工具条的筛选折叠区 —— 手机上一列十个芯片就能占满一屏,检索结果还没露面就得先往下翻。
 *
 * 所有筛选控件(日期区间、芯片、单选下拉)收进一个「筛选」开关后面,开关上带当前生效的
 * 筛选数徽标;检索框与排序不收(它们是一行的事,而且检索是手机上最常用的那一步)。
 * 首次渲染时有任何筛选生效就默认展开 —— 用户得看见是什么把列表筛窄了。
 *
 * 开关与展开区走共用的 `FilterDisclosure`(与可折叠 FilterBar 紧凑版式同一个);
 * 收起时控件仍挂载(`keepMounted`),下拉 / 日期输入的草稿与 test id 都不受开关影响。
 *
 * 列表表面(`ListPageTemplate`)里已有紧凑 FilterBar 时不画自己的开关:筛选控件渲染进 FilterBar 的「筛选」折叠区,
 * 生效数并进它的徽标(见 filter-merge.tsx),这里只留排序下拉。并入的控件改用 FilterBar 控件行的尺寸档(缺省 sm,
 * antd 控件经尺寸桥同步),与筛选行同一组控件;独立的卡片工具条照旧跟随外层尺寸(缺省 md)。
 */

import { useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { SizedControls } from "../primitives/control-size-bridge";
import { FilterDisclosure } from "../primitives/filter-bar-disclosure";
import { useFilterMergeGuest } from "../primitives/filter-merge";

interface FilterPanelProps {
  /** 已经是卡片根的 test id(`<testId>-cards`)。 */
  testId: string;
  /** 开关上的文字(`TableCardsLabels.filters`)。 */
  label: string;
  /** 生效中的筛选数;> 0 时显示徽标,首次渲染据此决定是否默认展开。 */
  activeCount: number;
  /** 开关同一行右侧的内容(排序下拉)。 */
  aside?: ReactNode;
  children: ReactNode;
}

export function TableCardsFilterPanel({ testId, label, activeCount, aside, children }: FilterPanelProps) {
  const [open, setOpen] = useState(activeCount > 0);
  const merged = useFilterMergeGuest(activeCount);
  if (merged) {
    return (
      <>
        {aside ? <div className="flex flex-wrap items-center gap-2">{aside}</div> : null}
        {merged.panel
          ? createPortal(
              <SizedControls size={merged.size}>
                <div className="flex flex-col gap-2" data-test-id={`${testId}-filters`}>
                  {children}
                </div>
              </SizedControls>,
              merged.panel,
            )
          : null}
      </>
    );
  }
  return (
    <FilterDisclosure testId={`${testId}-filters`} label={label} activeCount={activeCount} open={open} onOpenChange={setOpen} aside={aside}>
      {children}
    </FilterDisclosure>
  );
}
