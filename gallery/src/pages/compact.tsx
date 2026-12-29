import { Button, Card, CardBody, FormFooter, PageHeader, Switch } from "@easy-enterprise/ui";
import { BottomTabBar, CompactAppFrame, type BottomTabItem } from "@easy-enterprise/ui/compact";
import { Icon } from "@easy-enterprise/ui/icons";
import { NavIntentProvider, WorkspaceOwnerScope, navIntentTarget, useNavIntentChannel } from "@easy-enterprise/ui/shell";
import { EasyRouterProvider, type EasyRouter, type LinkRenderArgs } from "@easy-enterprise/ui/router";
import { useState, type ReactNode } from "react";

import { Demo, StateGrid, Variant } from "../demo";

/*
 * 紧凑移动外壳陈列页。CompactAppFrame 是 h-dvh 的整屏外框,这里关进 390 宽的定高手机舞台
 * (子层 h-full 覆盖 h-dvh)。底栏在文档流里:内容区自己滚动,吸底操作条贴在底栏上方。
 * 舞台是嵌套预览(`WorkspaceOwnerScope`):外框降级为 div、不登记工作区,页面不出现第二个 main。
 */

const TAB_ITEMS: readonly BottomTabItem[] = [
  { key: "home", href: "/m", label: "首页" },
  { key: "todo", href: "/m/todo", label: "待办", badge: 3, badgeLabel: "3 条待处理" },
  { key: "me", href: "/m/me", label: "我的" },
];

const ICON_ITEMS: readonly BottomTabItem[] = [
  { key: "schedule", href: "/m/schedule", label: "日程", icon: <Icon glyph="calendar" /> },
  { key: "todo", href: "/m/todo", label: "待办", icon: <Icon glyph="list" />, badge: 12, badgeLabel: "12 条待处理" },
  { key: "inbox", href: "/m/inbox", label: "消息", icon: <Icon glyph="bell" /> },
  { key: "off", href: "/m/off", label: "报表", icon: <Icon glyph="table" />, disabled: true },
];

/**
 * 陈列站内的假链接:不改地址栏。自写链接的接法:预取展开 `navIntentTarget(...).prefetchHandlers`,
 * 点击先调底栏给的 `onClick`(记意图),再拦下。点到哪一格由外层 `NavIntentProvider onIntent` 接走(⌘ / 中键点击不记意图)。
 */
function MemoryTabLink({ href, className, testId, active, onClick, children }: LinkRenderArgs) {
  const intent = navIntentTarget(useNavIntentChannel(), href);
  return (
    <a
      href="#/compact"
      className={className}
      data-test-id={testId}
      aria-current={active ? "page" : undefined}
      {...intent.prefetchHandlers}
      onClick={(event) => {
        onClick?.(event);
        event.preventDefault();
      }}
    >
      {children}
    </a>
  );
}

/** 模块级常量(引用稳定)。 */
function renderMemoryLink(args: LinkRenderArgs): ReactNode {
  return <MemoryTabLink {...args} />;
}

/** 陈列站路由:普通点击由 RouterLink 接管后什么也不做(选中由 NavIntentProvider onIntent 驱动)。 */
const STAY_ROUTER: EasyRouter = { navigate: () => undefined };

function activeKeyOf(items: readonly BottomTabItem[], href: string): string | null {
  return items.find((item) => item.href === href)?.key ?? null;
}

function PhoneStage({ children, testId }: { children: ReactNode; testId: string }) {
  return (
    <div className="h-[36rem] w-full max-w-[390px] overflow-hidden rounded-lg border border-hairline [&>div]:h-full" data-test-id={testId}>
      <WorkspaceOwnerScope>{children}</WorkspaceOwnerScope>
    </div>
  );
}

function SampleRows() {
  return (
    <div className="flex flex-col gap-3">
      {["差旅报销 · 王小明", "采购申请 · 张三", "合同审批 · alice", "请假 · 王小明", "付款申请 · 张三", "用印申请 · alice"].map((row) => (
        <Card key={row}>
          <CardBody>
            <p className="text-body text-ink">{row}</p>
            <p className="text-caption text-ink-faint">提交于 10:30</p>
          </CardBody>
        </Card>
      ))}
    </div>
  );
}

function FrameDemo() {
  const [href, setHref] = useState("/m/todo");
  const [withFooter, setWithFooter] = useState(true);
  return (
    <Demo
      title="CompactAppFrame + BottomTabBar"
      description="窄工作区(max-w-xl)、main 自己滚动、底栏在文档流里(含底部安全区);吸底操作条自然贴在底栏上方,不用偏移。"
    >
      <div className="flex flex-col gap-3">
        <Switch checked={withFooter} onChange={setWithFooter} label="吸底操作条(FormFooter)" data-test-id="compact-footer-toggle" />
        <PhoneStage testId="compact-stage">
          <NavIntentProvider onIntent={setHref}>
            <CompactAppFrame
              testId="compact-frame"
              tabBar={
                <BottomTabBar
                  items={TAB_ITEMS}
                  activeKey={activeKeyOf(TAB_ITEMS, href)}
                  renderLink={renderMemoryLink}
                  testId="compact-tabs"
                />
              }
            >
              <PageHeader spaced title="待办" />
              <SampleRows />
              {withFooter ? (
                <FormFooter testId="compact-form-footer">
                  <Button variant="primary">全部通过</Button>
                </FormFooter>
              ) : null}
            </CompactAppFrame>
          </NavIntentProvider>
        </PhoneStage>
      </div>
    </Demo>
  );
}

function TabBarVariants() {
  const [href, setHref] = useState("/m/todo");
  const [prefetched, setPrefetched] = useState<string | null>(null);
  return (
    <Demo
      title="BottomTabBar 变体"
      description="等宽格、每格 56px;当前项主色链接档 + 顶边指示条;角标只给计数;不可用项不是链接。意图 / 预取走外层 NavIntentProvider:普通点击才记意图,移入 / 聚焦链接预取(一次接触一次)。"
    >
      <NavIntentProvider onIntent={setHref} onPrefetch={setPrefetched}>
        <p className="mb-3 text-caption text-ink-faint" data-test-id="compact-tabs-prefetched">
          最近预取:{prefetched ?? "无"}
        </p>
        <StateGrid columns={2}>
          <Variant label="纯文字">
            <div className="max-w-[390px] border border-hairline">
              <BottomTabBar items={TAB_ITEMS} activeKey={activeKeyOf(TAB_ITEMS, href)} renderLink={renderMemoryLink} testId="compact-tabs-text" />
            </div>
          </Variant>
          <Variant label="图标 + 文字 / 不可用(缺省 NavIntentLink)">
            {/* 不传 renderLink:缺省 NavIntentLink = RouterLink + 意图通道;这里的路由只拦下跳转、不改地址栏。 */}
            <EasyRouterProvider router={STAY_ROUTER}>
              <div className="max-w-[390px] border border-hairline">
                <BottomTabBar items={ICON_ITEMS} activeKey={activeKeyOf(ICON_ITEMS, href)} testId="compact-tabs-icon" />
              </div>
            </EasyRouterProvider>
          </Variant>
        </StateGrid>
      </NavIntentProvider>
    </Demo>
  );
}

function LandingDemo() {
  return (
    <Demo title="无底栏(登录落地)" description="不传 tabBar:同一外框,底部 chrome 变量为 0。">
      <PhoneStage testId="compact-landing-stage">
        <CompactAppFrame testId="compact-landing">
          <div className="flex flex-1 flex-col items-center justify-center gap-2">
            <p className="text-section-title font-semibold text-ink">正在登录</p>
            <p className="text-caption text-ink-faint">请稍候</p>
          </div>
        </CompactAppFrame>
      </PhoneStage>
    </Demo>
  );
}

export default function CompactPage() {
  return (
    <div className="flex flex-col gap-10">
      <FrameDemo />
      <TabBarVariants />
      <LandingDemo />
    </div>
  );
}
