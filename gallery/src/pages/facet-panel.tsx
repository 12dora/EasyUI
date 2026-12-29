import { Card, CardBody, CardHeader, FilterBar, List, ListRow, SplitPane } from "@easy-enterprise/ui";
import { FacetPanel, type FacetGroup, type FacetOption } from "@easy-enterprise/ui/search-ui";
import { useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";
import { APPLICANTS, COUNTRIES, IPC, LEGAL_STATUS, YEARS } from "./search-parts";

/*
 * FacetPanel 陈列页:检索结果页左栏的分面筛选(受控 `selected`),上方条件胶囊与面板同源、两边同步;
 * 申请人 / IPC 组内可按中文、简称或拼音首字母检索(试「sl」「示例制造」「散热器」);公开年超过 8 项收起为「更多」。
 */

type Selection = Record<string, string[]>;

const BASE_GROUPS: readonly Omit<FacetGroup, "selected">[] = [
  { key: "applicant", label: "申请人", options: APPLICANTS, searchable: true, collapseAfter: 6 },
  { key: "year", label: "公开年", options: YEARS },
  { key: "country", label: "国家 / 地区", options: COUNTRIES },
  { key: "ipc", label: "IPC 小类", options: IPC, searchable: true, collapseAfter: 4 },
  { key: "status", label: "法律状态", options: LEGAL_STATUS },
];

const RESULTS = [
  { pn: "CN000000001A", title: "一种高导热热管散热器及其制备方法", meta: "示例科技有限公司 · 有效 · 2024-06-21" },
  { pn: "CN000000002A", title: "复合毛细芯微热管在服务器芯片散热中的应用", meta: "示例科技有限公司 · 有效 · 2024-04-16" },
  { pn: "CN000000003A", title: "超薄均热板热管散热器的真空焊接方法", meta: "示例科技有限公司 · 有效 · 2023-10-13" },
] as const;

function labelOf(options: readonly FacetOption[], value: string): string {
  return options.find((option) => option.value === value)?.label ?? value;
}

/** 由面板的选中值派生条件胶囊:× 清掉一项,面板随之取消勾选。 */
function chipsOf(selection: Selection, setGroup: (key: string, values: string[]) => void) {
  return BASE_GROUPS.flatMap((group) =>
    (selection[group.key] ?? []).map((value) => ({
      key: `${group.key}:${value}`,
      label: `${group.label}：${labelOf(group.options, value)}`,
      onClear: () => setGroup(group.key, (selection[group.key] ?? []).filter((item) => item !== value)),
    })),
  );
}

function ResultList() {
  return (
    <Card flush>
      <CardHeader title="检索结果" />
      <List divided>
        {RESULTS.map((item) => <ListRow key={item.pn} title={item.title} meta={`${item.pn} · ${item.meta}`} />)}
      </List>
    </Card>
  );
}

function WorkbenchDemo() {
  const [selection, setSelection] = useState<Selection>({ applicant: ["example-a"], status: ["active"] });
  const setGroup = (key: string, values: string[]) => setSelection((current) => ({ ...current, [key]: values }));
  const groups = BASE_GROUPS.map((group) => ({ ...group, selected: selection[group.key] ?? [] }));
  return (
    <Demo title="检索结果页左栏" description="上方条件胶囊与面板同源,任意一侧清除另一侧同步。右侧结果为固定示例,不随条件变化。" testId="facet-panel-workbench">
      <SplitPane
        height="auto"
        sideWidth="17rem"
        side={
          <Card>
            <CardBody>
              <FacetPanel groups={groups} onChange={setGroup} onClearAll={() => setSelection({})} testId="facet-panel-demo" />
            </CardBody>
          </Card>
        }
        main={
          <div className="flex min-w-0 flex-col gap-3">
            <FilterBar chips={chipsOf(selection, setGroup)} onClearAll={() => setSelection({})} testId="facet-panel-chips">
              <span className="text-caption text-ink-soft">热管散热器 · 均热板</span>
            </FilterBar>
            <ResultList />
          </div>
        }
      />
    </Demo>
  );
}

function StaticPanel({ groups, size, locale }: { groups: FacetGroup[]; size?: "sm" | "md"; locale?: "en" }) {
  return (
    <Card>
      <CardBody>
        <FacetPanel groups={groups} onChange={() => undefined} size={size} locale={locale} />
      </CardBody>
    </Card>
  );
}

export default function FacetPanelPage() {
  return (
    <div data-gallery-page="facet-panel" className="flex flex-col gap-8">
      <WorkbenchDemo />
      <Demo title="状态" description="首次加载画骨架;刷新时保留旧计数并调暗;没有选项时写明。">
        <StateGrid columns={3}>
          <Variant label="首次加载">
            <StaticPanel groups={[{ key: "year", label: "公开年", options: [], selected: [], loading: true }]} />
          </Variant>
          <Variant label="刷新中 · sm">
            <StaticPanel size="sm" groups={[{ key: "status", label: "法律状态", options: LEGAL_STATUS, selected: ["pending"], loading: true }]} />
          </Variant>
          <Variant label="无选项 · English">
            <StaticPanel locale="en" groups={[{ key: "country", label: "Country", options: [], selected: [] }]} />
          </Variant>
        </StateGrid>
      </Demo>
    </div>
  );
}
