import {
  AppendedList,
  AsyncStateTransition,
  Button,
  Card,
  CardBody,
  CardHeader,
  CollapseReveal,
  CollapsibleRail,
  ConditionalReveal,
  Disclosure,
  EmptyState,
  ExpandableList,
  InlineNotice,
  KeepPreviousFrame,
  KeyedCrossfade,
  PageLoadingSkeleton,
  Reveal,
  SegmentedToggle,
  ValueSwap,
  type AsyncSurfaceState,
} from "@easy-enterprise/ui";
import { useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";

/* 动效容器:每个演示都有切换按钮,可反复翻转状态观察过渡。 */

const ITEMS = ["合同审批", "差旅报销", "采购申请", "付款申请"] as const;

function RevealDemo() {
  const [round, setRound] = useState(0);
  return (
    <Demo title="入场(Reveal)" description="index 依次错开入场。">
      <div className="flex flex-col gap-3">
        <div>
          <Button size="xs" variant="ghost" onClick={() => setRound((n) => n + 1)}>
            重播
          </Button>
        </div>
        <ul key={round} className="grid grid-cols-1 gap-3 ws-md:grid-cols-4">
          {ITEMS.map((item, index) => (
            <Reveal key={item} as="li" index={index}>
              <Card>
                <CardHeader title={item} />
              </Card>
            </Reveal>
          ))}
        </ul>
      </div>
    </Demo>
  );
}

function CollapseDemo() {
  const [open, setOpen] = useState(true);
  const [railOpen, setRailOpen] = useState(true);
  return (
    <Demo title="展开收起">
      <StateGrid columns={2}>
        <Variant label="CollapseReveal">
          <div className="flex flex-col gap-2">
            <div>
              <Button size="xs" variant="ghost" onClick={() => setOpen((v) => !v)}>
                {open ? "收起" : "展开"}
              </Button>
            </div>
            <CollapseReveal open={open}>
              <Card>
                <CardBody>
                  <p className="text-body text-ink-soft">审批意见:同意,按合同约定付款。</p>
                </CardBody>
              </Card>
            </CollapseReveal>
          </div>
        </Variant>
        <Variant label="CollapsibleRail">
          <div className="flex flex-col gap-2">
            <div>
              <Button size="xs" variant="ghost" onClick={() => setRailOpen((v) => !v)}>
                {railOpen ? "隐藏侧栏" : "显示侧栏"}
              </Button>
            </div>
            <div className="flex h-32 gap-3">
              <CollapsibleRail open={railOpen} width="8rem" as="aside" aria-label="筛选">
                <Card>
                  <CardHeader title="筛选" />
                </Card>
              </CollapsibleRail>
              <div className="min-w-0 flex-1">
                <Card>
                  <CardHeader title="列表" />
                </Card>
              </div>
            </div>
          </div>
        </Variant>
      </StateGrid>
    </Demo>
  );
}

const STATES: ReadonlyArray<{ value: AsyncSurfaceState; label: string }> = [
  { value: "loading", label: "加载中" },
  { value: "ready", label: "就绪" },
  { value: "empty", label: "空" },
  { value: "error", label: "失败" },
];

function AsyncDemo() {
  const [state, setState] = useState<AsyncSurfaceState>("loading");
  const [stale, setStale] = useState(false);
  return (
    <Demo title="状态切换">
      <StateGrid columns={2}>
        <Variant label="AsyncStateTransition">
          <div className="flex flex-col gap-2">
            <SegmentedToggle value={state} options={STATES} onChange={setState} aria-label="状态" />
            <AsyncStateTransition
              state={state}
              minHeight={160}
              loading={<PageLoadingSkeleton rowCount={3} />}
              empty={<EmptyState kind="empty" size="compact" title="暂无数据" />}
              error={<InlineNotice tone="error" message="加载失败" actionLabel="重试" onAction={() => setState("loading")} />}
              ready={
                <ul className="flex flex-col gap-1 text-body text-ink-soft">
                  {ITEMS.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              }
            />
          </div>
        </Variant>
        <Variant label="KeepPreviousFrame">
          <div className="flex flex-col gap-2">
            <div>
              <Button size="xs" variant="ghost" onClick={() => setStale((v) => !v)}>
                {stale ? "加载完成" : "刷新"}
              </Button>
            </div>
            <KeepPreviousFrame stale={stale}>
              <Card>
                <CardHeader title="本周合同" count={12} meta="刷新时保留上一帧" />
              </Card>
            </KeepPreviousFrame>
            <KeepPreviousFrame stale={stale} dim="strong" delayMs={200}>
              <Card>
                <CardHeader title="合同明细" count={86} meta="dim=strong · 200ms 后才变淡" />
              </Card>
            </KeepPreviousFrame>
          </div>
        </Variant>
      </StateGrid>
    </Demo>
  );
}

const KPI = [
  { label: "待审批", value: "12 单" },
  { label: "本月回款", value: "¥ 86.4 万" },
  { label: "逾期", value: "3 单" },
] as const;

const PANELS = [
  { value: "contract", label: "合同" },
  { value: "invoice", label: "发票" },
] as const;

type PanelKey = (typeof PANELS)[number]["value"];

const PANEL_ROWS: Record<PanelKey, readonly string[]> = {
  contract: ["HT-2026-001 采购合同", "HT-2026-002 销售合同", "HT-2026-003 框架协议"],
  invoice: ["FP-0012 增值税专票", "FP-0013 普通发票"],
};

/** 页签切换 + 每个页签自己的加载态:换页签走 KeyedCrossfade 重叠交叉,同一页签内加载 → 就绪走 AsyncStateTransition。 */
function TabbedAsyncDemo() {
  const [panel, setPanel] = useState<PanelKey>("contract");
  const [loaded, setLoaded] = useState<ReadonlySet<PanelKey>>(() => new Set(["contract"]));
  // 模拟取数:700ms 后该页签数据到达。
  const load = (key: PanelKey) => window.setTimeout(() => setLoaded((prev) => new Set(prev).add(key)), 700);
  const select = (next: PanelKey) => {
    setPanel(next);
    load(next);
  };
  const reload = () => {
    setLoaded(new Set());
    load(panel);
  };
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <SegmentedToggle value={panel} options={PANELS} onChange={select} aria-label="页签" />
        <Button size="xs" variant="ghost" onClick={reload}>
          重新加载
        </Button>
      </div>
      <KeyedCrossfade activeKey={panel} lockHeight testId="motion-tabbed-async">
        {(key) => (
          <AsyncStateTransition
            state={loaded.has(key) ? "ready" : "loading"}
            loading={<PageLoadingSkeleton rowCount={2} />}
            ready={
              <ul className="flex flex-col gap-1 text-body text-ink-soft">
                {PANEL_ROWS[key].map((row) => (
                  <li key={row}>{row}</li>
                ))}
              </ul>
            }
          />
        )}
      </KeyedCrossfade>
    </div>
  );
}

function SwapDemo() {
  const [index, setIndex] = useState(0);
  const [panel, setPanel] = useState<PanelKey>("contract");
  const kpi = KPI[index % KPI.length] ?? KPI[0];
  return (
    <Demo title="换值与换面板" description="ValueSwap：旧值先淡出再淡入新值（不重叠，只锁高度）；KeyedCrossfade：新旧两层重叠交叉淡入淡出。">
      <StateGrid columns={2}>
        <Variant label="ValueSwap">
          <div className="flex flex-col gap-2">
            <div>
              <Button size="xs" variant="ghost" onClick={() => setIndex((n) => n + 1)}>
                换下一项
              </Button>
            </div>
            <Card>
              <CardBody>
                <p className="text-caption text-ink-soft">
                  <ValueSwap value={kpi.label} as="span">
                    {kpi.label}
                  </ValueSwap>
                </p>
                <ValueSwap value={kpi.value} className="text-section-title tabular-nums text-ink" />
              </CardBody>
            </Card>
          </div>
        </Variant>
        <Variant label="KeyedCrossfade">
          <div className="flex flex-col gap-2">
            <SegmentedToggle value={panel} options={PANELS} onChange={setPanel} aria-label="面板" />
            <KeyedCrossfade activeKey={panel}>
              {(key) => (
                <ul className="flex flex-col gap-1 text-body text-ink-soft">
                  {PANEL_ROWS[key].map((row) => (
                    <li key={row}>{row}</li>
                  ))}
                </ul>
              )}
            </KeyedCrossfade>
          </div>
        </Variant>
        <Variant label="KeyedCrossfade + AsyncStateTransition（按页签加载）">
          <TabbedAsyncDemo />
        </Variant>
      </StateGrid>
    </Demo>
  );
}

const EXPAND_ITEMS = [
  "华东仓 · 2026-12-01 出库 12 吨",
  "华东仓 · 2026-12-03 出库 8 吨",
  "华南仓 · 2026-12-05 出库 15 吨",
  "华北仓 · 2026-12-08 出库 10 吨",
  "西南仓 · 2026-12-10 出库 6 吨",
] as const;

function DisclosureAndTailDemo() {
  const [pageCount, setPageCount] = useState(2);
  const [needReason, setNeedReason] = useState(true);
  return (
    <Demo title="披露、条件表单段与尾段展开" description="Disclosure 负责单段展开/收起；ConditionalReveal 关闭时立即卸载字段仅收起空间；ExpandableList 负责前 N 项常显 + 尾段动画展开；AppendedList 扁平渲染并对追加行播一次入场。">
      <StateGrid columns={2}>
        <Variant label="Disclosure / ConditionalReveal">
          <div className="flex flex-col gap-3">
            <Disclosure title="发运批次明细" summary="已发 3 / 4 车" extra="1 车在途" defaultOpen>
              <p className="text-body text-ink-soft">第 1 车已签收，第 2 车已签收，第 3 车运输中。</p>
            </Disclosure>
            <Disclosure title="补充说明" size="sm" extra="选填">
              <p className="text-caption text-ink-soft">默认 closing=&quot;content&quot; 在退场期间保留原内容；需要保留状态传 keepMounted。</p>
            </Disclosure>
            <div className="flex flex-col gap-2 border-t border-hairline-soft pt-3">
              <div>
                <Button size="xs" variant="ghost" onClick={() => setNeedReason((v) => !v)}>
                  {needReason ? "隐藏条件字段" : "显示条件字段"}
                </Button>
              </div>
              <ConditionalReveal open={needReason}>
                <p className="text-caption text-ink-soft">条件表单段：关闭时立即卸载字段，仅将高度平滑收起到 0。</p>
              </ConditionalReveal>
            </div>
          </div>
        </Variant>
        <Variant label="ExpandableList / AppendedList">
          <div className="flex flex-col gap-4">
            <ExpandableList
              items={EXPAND_ITEMS}
              limit={2}
              as="ul"
              listClassName="flex flex-col gap-1 text-body text-ink-soft"
              renderItem={(row) => <li key={row}>{row}</li>}
            />
            <div className="flex flex-col gap-2 border-t border-hairline-soft pt-3">
              <AppendedList
                items={EXPAND_ITEMS.slice(0, pageCount)}
                as="ol"
                listClassName="flex flex-col gap-1 text-caption text-ink-soft"
                renderItem={(row) => <li key={row}>{row}</li>}
              />
              <div>
                <Button
                  size="xs"
                  variant="ghost"
                  onClick={() => setPageCount((n) => (n >= EXPAND_ITEMS.length ? 2 : Math.min(EXPAND_ITEMS.length, n + 2)))}
                >
                  {pageCount >= EXPAND_ITEMS.length ? "重置" : "追加一页"}
                </Button>
              </div>
            </div>
          </div>
        </Variant>
      </StateGrid>
    </Demo>
  );
}

export default function MotionPage() {
  return (
    <div data-gallery-page="motion" className="flex flex-col gap-8">
      <RevealDemo />
      <CollapseDemo />
      <DisclosureAndTailDemo />
      <AsyncDemo />
      <SwapDemo />
    </div>
  );
}
