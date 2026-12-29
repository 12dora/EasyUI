"use client";

import { EnterpriseUsageSurface } from "@easy-enterprise/ui/enterprise-usage";
import { useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";
import { createUsageAdapter, demoPageLabel } from "./enterprise-usage-fixtures";

/*
 * 运营数据:KPI、每日趋势、使用时段、终端、页面排行、人员;点人员 / 页面打开明细。
 * 演示后端按所选区间现算(工作日上班时段最忙),统计周期写在地址栏 `?days=`。
 */

export default function EnterpriseUsagePage() {
  const [adapter] = useState(() => createUsageAdapter());
  const [empty] = useState(() => createUsageAdapter({ empty: true }));
  const [failing] = useState(() => createUsageAdapter({ failLoad: true }));
  return (
    <div data-gallery-page="enterprise-usage" className="flex flex-col gap-8">
      <Demo title="运营数据">
        <EnterpriseUsageSurface adapter={adapter} canView pageLabel={demoPageLabel} locale="zh-CN" />
      </Demo>
      <Demo title="加载与空态">
        <StateGrid columns={2}>
          <Variant label="暂无数据">
            <EnterpriseUsageSurface adapter={empty} canView pageLabel={demoPageLabel} locale="zh-CN" testId="enterprise-usage-empty-demo" />
          </Variant>
          <Variant label="加载失败">
            <EnterpriseUsageSurface adapter={failing} canView locale="zh-CN" testId="enterprise-usage-failing-demo" />
          </Variant>
          <Variant label="无权限">
            <EnterpriseUsageSurface adapter={adapter} canView={false} locale="zh-CN" testId="enterprise-usage-denied-demo" />
          </Variant>
        </StateGrid>
      </Demo>
    </div>
  );
}
