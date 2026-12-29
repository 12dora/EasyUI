import {
  Button,
  Card,
  DataRegion,
  EmptyState,
  InlineNotice,
  List,
  ListRow,
  MotionPolicy,
  SegmentedToggle,
  usePrefersReducedMotion,
  type DataRegionState,
  type MotionLevel,
} from "@easy-enterprise/ui";
import { useEffect, useState } from "react";

import { Demo } from "../demo";
import { CardGridPresenceDemo, FETCH_MS, PresenceListDemo, TabSwitchDemo, TemplateRefetchDemo, useDelay } from "./motion-policy-parts";
import { OverlayMotionDemo } from "./motion-policy-overlays";
import { AntdShellNoneDemo } from "./motion-policy-antd-shell";

/*
 * 动效策略:页首档位开关包住全部演示(<MotionPolicy level>)。切档位会重新挂载演示,便于观察该档位的首次入场;
 * 系统「减少动态」由操作系统 / 浏览器决定,优先于任何档位。
 */

const LEVEL_OPTIONS: ReadonlyArray<{ value: MotionLevel; label: string }> = [
  { value: "default", label: "标准" },
  { value: "subtle", label: "轻量" },
  { value: "none", label: "关闭" },
];

const FIRST_LOAD_MS = 800;

const RESOURCES = [
  {
    label: "华东",
    rows: [
      { key: "e1", title: "上海分公司", meta: "本月回款 ¥ 1,286,000" },
      { key: "e2", title: "杭州办事处", meta: "本月回款 ¥ 518,000" },
      { key: "e3", title: "南京办事处", meta: "本月回款 ¥ 402,000" },
    ],
  },
  {
    label: "华北",
    rows: [
      { key: "n1", title: "北京分公司", meta: "本月回款 ¥ 942,000" },
      { key: "n2", title: "天津办事处", meta: "本月回款 ¥ 304,000" },
      { key: "n3", title: "济南办事处", meta: "本月回款 ¥ 276,000" },
    ],
  },
] as const;

interface RegionDemoState {
  request: DataRegionState;
  empty: boolean;
  resource: number;
}

const LOADING: RegionDemoState = { request: { loading: true }, empty: false, resource: 0 };

/** 数据区假请求:首次加载 / 刷新 / 切换资源 / 出错 / 空,延迟固定。 */
function useRegionRequests() {
  const delay = useDelay();
  const [round, setRound] = useState(0);
  const [state, setState] = useState<RegionDemoState>(LOADING);
  const patch = (next: Partial<RegionDemoState>) => setState((prev) => ({ ...prev, ...next }));
  const settle = (ms: number, next: Partial<RegionDemoState> = {}) => delay(ms, () => patch({ request: { loading: false }, ...next }));
  useEffect(() => {
    delay(FIRST_LOAD_MS, () => setState((prev) => ({ ...prev, request: { loading: false } })));
  }, [delay, round]);
  return {
    round,
    state,
    firstLoad: () => {
      setState(LOADING);
      setRound((n) => n + 1);
    },
    refresh: () => {
      patch({ request: { loading: false, refreshing: true } });
      settle(FETCH_MS, { empty: false });
    },
    switchResource: () => {
      patch({ request: { loading: false, stale: true } });
      settle(FETCH_MS, { resource: (state.resource + 1) % RESOURCES.length, empty: false });
    },
    fail: () => patch({ request: { loading: false, error: true } }),
    empty: () => {
      patch({ request: { loading: false, refreshing: true } });
      settle(FETCH_MS, { empty: true });
    },
  };
}

const REGION_ACTIONS = [
  { id: "load", label: "首次加载" },
  { id: "refresh", label: "刷新" },
  { id: "switch", label: "切换资源" },
  { id: "error", label: "出错" },
  { id: "empty", label: "空" },
] as const;

function DataRegionDemo() {
  const requests = useRegionRequests();
  const { state } = requests;
  const handlers: Record<(typeof REGION_ACTIONS)[number]["id"], () => void> = {
    load: requests.firstLoad,
    refresh: requests.refresh,
    switch: requests.switchResource,
    error: requests.fail,
    empty: requests.empty,
  };
  const resource = RESOURCES[state.resource] ?? RESOURCES[0];
  return (
    <Demo title="数据区四态" description="首屏骨架后淡入一次;刷新与切换资源保留上一屏变淡,不出骨架、不重放入场。">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-2">
          {REGION_ACTIONS.map((action) => (
            <Button key={action.id} size="xs" variant="ghost" testId={`motion-region-${action.id}`} onClick={handlers[action.id]}>
              {action.label}
            </Button>
          ))}
        </div>
        <Card>
          <DataRegion
            resetKeys={[requests.round]}
            state={state.request}
            empty={state.empty}
            minHeight={160}
            testId="motion-region"
            emptyView={<EmptyState size="compact" title="暂无回款记录" />}
            errorView={<InlineNotice tone="error" message="加载失败,请稍后重试" actionLabel="重试" onAction={requests.refresh} />}
          >
            <List divided>
              {resource.rows.map((row) => (
                <ListRow key={row.key} title={row.title} meta={row.meta} trailingMeta={resource.label} />
              ))}
            </List>
          </DataRegion>
        </Card>
      </div>
    </Demo>
  );
}

function LevelSwitch({ level, onChange }: { level: MotionLevel; onChange: (level: MotionLevel) => void }) {
  const reduced = usePrefersReducedMotion();
  return (
    <Demo title="动效档位" description="标准用于桌面;轻量用于 H5 / 钉钉低端机;关闭用于打印、考试、大屏。">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <SegmentedToggle
          value={level}
          options={LEVEL_OPTIONS}
          onChange={onChange}
          aria-label="动效档位"
          testId="motion-level"
          dataOptionAttribute="data-level"
        />
        <span className="text-caption text-ink-faint" data-test-id="motion-reduced" data-reduced={reduced ? "true" : "false"}>
          {reduced ? "减少动态:已开启(系统设置,优先于档位)" : "减少动态:未开启(由系统设置决定)"}
        </span>
      </div>
    </Demo>
  );
}

export default function MotionPolicyPage() {
  const [level, setLevel] = useState<MotionLevel>("default");
  return (
    <div data-gallery-page="motion-policy" className="flex flex-col gap-8">
      <LevelSwitch level={level} onChange={setLevel} />
      <MotionPolicy level={level}>
        <div key={level} className="flex flex-col gap-8" data-test-id="motion-demos" data-level={level}>
          <DataRegionDemo />
          <PresenceListDemo />
          <CardGridPresenceDemo />
          <TabSwitchDemo />
          <TemplateRefetchDemo />
          <OverlayMotionDemo />
        </div>
      </MotionPolicy>
      <AntdShellNoneDemo />
    </div>
  );
}
