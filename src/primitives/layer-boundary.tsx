"use client";

/**
 * 浮层边界:弹窗、抽屉、Portal 浮层的内容在 React 树上仍是触发处的子孙,
 * 会继承触发处的 Field 连线(重复 id、错误态、描述)与局部尺寸(筛选栏 sm)。
 * 这里一次切断:Field 上下文、标签位置覆盖(`FieldLabelPlacementProvider`)与错误显示覆盖(`FieldErrorDisplayProvider`)置空,控件尺寸回到应用级(EasyUIProvider size,缺省 md),
 * 卡片版式复位到「卡片之外」(浮层里的 Card 不算卡套卡、FormFooter 不按触发处的卡片贴边),
 * 列表表面(`FilterMergeScope`)置空(浮层里的卡片表格不把列筛选并进底下页面的 FilterBar),
 * 页头事实行上下文(`PageHeaderFactsProvider`)复位(事实值里弹出的浮层里的 DescriptionList 回到横排缺省),
 * 已注册尺寸桥(antd)时第三方控件一并复位。Portal / Dialog / SlideOver 已内置,宿主自建浮层可直接包一层。
 */

import type { ReactNode } from "react";

import { ControlSizeBoundary, useControlSizeScope } from "../control-size";
import { CardBoundary } from "./card-context";
import { useControlSizeBridge } from "./control-size-bridge";
import { FieldControlProvider, FieldErrorDisplayProvider, FieldLabelPlacementProvider } from "./field-context";
import { FilterMergeBoundary } from "./filter-merge";
import { PageHeaderFactsProvider } from "./page-header-facts-context";
import { TrailingSlotBoundary } from "./trailing-slot";

export function LayerBoundary({ children }: { children: ReactNode }) {
  const { size, app } = useControlSizeScope();
  const Bridge = useControlSizeBridge();
  const node = (
    <FieldControlProvider value={null}>
      <FieldLabelPlacementProvider value={null}>
        <FieldErrorDisplayProvider value={null}>
          <ControlSizeBoundary>
            <CardBoundary>
              <FilterMergeBoundary>
                <PageHeaderFactsProvider value={false}>
                  <TrailingSlotBoundary>{children}</TrailingSlotBoundary>
                </PageHeaderFactsProvider>
              </FilterMergeBoundary>
            </CardBoundary>
          </ControlSizeBoundary>
        </FieldErrorDisplayProvider>
      </FieldLabelPlacementProvider>
    </FieldControlProvider>
  );
  // 只有触发处处于局部尺寸(与应用级不同)时才需要给第三方库复位,避免无谓地覆盖宿主的 antd 设置。
  return Bridge && size !== app ? <Bridge size={app ?? "md"}>{node}</Bridge> : node;
}
