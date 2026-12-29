"use client";

import { Button, DataAsOf, PageHeader } from "@easy-enterprise/ui";
import { AppShell } from "@easy-enterprise/ui/shell";
import { WorkbenchTemplate } from "@easy-enterprise/ui/templates";
import { toast } from "@easy-enterprise/ui/toast";
import { useCallback, useMemo, useState } from "react";

import { SHOWCASE_AS_OF, SHOWCASE_NOW } from "./showcase-fixtures";
import {
  SHOWCASE_SHELL_LABELS,
  ShowcaseActions,
  ShowcaseBrand,
  ShowcaseContractsCard,
  ShowcaseKpis,
  ShowcaseOverviewRow,
  buildShowcaseNav,
  createShowcaseLinkRenderer,
} from "./showcase-parts";

/**
 * 示例应用:完整企业后台工作台,只由 EasyUI 组件拼装而成,展示外壳、指标卡、图表卡、待办列表与筛选表格的协同效果。
 * 访问 `#/showcase?bare=1` 隐藏陈列站外壳占满视口;`?scheme=dark` 经 AppearanceProvider 切换暗色。
 */
export default function ShowcasePage() {
  const [activePath, setActivePath] = useState("/workbench");
  const model = useMemo(() => buildShowcaseNav(activePath), [activePath]);
  const renderLink = useMemo(() => createShowcaseLinkRenderer(setActivePath), []);
  const renderActions = useCallback(
    (placement: "topbar" | "sidebar" | "rail") => <ShowcaseActions placement={placement} pathKey={activePath} />,
    [activePath],
  );
  const brand = useMemo(() => <ShowcaseBrand />, []);

  return (
    <AppShell
      testId="showcase-shell"
      brand={brand}
      renderActions={renderActions}
      nav={{
        model,
        openPanelId: null,
        onOpenPanel: () => undefined,
        onBack: () => undefined,
        renderLink,
        pathKey: activePath,
      }}
      labels={SHOWCASE_SHELL_LABELS}
    >
      <WorkbenchTemplate
        testId="showcase-workbench"
        motion="none"
        staggerChildren={false}
        header={
          <PageHeader
            title="工作台"
            dataAsOf={<DataAsOf at={SHOWCASE_AS_OF} now={SHOWCASE_NOW} />}
            actions={
              <Button variant="primary" onClick={() => toast.info("新建合同")}>
                新建合同
              </Button>
            }
          />
        }
        kpis={<ShowcaseKpis />}
        main={[<ShowcaseOverviewRow key="overview" />, <ShowcaseContractsCard key="contracts" />]}
      />
    </AppShell>
  );
}
