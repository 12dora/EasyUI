import {
  Button,
  Card,
  CardBody,
  CardGrid,
  CardGridItem,
  CardHeader,
  List,
  ListRow,
  PageHeader,
  SegmentedToggle,
  TabList,
  TabSwitch,
  TabSwitchPanel,
  usePresenceList,
} from "@easy-enterprise/ui";
import { ListPageTemplate } from "@easy-enterprise/ui/templates";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { Demo } from "../demo";

/* 动效策略页的演示块:增删退场、卡片筛选、页签常驻、模板刷新。假后端用固定延迟,巡检可复现。 */

export const FETCH_MS = 600;

/** 固定延迟的假请求;卸载时清掉未到期的计时器。 */
export function useDelay(): (ms: number, run: () => void) => void {
  const timers = useRef<number[]>([]);
  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach((id) => window.clearTimeout(id));
  }, []);
  return useCallback((ms: number, run: () => void) => {
    timers.current.push(window.setTimeout(run, ms));
  }, []);
}

/* ---------- (b) 列表增删:usePresenceList + ListRow 退场收起 ---------- */

interface Task {
  key: string;
  title: string;
  meta: string;
}

const TASK_POOL: readonly Task[] = [
  { key: "t1", title: "差旅报销 · 王小明", meta: "提交于 09:12" },
  { key: "t2", title: "合同审批 · HT-2026-118", meta: "提交于 昨天" },
  { key: "t3", title: "采购申请 · 华东仓", meta: "提交于 10-14" },
  { key: "t4", title: "付款申请 · 张三", meta: "提交于 10-13" },
  { key: "t5", title: "用印申请 · 法务部", meta: "提交于 10-12" },
];

const taskKey = (task: Task) => task.key;

export function PresenceListDemo() {
  const [tasks, setTasks] = useState<readonly Task[]>(() => TASK_POOL.slice(0, 3));
  const entries = usePresenceList(tasks, taskKey);
  const next = TASK_POOL.find((task) => !tasks.some((t) => t.key === task.key));
  const remove = (key: string) => setTasks((prev) => prev.filter((task) => task.key !== key));
  return (
    <Demo title="列表增删" description="新增行单独入场;移除的行先收起再离开。">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-2">
          <Button size="xs" disabled={!next} testId="motion-list-add" onClick={() => next && setTasks((prev) => [...prev, next])}>
            新增
          </Button>
          <Button size="xs" variant="ghost" testId="motion-list-reset" onClick={() => setTasks(TASK_POOL.slice(0, 3))}>
            重置
          </Button>
        </div>
        <Card flush>
          <List divided testId="motion-list">
            {entries.map(({ key, item, exiting, onExited }) => (
              <ListRow
                key={key}
                title={item.title}
                meta={item.meta}
                exiting={exiting}
                onExited={onExited}
                trailing={
                  <Button size="xs" variant="ghost" testId={`motion-list-remove-${key}`} disabled={exiting} onClick={() => remove(key)}>
                    移除
                  </Button>
                }
              />
            ))}
          </List>
        </Card>
      </div>
    </Demo>
  );
}

/* ---------- (c) 卡片网格:筛选移除卡片(CardGridItem 退场) ---------- */

type Region = "all" | "east" | "north" | "south";

const REGION_OPTIONS: ReadonlyArray<{ value: Region; label: string }> = [
  { value: "all", label: "全部" },
  { value: "east", label: "华东" },
  { value: "north", label: "华北" },
  { value: "south", label: "华南" },
];

interface Account {
  key: string;
  name: string;
  region: Exclude<Region, "all">;
  amount: string;
}

const ACCOUNTS: readonly Account[] = [
  { key: "a1", name: "上海分公司", region: "east", amount: "¥ 1,286,000" },
  { key: "a2", name: "北京分公司", region: "north", amount: "¥ 942,000" },
  { key: "a3", name: "杭州办事处", region: "east", amount: "¥ 518,000" },
  { key: "a4", name: "广州分公司", region: "south", amount: "¥ 736,000" },
  { key: "a5", name: "天津办事处", region: "north", amount: "¥ 304,000" },
  { key: "a6", name: "深圳办事处", region: "south", amount: "¥ 621,000" },
];

const accountKey = (account: Account) => account.key;

export function CardGridPresenceDemo() {
  const [region, setRegion] = useState<Region>("all");
  // usePresenceList 按数组引用判断「列表换了」:筛选结果必须 memo,否则每次渲染都是新数组。
  const visible = useMemo(() => ACCOUNTS.filter((account) => region === "all" || account.region === region), [region]);
  const entries = usePresenceList(visible, accountKey);
  return (
    <Demo title="卡片筛选" description="筛掉的卡片淡出后移除;切回时重新入场。">
      <div className="flex flex-col gap-3">
        <div>
          <SegmentedToggle
            value={region}
            options={REGION_OPTIONS}
            onChange={setRegion}
            aria-label="区域"
            testId="motion-grid-filter"
            dataOptionAttribute="data-filter"
          />
        </div>
        <CardGrid columns={3} testId="motion-grid">
          {entries.map(({ key, item, exiting, onExited }) => (
            <CardGridItem key={key} exiting={exiting} onExited={onExited}>
              <Card>
                <CardHeader title={item.name} />
                <CardBody>
                  <div className="text-body text-ink-soft">本月回款 {item.amount}</div>
                </CardBody>
              </Card>
            </CardGridItem>
          ))}
        </CardGrid>
      </div>
    </Demo>
  );
}

/* ---------- (d) 页签切换:TabSwitch + 常驻面板 ---------- */

const TABS = [
  { key: "overview", label: "概览" },
  { key: "detail", label: "明细" },
  { key: "files", label: "附件" },
] as const;

const TAB_ROWS: Record<(typeof TABS)[number]["key"], readonly Task[]> = {
  overview: TASK_POOL.slice(0, 3),
  detail: TASK_POOL.slice(1, 4),
  files: TASK_POOL.slice(2, 5),
};

const TAB_ORDER = TABS.map((tab) => tab.key);

export function TabSwitchDemo() {
  const [active, setActive] = useState<string>("overview");
  return (
    <Demo title="页签切换" description="面板首次出现滑入;切回已访问的面板只淡入,节点不重建。">
      <Card flush>
        <TabList idBase="motion-tabs" aria-label="审批单" tabs={TABS} activeKey={active} onSelect={setActive} testId="motion-tabs" />
        <TabSwitch idBase="motion-tabs" activeKey={active} order={TAB_ORDER}>
          {TABS.map((tab) => (
            <TabSwitchPanel key={tab.key} tab={tab.key} testId={`motion-tab-panel-${tab.key}`}>
              <List divided>
                {TAB_ROWS[tab.key].map((row) => (
                  <ListRow key={row.key} title={row.title} meta={row.meta} />
                ))}
              </List>
            </TabSwitchPanel>
          ))}
        </TabSwitch>
      </Card>
    </Demo>
  );
}

/* ---------- (e) 列表页模板:刷新数据不重放入场 ---------- */

const ORDERS = [
  { key: "o1", title: "SO-2026-1015 · 华东仓", amount: "¥ 86,000" },
  { key: "o2", title: "SO-2026-1016 · 北京分公司", amount: "¥ 12,800" },
  { key: "o3", title: "SO-2026-1017 · 广州分公司", amount: "¥ 2,340" },
] as const;

export function TemplateRefetchDemo() {
  const delay = useDelay();
  const [version, setVersion] = useState(0);
  const [stale, setStale] = useState(false);
  const asOf = `数据截至 10:${String(30 + version).padStart(2, "0")}`;
  const refresh = () => {
    setStale(true);
    delay(FETCH_MS, () => {
      setVersion((v) => (v + 1) % 30);
      setStale(false);
    });
  };
  return (
    <Demo title="页面模板刷新" description="模板只在首次挂载时入场;刷新期间保留上一屏变淡。">
      <ListPageTemplate
        testId="motion-template"
        stale={stale}
        header={
          <PageHeader
            title="销售订单"
            dataAsOf={asOf}
            actions={
              <Button size="sm" busy={stale} testId="motion-template-refresh" onClick={refresh}>
                刷新
              </Button>
            }
          />
        }
        footer={<div className="text-caption text-ink-faint">共 {ORDERS.length} 条</div>}
      >
        <List divided>
          {ORDERS.map((order) => (
            <ListRow key={order.key} title={order.title} meta={asOf} trailing={order.amount} />
          ))}
        </List>
      </ListPageTemplate>
    </Demo>
  );
}
